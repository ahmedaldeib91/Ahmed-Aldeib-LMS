-- Content protection + security monitoring. ADDITIVE ONLY: two new tables, five new functions. No existing object is changed.
-- Rollback:
--   drop function if exists public.log_security_event(text, text, int, jsonb, text);
--   drop function if exists public.content_protection_config();
--   drop function if exists public.admin_content_protection_save(jsonb);
--   drop function if exists public.admin_security_summary(jsonb);
--   drop function if exists public.admin_security_events(jsonb);
--   drop table if exists public.security_events;  drop table if exists public.content_protection_config;
--
-- Design
--   content_protection_config  singleton row (id = 1): master switch, copy protection, watermark, capture detection, blur-on-leave,
--                              logging switch, per-event monitoring switches, warning duration and the bilingual warning text.
--                              RLS on, NO policies: nobody reads/writes it directly. Learners read it through content_protection_config()
--                              (it holds no secrets); only admins change it, through admin_content_protection_save().
--   security_events            append-only log. RLS on, NO policies, all table privileges revoked from anon/authenticated/service_role:
--                              trainees cannot read, change or delete rows. Writes only through log_security_event() (SECURITY DEFINER),
--                              reads only through the admin_* functions (is_admin() inside).
--   log_security_event         authenticated only; uses auth.uid() (a caller can never log for someone else); validates the type;
--                              honours the config switches; admins are exempt; rate limit 20/min/user; 10 s de-duplication of the same
--                              (type, course, lesson); meta is whitelisted (no copied text, no free text); after 5 events in 10 minutes it adds
--                              ONE 'repeated_violation' event per 10 minutes. Never raises for rate/duplicate/disabled (returns logged=false).

