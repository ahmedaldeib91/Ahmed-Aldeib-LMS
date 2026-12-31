-- وقت التعلّم الفعلي وإحصائيات المنصة (تبويبة الإدارة «إحصائيات المنصة»).
-- طُبّق على قاعدة الإنتاج بالترحيل study_time_and_platform_stats؛ يُحفظ هنا للمرجع.
-- الكتابة عبر study_ping فقط: الخادم هو من يحسب الثواني، ولا يُسجَّل وقت المدير.

create table if not exists public.study_time (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  day date not null,
  seconds integer not null default 0 check (seconds between 0 and 86400),
  last_ping timestamptz not null default now(),
  primary key (user_id, course_id, day)
);
create index if not exists study_time_day_idx on public.study_time (day);
alter table public.study_time enable row level security;
revoke all on public.study_time from anon, authenticated;

create or replace function public.study_ping(p_course text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); last timestamptz; gap numeric; credit integer;
begin
  if uid is null then return; end if;
  if exists (select 1 from public.profiles where id = uid and role = 'admin') then return; end if;
  if not exists (select 1 from public.lesson_outline where course_id = p_course) then return; end if;
  if not public.is_active() or not public.has_course_access(p_course) then return; end if;  -- حساب نشط واشتراك سارٍ (الترحيل study_ping_require_access)
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  select max(last_ping) into last from public.study_time where user_id = uid;
  gap := extract(epoch from (now() - last));
  if gap is not null and gap < 25 then return; end if;          -- تبويبان معًا يُحسبان مرة واحدة
  credit := case when gap is null or gap > 90 then 30 else least(gap, 60)::integer end;
  insert into public.study_time as s (user_id, course_id, day, seconds, last_ping)
  values (uid, p_course, (now() at time zone 'Africa/Tripoli')::date, credit, now())
  on conflict (user_id, course_id, day) do update set seconds = least(s.seconds + excluded.seconds, 57600), last_ping = now();
end $$;
revoke all on function public.study_ping(text) from public, anon;
grant execute on function public.study_ping(text) to authenticated;

