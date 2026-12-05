-- Admin Overview (Executive Dashboard): ONE aggregated read-only RPC. No new tables, no new columns.
-- Rollback: drop function if exists public.admin_overview(jsonb);
--
-- Definitions (all computed server-side from existing tables; nothing is estimated):
--   learner               profiles.role = 'learner' (admins/test staff are never counted).
--   enrollment            DISTINCT (learner, program) pair that has at least one subscription row (any status). A program here is a
--                         `courses` row (pmp, capm, ...). There is no separate enrollment table: a subscription IS the enrollment.
--   subscription (active) effective status like the admin UI: not cancelled, started, not expired (snapshot at call time).
--   active trainee        learner with >= 1 LEARNING event in the period: lesson opened/completed, exam attempt started,
--                         quiz result saved, AI question asked. Logging in alone is NOT an event (it is not tracked).
--   completion rate       among (learner, program) pairs with a non-cancelled subscription whose program has published, visible
--                         lessons: share that completed ALL of those lessons, as of the period end (previous value: as of the start).
--   exam pass rate        submitted attempts of learners with a pass/fail result, kinds full/domain (practice "mistakes" excluded).
--   revenue               NOT AVAILABLE: no payments table and no amount on subscriptions/courses. Returned as available=false.
--   engagement            active trainees / learners with an active account (period).
-- Comparison = the immediately preceding period of the same length.