create table if not exists public.content_protection_config (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,
  copy_protection boolean not null default true,
  watermark boolean not null default true,
  capture_detection boolean not null default true,
  blur_on_leave boolean not null default false,
  logging boolean not null default true,
  log_events jsonb not null default '{"copy":true,"select":true,"contextmenu":true,"capture":true,"print":true}'::jsonb,
  warn_seconds int not null default 6 check (warn_seconds between 2 and 60),
  title_ar text not null default 'تنبيه أمني' check (char_length(title_ar) between 1 and 120),
  title_en text not null default 'Security alert' check (char_length(title_en) between 1 and 120),
  message_ar text not null default 'تم رصد محاولة لنسخ أو التقاط محتوى المنصة. هذا المحتوى محمي بحقوق الملكية الفكرية. يرجى الالتزام بشروط الاستخدام.' check (char_length(message_ar) between 1 and 500),
  message_en text not null default 'An attempt to copy or capture the platform content was detected. This content is protected by intellectual property rights. Please comply with the terms of use.' check (char_length(message_en) between 1 and 500),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.content_protection_config (id) values (1) on conflict (id) do nothing;
alter table public.content_protection_config enable row level security;
revoke all on public.content_protection_config from public, anon, authenticated, service_role;

create table if not exists public.security_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (event_type in ('copy_attempt', 'select_attempt', 'contextmenu_attempt', 'screen_capture', 'print_attempt', 'repeated_violation')),
  course_id text check (course_id is null or course_id ~ '^[A-Za-z0-9_-]{1,60}$'),
  lesson_idx int check (lesson_idx is null or lesson_idx between 0 and 9999),
  route text check (route is null or char_length(route) <= 120),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists security_events_created_idx on public.security_events (created_at desc);
create index if not exists security_events_user_idx on public.security_events (user_id, created_at desc);
create index if not exists security_events_type_idx on public.security_events (event_type, created_at desc);
create index if not exists security_events_course_idx on public.security_events (course_id, created_at desc);
alter table public.security_events enable row level security;
revoke all on public.security_events from public, anon, authenticated, service_role;

create or replace function public._security_events_immutable() returns trigger language plpgsql as $$
begin raise exception 'security_events is append-only' using errcode = '42501'; end $$;
drop trigger if exists security_events_no_update on public.security_events;
create trigger security_events_no_update before update on public.security_events for each row execute function public._security_events_immutable();

-- ---------- config read (any signed-in user) ----------
create or replace function public.content_protection_config()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.content_protection_config;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into r from public.content_protection_config where id = 1;
  return jsonb_build_object('enabled', r.enabled, 'copy_protection', r.copy_protection, 'watermark', r.watermark,
    'capture_detection', r.capture_detection, 'blur_on_leave', r.blur_on_leave, 'logging', r.logging, 'log_events', r.log_events,
    'warn_seconds', r.warn_seconds, 'title_ar', r.title_ar, 'title_en', r.title_en, 'message_ar', r.message_ar, 'message_en', r.message_en,
    'updated_at', r.updated_at);
end $$;
revoke execute on function public.content_protection_config() from public, anon, service_role;
grant execute on function public.content_protection_config() to authenticated;

-- ---------- config save (admin) ----------
create or replace function public.admin_content_protection_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare old public.content_protection_config; k text; ev jsonb; evk text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid payload' using errcode = '22023'; end if;
  select * into old from public.content_protection_config where id = 1 for update;
  foreach k in array array['enabled', 'copy_protection', 'watermark', 'capture_detection', 'blur_on_leave', 'logging'] loop
    if p ? k and jsonb_typeof(p -> k) <> 'boolean' then raise exception 'invalid value for %', k using errcode = '22023'; end if;
  end loop;
  if p ? 'warn_seconds' and (jsonb_typeof(p -> 'warn_seconds') <> 'number' or (p ->> 'warn_seconds')::numeric <> trunc((p ->> 'warn_seconds')::numeric)
     or (p ->> 'warn_seconds')::numeric not between 2 and 60) then raise exception 'warn_seconds must be an integer 2..60' using errcode = '22023'; end if;
  foreach k in array array['title_ar', 'title_en', 'message_ar', 'message_en'] loop
    if p ? k and (jsonb_typeof(p -> k) <> 'string' or btrim(p ->> k) = '' or char_length(p ->> k) > case when k like 'title%' then 120 else 500 end
       or (p ->> k) ~ '[\x00-\x08\x0B\x0C\x0E-\x1F]') then raise exception 'invalid text for %', k using errcode = '22023'; end if;
  end loop;
  ev := old.log_events;
  if p ? 'log_events' then
    if jsonb_typeof(p -> 'log_events') <> 'object' then raise exception 'invalid log_events' using errcode = '22023'; end if;
    for evk in select jsonb_object_keys(p -> 'log_events') loop
      if evk not in ('copy', 'select', 'contextmenu', 'capture', 'print') or jsonb_typeof(p -> 'log_events' -> evk) <> 'boolean' then
        raise exception 'invalid log_events key %', evk using errcode = '22023'; end if;
      ev := ev || jsonb_build_object(evk, p -> 'log_events' -> evk);
    end loop;
  end if;
  update public.content_protection_config set
    enabled = coalesce((p ->> 'enabled')::boolean, enabled), copy_protection = coalesce((p ->> 'copy_protection')::boolean, copy_protection),
    watermark = coalesce((p ->> 'watermark')::boolean, watermark), capture_detection = coalesce((p ->> 'capture_detection')::boolean, capture_detection),
    blur_on_leave = coalesce((p ->> 'blur_on_leave')::boolean, blur_on_leave), logging = coalesce((p ->> 'logging')::boolean, logging),
    log_events = ev, warn_seconds = coalesce((p ->> 'warn_seconds')::int, warn_seconds),
    title_ar = coalesce(btrim(p ->> 'title_ar'), title_ar), title_en = coalesce(btrim(p ->> 'title_en'), title_en),
    message_ar = coalesce(btrim(p ->> 'message_ar'), message_ar), message_en = coalesce(btrim(p ->> 'message_en'), message_en),
    updated_at = now(), updated_by = auth.uid()
   where id = 1;
  perform public._audit('settings_change', 'settings', 'content_protection', '1', 'content_protection', jsonb_build_object('keys', (select jsonb_agg(key) from jsonb_object_keys(p) key)));
  return public.content_protection_config();
end $$;
revoke execute on function public.admin_content_protection_save(jsonb) from public, anon, service_role;
grant execute on function public.admin_content_protection_save(jsonb) to authenticated;

-- ---------- event write (any signed-in user; server decides everything) ----------
create or replace function public.log_security_event(p_type text, p_course text default null, p_lesson int default null, p_meta jsonb default null, p_route text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); cfg public.content_protection_config; ek text; m jsonb := '{}'::jsonb; e record; n int; c text; l int;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_type is null or p_type not in ('copy_attempt', 'select_attempt', 'contextmenu_attempt', 'screen_capture', 'print_attempt') then
    raise exception 'invalid event type' using errcode = '22023'; end if;
  select * into cfg from public.content_protection_config where id = 1;
  if not (cfg.enabled and cfg.logging) then return jsonb_build_object('logged', false, 'reason', 'disabled'); end if;
  ek := case p_type when 'copy_attempt' then 'copy' when 'select_attempt' then 'select' when 'contextmenu_attempt' then 'contextmenu'
                    when 'screen_capture' then 'capture' else 'print' end;
  if coalesce((cfg.log_events ->> ek)::boolean, true) is not true then return jsonb_build_object('logged', false, 'reason', 'disabled'); end if;
  if public.is_admin() then return jsonb_build_object('logged', false, 'reason', 'admin_exempt'); end if;
  c := case when p_course ~ '^[A-Za-z0-9_-]{1,60}$' then p_course end;
  l := case when p_lesson between 0 and 9999 then p_lesson end;
  if p_meta is not null and jsonb_typeof(p_meta) = 'object' then
    for e in select key, value from jsonb_each(p_meta) where key in ('surface', 'via', 'key', 'kind', 'touch') loop
      if jsonb_typeof(e.value) in ('string', 'boolean', 'number') then m := m || jsonb_build_object(e.key, left(e.value #>> '{}', 40)); end if;
    end loop;
  end if;
  perform pg_advisory_xact_lock(hashtext('log_security_event:' || uid::text));
  select count(*) into n from public.security_events where user_id = uid and created_at > clock_timestamp() - interval '1 minute';
  if n >= 20 then return jsonb_build_object('logged', false, 'reason', 'rate_limited'); end if;
  if exists (select 1 from public.security_events where user_id = uid and event_type = p_type and course_id is not distinct from c and lesson_idx is not distinct from l
              and created_at > clock_timestamp() - interval '10 seconds') then
    return jsonb_build_object('logged', false, 'reason', 'duplicate'); end if;
  insert into public.security_events (user_id, event_type, course_id, lesson_idx, route, meta)
  values (uid, p_type, c, l, left(regexp_replace(coalesce(p_route, ''), '[?].*$', ''), 120), m);
  select count(*) into n from public.security_events where user_id = uid and event_type <> 'repeated_violation' and created_at > clock_timestamp() - interval '10 minutes';
  if n >= 5 and not exists (select 1 from public.security_events where user_id = uid and event_type = 'repeated_violation' and created_at > clock_timestamp() - interval '10 minutes') then
    insert into public.security_events (user_id, event_type, course_id, lesson_idx, meta) values (uid, 'repeated_violation', c, l, jsonb_build_object('count', n));
  end if;
  return jsonb_build_object('logged', true);
end $$;
revoke execute on function public.log_security_event(text, text, int, jsonb, text) from public, anon, service_role;
grant execute on function public.log_security_event(text, text, int, jsonb, text) to authenticated;

-- ---------- admin reports ----------
-- p: from, to (timestamptz, default last 30 days), tz, course, type
create or replace function public.admin_security_summary(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_to timestamptz; v_from timestamptz; v_tz text := 'UTC'; v_course text; v_type text; r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p := coalesce(p, '{}'::jsonb);
  v_to := coalesce(nullif(p ->> 'to', '')::timestamptz, now() + interval '1 minute');
  v_from := coalesce(nullif(p ->> 'from', '')::timestamptz, v_to - interval '30 days');
  if v_from >= v_to then raise exception 'invalid range' using errcode = '22023'; end if;
  if v_to - v_from > interval '800 days' then raise exception 'invalid range: at most 800 days' using errcode = '22023'; end if;
  if nullif(p ->> 'tz', '') is not null and exists (select 1 from pg_timezone_names where name = p ->> 'tz') then v_tz := p ->> 'tz'; end if;
  v_course := nullif(p ->> 'course', ''); v_type := nullif(p ->> 'type', '');
  with ev as (select * from public.security_events s where s.created_at >= v_from and s.created_at < v_to
                 and (v_course is null or s.course_id = v_course) and (v_type is null or s.event_type = v_type))
  select jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to, 'tz', v_tz),
    'total', (select count(*) from ev), 'trainees', (select count(distinct user_id) from ev),
    'repeated', (select count(*) from ev where event_type = 'repeated_violation'),
    'by_type', coalesce((select jsonb_agg(jsonb_build_object('type', t, 'n', n) order by n desc) from (select event_type t, count(*) n from ev group by 1) x), '[]'::jsonb),
    'top_users', coalesce((select jsonb_agg(jsonb_build_object('user_id', u, 'name', nm, 'email', em, 'n', n, 'last_at', la) order by n desc, la desc) from (
        select e.user_id u, pr.full_name nm, pr.email em, count(*) n, max(e.created_at) la from ev e left join public.profiles pr on pr.id = e.user_id group by 1, 2, 3 order by count(*) desc, max(e.created_at) desc limit 10) x), '[]'::jsonb),
    'top_courses', coalesce((select jsonb_agg(jsonb_build_object('course_id', c, 'title', ti, 'n', n) order by n desc) from (
        select e.course_id c, cu.title ti, count(*) n from ev e left join public.course_units cu on cu.course_id = e.course_id where e.course_id is not null group by 1, 2 order by count(*) desc limit 10) x), '[]'::jsonb),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'n', n) order by d) from (
        select (e.created_at at time zone v_tz)::date d, count(*) n from ev e group by 1) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke execute on function public.admin_security_summary(jsonb) from public, anon, service_role;
grant execute on function public.admin_security_summary(jsonb) to authenticated;

-- p: q (name/email), type, course, user_id, from, to, limit (<=200; export=true -> <=5000), before_id (keyset paging)
create or replace function public.admin_security_events(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_to timestamptz; v_from timestamptz; v_q text; v_type text; v_course text; v_user uuid; v_lim int; v_before bigint; v_cap int; rows jsonb; total bigint; nxt bigint;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p := coalesce(p, '{}'::jsonb);
  v_to := coalesce(nullif(p ->> 'to', '')::timestamptz, now() + interval '1 minute');
  v_from := coalesce(nullif(p ->> 'from', '')::timestamptz, v_to - interval '30 days');
  if v_from >= v_to then raise exception 'invalid range' using errcode = '22023'; end if;
  v_q := nullif(btrim(p ->> 'q'), ''); v_type := nullif(p ->> 'type', ''); v_course := nullif(p ->> 'course', '');
  v_user := nullif(p ->> 'user_id', '')::uuid; v_before := nullif(p ->> 'before_id', '')::bigint;
  v_cap := case when coalesce((p ->> 'export')::boolean, false) then 5000 else 200 end;
  v_lim := least(greatest(coalesce(nullif(p ->> 'limit', '')::int, 50), 1), v_cap);
  if v_q is not null then v_q := '%' || replace(replace(replace(left(v_q, 80), '\', '\\'), '%', '\%'), '_', '\_') || '%'; end if;
  select count(*) into total from public.security_events s left join public.profiles pr on pr.id = s.user_id
   where s.created_at >= v_from and s.created_at < v_to and (v_type is null or s.event_type = v_type) and (v_course is null or s.course_id = v_course)
     and (v_user is null or s.user_id = v_user) and (v_q is null or pr.full_name ilike v_q or pr.email ilike v_q);
  select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint desc), '[]'::jsonb) into rows from (
    select jsonb_build_object('id', s.id, 'created_at', s.created_at, 'event_type', s.event_type, 'user_id', s.user_id, 'name', pr.full_name, 'email', pr.email,
             'course_id', s.course_id, 'course_title', cu.title, 'lesson_idx', s.lesson_idx, 'lesson_title', lo.title, 'route', s.route, 'meta', s.meta) x
      from public.security_events s left join public.profiles pr on pr.id = s.user_id
      left join public.course_units cu on cu.course_id = s.course_id left join public.lesson_outline lo on lo.course_id = s.course_id and lo.lesson_idx = s.lesson_idx
     where s.created_at >= v_from and s.created_at < v_to and (v_type is null or s.event_type = v_type) and (v_course is null or s.course_id = v_course)
       and (v_user is null or s.user_id = v_user) and (v_q is null or pr.full_name ilike v_q or pr.email ilike v_q) and (v_before is null or s.id < v_before)
     order by s.id desc limit v_lim) y;
  select (rows -> (jsonb_array_length(rows) - 1) ->> 'id')::bigint into nxt;
  return jsonb_build_object('total', total, 'rows', rows, 'next', case when jsonb_array_length(rows) = v_lim then nxt end);
end $$;
revoke execute on function public.admin_security_events(jsonb) from public, anon, service_role;
grant execute on function public.admin_security_events(jsonb) to authenticated;
