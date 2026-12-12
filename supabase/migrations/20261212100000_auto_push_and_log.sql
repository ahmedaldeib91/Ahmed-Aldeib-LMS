-- Automatic push for system events + expiry reminders + admin log of sent notifications.
-- Design: user_notifications.ref marks a row created by the system (cert / subscription / expiry). An AFTER INSERT trigger on
-- rows WITH a ref calls the Edge Function `push-auto` through pg_net with the shared hook secret (same Vault secret as send-email).
-- push-auto only receives the notification id; title/body/url come from the DB row, so a leaked secret cannot push arbitrary text.
-- Manual sends from the admin page (push-send) have no ref and are NOT re-pushed.
-- Rollback: drop trigger notif_push on public.user_notifications; drop function public._notif_push(uuid), public._notif_push_trg(),
--   public.notif_queue_expiry(), public.admin_notifications_recent(int); select cron.unschedule('notif-expiry');
--   alter table public.user_notifications drop column ref, drop column pushed_at;
alter table public.user_notifications add column if not exists ref text;
alter table public.user_notifications add column if not exists pushed_at timestamptz;
create unique index if not exists user_notifications_ref_uq on public.user_notifications (user_id, ref) where ref is not null;
grant update (pushed_at) on public.user_notifications to service_role;

create or replace function public._notif_push(p_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'email_hook_secret' limit 1;
  if v_secret is null then raise warning 'notif: hook secret missing, % not pushed', p_id; return; end if;
  perform net.http_post(
    url := 'https://nniixkrejckzifrxyupm.supabase.co/functions/v1/push-auto',
    body := jsonb_build_object('notification_id', p_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', v_secret),
    timeout_milliseconds := 15000);
exception when others then
  raise warning 'notif: push dispatch failed for %: %', p_id, sqlerrm;
end $$;

create or replace function public._notif_push_trg()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin perform public._notif_push(new.id);
  exception when others then raise warning 'notif: push trigger failed: %', sqlerrm; end;
  return null;
end $$;

drop trigger if exists notif_push on public.user_notifications;
create trigger notif_push after insert on public.user_notifications
  for each row when (new.ref is not null) execute function public._notif_push_trg();

-- the certificate / subscription triggers now carry a ref (dedupe + marks them as automatic)
create or replace function public._notif_certificate()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if new.status = 'valid' and new.user_id is not null then
      insert into public.user_notifications (user_id, title, body, url, ref)
      values (new.user_id, 'تم إصدار شهادتك', 'شهادتك جاهزة، يمكنك الاطلاع عليها وتنزيلها من لوحتك.', '#/dashboard', 'cert:' || new.id)
      on conflict do nothing;
    end if;
  exception when others then raise warning 'notif: certificate trigger failed: %', sqlerrm; end;
  return null;
end $$;

create or replace function public._notif_subscription()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if new.status = 'active' and new.user_id is not null and (tg_op = 'INSERT' or old.status is distinct from 'active') then
      insert into public.user_notifications (user_id, title, body, url, ref)
      values (new.user_id, 'تم تفعيل اشتراكك', 'أصبح محتوى دورتك متاحًا لك من لوحتك.', '#/dashboard',
              'subact:' || new.id || ':' || floor(extract(epoch from now()))::bigint)
      on conflict do nothing;
    end if;
  exception when others then raise warning 'notif: subscription trigger failed: %', sqlerrm; end;
  return null;
end $$;

-- daily: active subscriptions expiring within 3 days (one notification per subscription and expiry date)
create or replace function public.notif_queue_expiry()
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer := 0; c integer;
begin
  insert into public.user_notifications (user_id, title, body, url, ref)
  select s.user_id, 'اشتراكك ينتهي قريبًا', 'ينتهي اشتراكك خلال أيام قليلة. تواصل معنا لتجديده.', '#/dashboard',
         'exp:' || s.id || ':' || to_char(s.expires_at at time zone 'utc', 'YYYYMMDD')
    from public.subscriptions s join public.profiles p on p.id = s.user_id
   where s.status = 'active' and p.status = 'active' and s.expires_at is not null
     and s.expires_at > now() and s.expires_at <= now() + interval '3 days'
  on conflict do nothing;
  get diagnostics c = row_count; n := c;
  return n;
exception when others then raise warning 'notif: expiry job failed: %', sqlerrm; return n;
end $$;

-- admin: recent notifications grouped by text and minute (admin only)
create or replace function public.admin_notifications_recent(p_limit int default 30)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(g) order by g.at desc) from (
    select title, body, min(created_at) as at, count(*)::int as recipients, count(read_at)::int as read_count,
           count(pushed_at)::int as pushed, bool_or(ref is not null) as auto
      from public.user_notifications
     group by title, body, date_trunc('minute', created_at)
     order by min(created_at) desc limit greatest(1, least(coalesce(p_limit, 30), 100))) g), '[]'::jsonb);
end $$;

revoke all on function public._notif_push(uuid), public._notif_push_trg(), public.notif_queue_expiry() from public, anon, authenticated;
revoke all on function public.admin_notifications_recent(int) from public, anon;
grant execute on function public.admin_notifications_recent(int) to authenticated;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'notif-expiry') then perform cron.unschedule('notif-expiry'); end if;
  perform cron.schedule('notif-expiry', '5 7 * * *', 'select public.notif_queue_expiry();');
end $$;
