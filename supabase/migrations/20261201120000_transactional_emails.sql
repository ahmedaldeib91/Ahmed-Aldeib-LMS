-- =====================================================================
-- Transactional emails via Brevo (welcome / expiry reminder / certificate)
-- Migration name: transactional_emails
--
-- Flow:
--   trigger / daily cron  ->  public._email_enqueue(kind, ref, user)
--     -> INSERT INTO email_log ... ON CONFLICT (kind, ref_id) DO NOTHING
--     -> only if a new row was inserted: pg_net async POST to the
--        Edge Function `send-email` with header x-hook-secret and body {log_id}
--   Edge Function verifies the secret, atomically claims the row
--   (queued -> sending), loads recipient data itself with the service role,
--   sends via Brevo and marks the row sent / failed / skipped.
--
-- Safety:
--   * Every trigger body swallows exceptions: an email problem can never
--     abort signup, subscription changes or certificate issuing.
--   * pg_net is asynchronous and transactional: requests leave only after
--     the surrounding transaction commits.
--   * unique (kind, ref_id) guarantees each email is attempted at most once
--     per (kind, object). The payload carries only log_id, so even a leaked
--     hook secret cannot send arbitrary content to arbitrary addresses.
--   * No API key is stored here. BREVO_API_KEY and INTERNAL_HOOK_SECRET are
--     Edge Function secrets. The hook secret below is random, lives in Vault
--     and must be copied once by the owner into the Edge Function secrets.
-- =====================================================================

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- ---------------------------------------------------------------- log table
create table if not exists public.email_log (
  id                  bigint generated always as identity primary key,
  kind                text not null check (kind in ('welcome', 'expiry_reminder', 'certificate_issued')),
  ref_id              uuid not null,
  user_id             uuid references public.profiles(id) on delete set null,
  status              text not null default 'queued'
                      check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  attempts            integer not null default 0,
  to_email            text,
  provider_message_id text,
  last_error          text,
  created_at          timestamptz not null default now(),
  dispatched_at       timestamptz,
  sent_at             timestamptz,
  updated_at          timestamptz not null default now(),
  constraint email_log_kind_ref_key unique (kind, ref_id)
);
create index if not exists email_log_status_idx on public.email_log (status, created_at);
create index if not exists email_log_user_idx on public.email_log (user_id);

alter table public.email_log enable row level security;

revoke all on table public.email_log from anon, authenticated;
grant select on table public.email_log to authenticated;

drop policy if exists email_log_admin_read on public.email_log;
create policy email_log_admin_read on public.email_log
  for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------- hook secret (Vault)
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'email_hook_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'email_hook_secret',
      'Shared secret sent as x-hook-secret to the send-email Edge Function. Copy into Edge Function secret INTERNAL_HOOK_SECRET.'
    );
  end if;
end $$;

-- ---------------------------------------------------------------- dispatch (pg_net)
create or replace function public._email_dispatch(p_log_id bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_secret text;
  v_url constant text := 'https://nniixkrejckzifrxyupm.supabase.co/functions/v1/send-email';
begin
  select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = 'email_hook_secret' limit 1;
  if v_secret is null then
    raise warning 'email: hook secret missing, log % not dispatched', p_log_id;
    return;
  end if;

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('log_id', p_log_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', v_secret),
    timeout_milliseconds := 15000
  );

  update public.email_log
     set attempts = attempts + 1, dispatched_at = now(), updated_at = now()
   where id = p_log_id;
exception when others then
  raise warning 'email: dispatch failed for log %: %', p_log_id, sqlerrm;
end $$;

-- ---------------------------------------------------------------- enqueue (once per kind+ref)
create or replace function public._email_enqueue(p_kind text, p_ref uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id bigint;
begin
  insert into public.email_log (kind, ref_id, user_id)
  values (p_kind, p_ref, p_user)
  on conflict (kind, ref_id) do nothing
  returning id into v_id;

  if v_id is not null then
    perform public._email_dispatch(v_id);
  end if;
exception when others then
  raise warning 'email: enqueue % % failed: %', p_kind, p_ref, sqlerrm;
end $$;

-- ---------------------------------------------------------------- triggers
create or replace function public._email_on_profile_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    if new.email is not null and btrim(new.email) <> '' then
      perform public._email_enqueue('welcome', new.id, new.id);
    end if;
  exception when others then
    raise warning 'email: welcome trigger failed: %', sqlerrm;
  end;
  return null;
end $$;

create or replace function public._email_on_certificate_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    if new.status = 'valid' then
      perform public._email_enqueue('certificate_issued', new.id, new.user_id);
    end if;
  exception when others then
    raise warning 'email: certificate trigger failed: %', sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists email_welcome on public.profiles;
create trigger email_welcome
  after insert on public.profiles
  for each row execute function public._email_on_profile_insert();

drop trigger if exists email_certificate on public.certificates;
create trigger email_certificate
  after insert on public.certificates
  for each row execute function public._email_on_certificate_insert();

-- ---------------------------------------------------------------- daily job
-- Enqueues reminders for active subscriptions expiring within 3 days, and
-- re-dispatches recent rows still 'queued' (e.g. the function returned 503
-- because a secret was not set yet). Each row is attempted at most 5 times.
create or replace function public.email_queue_expiry_reminders()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare r record; n integer := 0;
begin
  for r in
    select s.id, s.user_id
      from public.subscriptions s
      join public.profiles p on p.id = s.user_id
     where s.status = 'active'
       and p.status = 'active'
       and s.expires_at is not null
       and s.expires_at > now()
       and s.expires_at <= now() + interval '3 days'
       and not exists (select 1 from public.email_log l
                        where l.kind = 'expiry_reminder' and l.ref_id = s.id)
  loop
    perform public._email_enqueue('expiry_reminder', r.id, r.user_id);
    n := n + 1;
  end loop;

  for r in
    select l.id
      from public.email_log l
     where l.status = 'queued'
       and l.attempts < 5
       and l.created_at > now() - interval '3 days'
       and (l.dispatched_at is null or l.dispatched_at < now() - interval '1 hour')
  loop
    perform public._email_dispatch(r.id);
  end loop;

  return n;
exception when others then
  raise warning 'email: expiry job failed: %', sqlerrm;
  return n;
end $$;

-- ---------------------------------------------------------------- privileges
revoke execute on function public._email_dispatch(bigint)              from public, anon, authenticated;
revoke execute on function public._email_enqueue(text, uuid, uuid)     from public, anon, authenticated;
revoke execute on function public._email_on_profile_insert()           from public, anon, authenticated;
revoke execute on function public._email_on_certificate_insert()       from public, anon, authenticated;
revoke execute on function public.email_queue_expiry_reminders()       from public, anon, authenticated;

-- ---------------------------------------------------------------- schedule (07:00 UTC = 09:00 Libya)
do $$
begin
  if exists (select 1 from cron.job where jobname = 'email-expiry-reminders') then
    perform cron.unschedule('email-expiry-reminders');
  end if;
  perform cron.schedule('email-expiry-reminders', '0 7 * * *',
                        'select public.email_queue_expiry_reminders();');
end $$;