create or replace function public.admin_platform_stats(p_months integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m integer := case when p_months in (1, 3, 6, 12) then p_months else 1 end;
  t_to timestamptz := now(); t_from timestamptz; t_prev timestamptz; res jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  t_from := t_to - make_interval(months => m);
  t_prev := t_from - make_interval(months => m);

  with learners as (select id, created_at from public.profiles where role is distinct from 'admin'),
  prog as (  -- كل وحدة أو برنامج ← البرنامج
    select c.id as ref, c.id as pid from public.courses c
    union select pc.course_id, pc.program_id from public.program_courses pc
  ),
  st as (select s.user_id, s.course_id, s.seconds, (s.day::timestamp at time zone 'Africa/Tripoli') as at from public.study_time s join learners l on l.id = s.user_id),
  lp as (select p.* from public.lesson_progress p join learners l on l.id = p.user_id),
  ex as (select e.user_id, e.course_id, e.submitted_at as at, e.passed, e.pct,
           least(greatest(extract(epoch from (e.submitted_at - e.started_at)), 0), 21600) as secs
         from public.exam_attempts e join learners l on l.id = e.user_id where e.submitted_at is not null),
  subs as (select s.* from public.subscriptions s join learners l on l.id = s.user_id),
  act as (
    select user_id, course_id, at from st
    union all select user_id, course_id, opened_at from lp where opened_at is not null
    union all select user_id, course_id, completed_at from lp where completed_at is not null
    union all select user_id, course_id, at from ex
  ),
  rng(k, a, b) as (values ('cur', t_from, t_to), ('prev', t_prev, t_from)),
  totals as (
    select r.k, jsonb_build_object(
      'lesson_secs', (select coalesce(sum(seconds), 0) from st where at > r.a and at <= r.b),
      'exam_secs',   (select coalesce(sum(secs), 0)::bigint from ex where at > r.a and at <= r.b),
      'active',      (select count(distinct user_id) from act where at > r.a and at <= r.b),
      'new_users',   (select count(*) from learners where created_at > r.a and created_at <= r.b),
      'new_subs',    (select count(*) from subs where created_at > r.a and created_at <= r.b),
      'completed',   (select count(*) from lp where completed_at > r.a and completed_at <= r.b),
      'opened',      (select count(*) from public.lesson_opens o join learners l on l.id = o.user_id where o.opened_at > r.a and o.opened_at <= r.b),
      'exams',       (select count(*) from ex where at > r.a and at <= r.b),
      'passed',      (select count(*) from ex where at > r.a and at <= r.b and passed),
      'avg_pct',     (select round(avg(pct), 1) from ex where at > r.a and at <= r.b),
      'trial',       (select count(*) from public.trial_results where created_at > r.a and created_at <= r.b),
      'requests',    (select count(*) from public.subscription_requests where created_at > r.a and created_at <= r.b),
      'downloads',   (select count(*) from public.file_download_log f join learners l on l.id = f.user_id where f.status = 'ok' and f.created_at > r.a and f.created_at <= r.b),
      'ai',          (select count(*) from public.ai_usage_logs u join learners l on l.id = u.user_id where u.ok and u.created_at > r.a and u.created_at <= r.b),
      'rating',      (select round(avg(rating), 1) from public.course_reviews where created_at > r.a and created_at <= r.b)
    ) as j
    from rng r
  ),
  programs as (
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'code', c.code, 'title_ar', c.title_ar, 'title_en', c.title_en,
      'lesson_secs', (select coalesce(sum(s.seconds), 0) from st s join prog p on p.ref = s.course_id where p.pid = c.id and s.at > t_from),
      'exam_secs',   (select coalesce(sum(e.secs), 0)::bigint from ex e join prog p on p.ref = e.course_id where p.pid = c.id and e.at > t_from),
      'active',      (select count(distinct a.user_id) from act a join prog p on p.ref = a.course_id where p.pid = c.id and a.at > t_from),
      'completed',   (select count(*) from lp x join prog p on p.ref = x.course_id where p.pid = c.id and x.completed_at > t_from),
      'exams',       (select count(*) from ex e join prog p on p.ref = e.course_id where p.pid = c.id and e.at > t_from),
      'passed',      (select count(*) from ex e join prog p on p.ref = e.course_id where p.pid = c.id and e.at > t_from and e.passed),
      'new_subs',    (select count(*) from subs s where s.program_id = c.id and s.created_at > t_from),
      'live_subs',   (select count(*) from subs s where s.program_id = c.id and s.status = 'active' and (s.expires_at is null or s.expires_at > t_to))
    ) order by c.code) as j
    from public.courses c where c.status = 'published'
  ),
  months as (
    select jsonb_agg(jsonb_build_object('month', to_char(g, 'YYYY-MM'),
      'secs', (select coalesce(sum(seconds), 0) from st where date_trunc('month', at at time zone 'Africa/Tripoli') = g)
            + (select coalesce(sum(secs), 0)::bigint from ex where date_trunc('month', at at time zone 'Africa/Tripoli') = g),
      'new_users', (select count(*) from learners where date_trunc('month', created_at at time zone 'Africa/Tripoli') = g),
      'completed', (select count(*) from lp where date_trunc('month', completed_at at time zone 'Africa/Tripoli') = g)
    ) order by g) as j
    from generate_series(date_trunc('month', (t_to at time zone 'Africa/Tripoli')) - make_interval(months => greatest(m, 6) - 1),
                         date_trunc('month', (t_to at time zone 'Africa/Tripoli')), interval '1 month') g
  )
  select jsonb_build_object(
    'months_back', m, 'from', t_from, 'to', t_to,
    'days', greatest(1, round(extract(epoch from (t_to - t_from)) / 86400)),
    'tracking_since', (select min(day) from public.study_time),
    'cur', (select j from totals where k = 'cur'),
    'prev', (select j from totals where k = 'prev'),
    'programs', coalesce((select j from programs), '[]'::jsonb),
    'series', coalesce((select j from months), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_platform_stats(integer) from public, anon;
grant execute on function public.admin_platform_stats(integer) to authenticated;