create or replace function public.admin_overview(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_to timestamptz; v_from timestamptz; v_pf timestamptz; v_len interval; v_tz text := 'UTC'; v_gran text; r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p := coalesce(p, '{}'::jsonb);
  v_to := coalesce(nullif(p ->> 'to', '')::timestamptz, now());
  v_from := coalesce(nullif(p ->> 'from', '')::timestamptz, v_to - interval '30 days');
  if v_from >= v_to then raise exception 'invalid range: from must be before to' using errcode = '22023'; end if;
  if v_to - v_from > interval '800 days' then raise exception 'invalid range: at most 800 days' using errcode = '22023'; end if;
  if nullif(p ->> 'tz', '') is not null and exists (select 1 from pg_timezone_names where name = p ->> 'tz') then v_tz := p ->> 'tz'; end if;
  v_len := v_to - v_from; v_pf := v_from - v_len;
  v_gran := case when v_len <= interval '62 days' then 'day' when v_len <= interval '200 days' then 'week' else 'month' end;

  with
  lr as (select id, status, created_at from public.profiles where role = 'learner'),
  subs as (
    select s.user_id, s.program_id, s.scope, s.created_at,
           case when s.status = 'cancelled' then 'cancelled'
                when s.status = 'pending' or s.starts_at > now() then 'pending'
                when s.expires_at is not null and s.expires_at <= now() then 'expired'
                else 'active' end as eff
      from public.subscriptions s join lr on lr.id = s.user_id),
  pairs_all as (select user_id, program_id, min(created_at) first_at from subs group by 1, 2),
  pairs_nc as (select user_id, program_id, min(created_at) first_at from subs where eff <> 'cancelled' group by 1, 2),
  progs as (select id, title_ar, title_en, status from public.courses where archived_at is null),
  req as (
    select pc.program_id, o.course_id as unit, o.lesson_idx
      from public.program_courses pc join public.lesson_outline o on o.course_id = pc.course_id
     where o.status = 'published' and not o.hidden),
  req_n as (select program_id, count(*) n from req group by 1),
  done as (
    select pn.user_id, pn.program_id,
           count(*) filter (where lp.completed_at < v_to) d_to, count(*) filter (where lp.completed_at < v_from) d_from
      from pairs_nc pn join req on req.program_id = pn.program_id
      join public.lesson_progress lp on lp.user_id = pn.user_id and lp.course_id = req.unit and lp.lesson_idx = req.lesson_idx and lp.completed_at is not null
     group by 1, 2),
  cp as (
    select pn.user_id, pn.program_id, pn.first_at, rn.n, coalesce(d.d_to, 0) d_to, coalesce(d.d_from, 0) d_from
      from pairs_nc pn join req_n rn on rn.program_id = pn.program_id and rn.n > 0
      left join done d on d.user_id = pn.user_id and d.program_id = pn.program_id),
  ev as (
    select e.user_id, e.ts from (
      select user_id, completed_at ts from public.lesson_progress where completed_at is not null
      union all select user_id, opened_at from public.lesson_progress where opened_at is not null
      union all select user_id, opened_at from public.lesson_opens
      union all select user_id, started_at from public.exam_attempts
      union all select user_id, updated_at from public.quiz_results
      union all select user_id, created_at from public.ai_messages where role = 'user') e
      join lr on lr.id = e.user_id where e.ts >= v_pf and e.ts < v_to),
  ea as (
    select a.course_id, a.passed, a.submitted_at from public.exam_attempts a join lr on lr.id = a.user_id
     where a.status = 'submitted' and a.kind <> 'mistakes' and a.passed is not null and a.submitted_at >= v_pf and a.submitted_at < v_to),
  series as (select gs::date as d from generate_series(date_trunc(v_gran, v_from at time zone v_tz), date_trunc(v_gran, (v_to - interval '1 microsecond') at time zone v_tz), ('1 ' || v_gran)::interval) gs)
  select jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to, 'prev_from', v_pf, 'tz', v_tz, 'granularity', v_gran),
    'generated_at', now(),
    'trainees', jsonb_build_object(
      'total', (select count(*) from lr where created_at < v_to),
      'active_accounts', (select count(*) from lr where created_at < v_to and status = 'active'),
      'suspended', (select count(*) from lr where created_at < v_to and status <> 'active'),
      'new', (select count(*) from lr where created_at >= v_from and created_at < v_to),
      'new_prev', (select count(*) from lr where created_at >= v_pf and created_at < v_from),
      'no_subscription', (select count(*) from lr where created_at < v_to and id not in (select user_id from subs))),
    'active_trainees', jsonb_build_object(
      'value', (select count(distinct user_id) from ev where ts >= v_from),
      'prev', (select count(distinct user_id) from ev where ts < v_from),
      'base', (select count(*) from lr where created_at < v_to and status = 'active')),
    'programs', jsonb_build_object(
      'total', (select count(*) from progs), 'published', (select count(*) from progs where status = 'published'),
      'with_content', (select count(distinct program_id) from req_n where n > 0)),
    'enrollments', jsonb_build_object(
      'total', (select count(*) from pairs_all where first_at < v_to),
      'new', (select count(*) from pairs_all where first_at >= v_from and first_at < v_to),
      'prev', (select count(*) from pairs_all where first_at >= v_pf and first_at < v_from),
      'subscription_rows', (select count(*) from subs where created_at < v_to)),
    'completion', jsonb_build_object(
      'pairs', (select count(*) from cp where first_at < v_to),
      'completed', (select count(*) from cp where first_at < v_to and d_to = n),
      'pairs_prev', (select count(*) from cp where first_at < v_from),
      'completed_prev', (select count(*) from cp where first_at < v_from and d_from = n),
      'avg_progress', (select round(100 * avg(d_to::numeric / n), 1) from cp where first_at < v_to)),
    'exams', jsonb_build_object(
      'attempts', (select count(*) from ea where submitted_at >= v_from),
      'passed', (select count(*) from ea where submitted_at >= v_from and passed),
      'attempts_prev', (select count(*) from ea where submitted_at < v_from),
      'passed_prev', (select count(*) from ea where submitted_at < v_from and passed)),
    'subscriptions', jsonb_build_object(
      'active', (select count(*) from subs where eff = 'active'), 'pending', (select count(*) from subs where eff = 'pending'),
      'expired', (select count(*) from subs where eff = 'expired'), 'cancelled', (select count(*) from subs where eff = 'cancelled'),
      'new', (select count(*) from subs where created_at >= v_from and created_at < v_to),
      'prev', (select count(*) from subs where created_at >= v_pf and created_at < v_from),
      'by_scope', (select coalesce(jsonb_object_agg(scope, n), '{}'::jsonb) from (select scope, count(*) n from subs where eff = 'active' group by 1) x)),
    'revenue', jsonb_build_object('available', false, 'reason', 'no_payment_data'),
    'certificates', jsonb_build_object(
      'total', (select count(*) from public.certificates where status = 'valid' and issued_at < v_to),
      'new', (select count(*) from public.certificates where status = 'valid' and issued_at >= v_from and issued_at < v_to),
      'prev', (select count(*) from public.certificates where status = 'valid' and issued_at >= v_pf and issued_at < v_from)),
    'engagement', jsonb_build_object(
      'lessons_completed', (select count(*) from public.lesson_progress lp join lr on lr.id = lp.user_id where lp.completed_at >= v_from and lp.completed_at < v_to),
      'lessons_completed_prev', (select count(*) from public.lesson_progress lp join lr on lr.id = lp.user_id where lp.completed_at >= v_pf and lp.completed_at < v_from),
      'exams_started', (select count(*) from public.exam_attempts a join lr on lr.id = a.user_id where a.started_at >= v_from and a.started_at < v_to),
      'exams_started_prev', (select count(*) from public.exam_attempts a join lr on lr.id = a.user_id where a.started_at >= v_pf and a.started_at < v_from),
      'ai_questions', (select count(*) from public.ai_messages m join lr on lr.id = m.user_id where m.role = 'user' and m.created_at >= v_from and m.created_at < v_to),
      'ai_questions_prev', (select count(*) from public.ai_messages m join lr on lr.id = m.user_id where m.role = 'user' and m.created_at >= v_pf and m.created_at < v_from)),
    'series', coalesce((select jsonb_agg(jsonb_build_object('day', s.d,
        'enrollments', coalesce((select count(*) from pairs_all pa where date_trunc(v_gran, pa.first_at at time zone v_tz)::date = s.d and pa.first_at >= v_from and pa.first_at < v_to), 0),
        'registrations', coalesce((select count(*) from lr where date_trunc(v_gran, lr.created_at at time zone v_tz)::date = s.d and lr.created_at >= v_from and lr.created_at < v_to), 0)) order by s.d) from series s), '[]'::jsonb),
    'by_program', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'title_ar', g.title_ar, 'title_en', g.title_en, 'status', g.status,
        'enrolled', (select count(distinct user_id) from subs where program_id = g.id),
        'sub_active', (select count(*) from subs where program_id = g.id and eff = 'active'),
        'sub_pending', (select count(*) from subs where program_id = g.id and eff = 'pending'),
        'sub_expired', (select count(*) from subs where program_id = g.id and eff = 'expired'),
        'sub_cancelled', (select count(*) from subs where program_id = g.id and eff = 'cancelled'),
        'lessons', (select coalesce(max(n), 0) from req_n where program_id = g.id),
        'pairs', (select count(*) from cp where program_id = g.id and first_at < v_to),
        'completed', (select count(*) from cp where program_id = g.id and first_at < v_to and d_to = n),
        'avg_progress', (select round(100 * avg(d_to::numeric / n), 1) from cp where program_id = g.id and first_at < v_to),
        'exam_attempts', (select count(*) from ea where course_id = g.id and submitted_at >= v_from),
        'exam_passed', (select count(*) from ea where course_id = g.id and submitted_at >= v_from and passed)
      ) order by (select count(distinct user_id) from subs where program_id = g.id) desc, g.id) from progs g), '[]'::jsonb))
    into r;
  return r;
end $$;
revoke execute on function public.admin_overview(jsonb) from public, anon, service_role;
grant execute on function public.admin_overview(jsonb) to authenticated;
