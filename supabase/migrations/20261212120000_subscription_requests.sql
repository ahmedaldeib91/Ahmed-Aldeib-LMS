-- Subscription requests: a visitor leaves name + phone + program, the request is stored and the visitor continues on WhatsApp.
-- Writes go ONLY through submit_subscription_request() (SECURITY DEFINER): validation, honeypot and rate limits live there.
-- Visitors/learners have NO table access at all; admins read/update through RLS (status and note only).
-- Rollback: drop function public.submit_subscription_request(text,text,text,text,text,text); drop table public.subscription_requests;
create table if not exists public.subscription_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('M' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5))),
  source text not null default 'site' check (source in ('site', 'company')),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  program_id text not null check (char_length(program_id) between 1 and 40),
  program_label text check (char_length(program_label) <= 120),
  lang text check (lang in ('ar', 'en')),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'new' check (status in ('new', 'contacted', 'awaiting_payment', 'subscribed', 'rejected')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subscription_requests_created_idx on public.subscription_requests (created_at desc);
create index if not exists subscription_requests_phone_idx on public.subscription_requests (phone, created_at desc);
alter table public.subscription_requests enable row level security;

drop policy if exists "subreq_admin_select" on public.subscription_requests;
drop policy if exists "subreq_admin_insert" on public.subscription_requests;
drop policy if exists "subreq_admin_update" on public.subscription_requests;
create policy "subreq_admin_select" on public.subscription_requests for select to authenticated using (public.is_admin());
create policy "subreq_admin_insert" on public.subscription_requests for insert to authenticated with check (public.is_admin());
create policy "subreq_admin_update" on public.subscription_requests for update to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.subscription_requests from anon, authenticated;
grant select on public.subscription_requests to authenticated;
grant insert (name, phone, program_id, program_label, lang, source, status, note) on public.subscription_requests to authenticated;
grant update (status, note, updated_at) on public.subscription_requests to authenticated;
grant select, insert, update, delete on public.subscription_requests to service_role;

create or replace function public.submit_subscription_request(
  p_name text, p_phone text, p_program text, p_label text default null, p_lang text default 'ar', p_hp text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_phone text; v_code text; v_name text := btrim(coalesce(p_name, ''));
begin
  -- honeypot: bots fill the hidden field; answer like a success but store nothing
  if coalesce(btrim(p_hp), '') <> '' then return jsonb_build_object('ok', true, 'code', 'R' || upper(substr(md5(random()::text), 1, 5))); end if;
  v_phone := regexp_replace(coalesce(p_phone, ''), '[\s\-\(\)\.]', '', 'g');
  if v_phone ~ '^00' then v_phone := '+' || substr(v_phone, 3); end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'invalid name' using errcode = '22023'; end if;
  if v_phone !~ '^\+?[0-9]{7,15}$' then raise exception 'invalid phone' using errcode = '22023'; end if;
  if coalesce(p_program, '') !~ '^[a-z0-9_-]{1,40}$' then raise exception 'invalid program' using errcode = '22023'; end if;
  -- rate limits: 3 per phone per day, 60 per hour overall
  if (select count(*) from public.subscription_requests where phone = v_phone and created_at > now() - interval '1 day') >= 3 then
    raise exception 'rate limit' using errcode = '54000'; end if;
  if (select count(*) from public.subscription_requests where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'busy' using errcode = '54000'; end if;
  loop
    v_code := 'R' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5));
    exit when not exists (select 1 from public.subscription_requests where code = v_code);
  end loop;
  insert into public.subscription_requests (code, name, phone, program_id, program_label, lang, user_id, source)
  values (v_code, v_name, v_phone, p_program, left(p_label, 120), case when p_lang = 'en' then 'en' else 'ar' end, auth.uid(), 'site');
  return jsonb_build_object('ok', true, 'code', v_code);
end $$;

revoke all on function public.submit_subscription_request(text, text, text, text, text, text) from public;
grant execute on function public.submit_subscription_request(text, text, text, text, text, text) to anon, authenticated;
