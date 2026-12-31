-- أرقام «نظرة عامة» التي لا ترجعها admin_overview: ساعات التعلّم والطلبات والاستخدام، لأي فترة ودورة.
-- p = {from, to, program?}. للمدير فقط. تُطبَّق بالترحيل admin_learning_for_overview.
create or replace function public.admin_learning(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t_from timestamptz := (p->>'from')::timestamptz; t_to timestamptz := (p->>'to')::timestamptz;
  v_prog text := nullif(p->>'program', ''); t_prev timestamptz; res jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if t_from is null or t_to is null or t_to <= t_from then raise exception 'invalid range' using errcode = '22023'; end if;
  t_prev := t_from - (t_to - t_from);

  with learners as (select id from public.profiles where role is distinct from 'admin'),
  prog as (select c.id as ref, c.id as pid from public.courses c union select pc.course_id, pc.program_id from public.program_courses pc),
  hrs as (
    select 'lesson' as k, s.seconds::numeric as secs, (s.day::timestamp at time zone 'Africa/Tripoli') as at, pr.pid
      from public.study_time s join learners l on l.id = s.user_id left join prog pr on pr.ref = s.course_id
    union all
    select 'exam', least(greatest(extract(epoch from (e.submitted_at - e.started_at)), 0), 21600), e.submitted_at, pr.pid
      from public.exam_attempts e join learners l on l.id = e.user_id left join prog pr on pr.ref = e.course_id
      where e.submitted_at is not null
  ),
  mine as (select * from hrs h where v_prog is null or h.pid = v_prog),
  rng(k, a, b) as (values ('cur', t_from, t_to), ('prev', t_prev, t_from)),
  totals as (
    select r.k, jsonb_build_object(
      'lesson_secs', (select coalesce(sum(secs), 0)::bigint from mine where k = 'lesson' and at >= r.a and at < r.b),
      'exam_secs',   (select coalesce(sum(secs), 0)::bigint from mine where k = 'exam' and at >= r.a and at < r.b),
      'requests',    (select count(*) from public.subscription_requests q where q.created_at >= r.a and q.created_at < r.b and (v_prog is null or q.program_id = v_prog)),
      'trial',       (select count(*) from public.trial_results t where t.created_at >= r.a and t.created_at < r.b),
      'downloads',   (select count(*) from public.file_download_log f join learners l on l.id = f.user_id where f.status = 'ok' and f.created_at >= r.a and f.created_at < r.b),
      'ai',          (select count(*) from public.ai_usage_logs u join learners l on l.id = u.user_id left join prog pr on pr.ref = u.course_id
                        where u.ok and u.created_at >= r.a and u.created_at < r.b and (v_prog is null or pr.pid = v_prog)),
      'rating',      (select round(avg(rating), 1) from public.course_reviews w where w.created_at >= r.a and w.created_at < r.b and (v_prog is null or w.program_id = v_prog))
    ) as j
    from rng r
  ),
  months as (
    select jsonb_agg(jsonb_build_object('month', to_char(g, 'YYYY-MM'),
      'secs', (select coalesce(sum(secs), 0)::bigint from mine where date_trunc('month', at at time zone 'Africa/Tripoli') = g)) order by g) as j
    from generate_series(date_trunc('month', (t_to - interval '1 second') at time zone 'Africa/Tripoli') - interval '11 months',
                         date_trunc('month', (t_to - interval '1 second') at time zone 'Africa/Tripoli'), interval '1 month') g
  )
  select jsonb_build_object(
    'cur', (select j from totals where k = 'cur'),
    'prev', (select j from totals where k = 'prev'),
    'series', (select j from months),
    'tracking_since', (select min(day) from public.study_time),
    'by_program', coalesce((select jsonb_object_agg(x.pid, x.secs) from (
        select pid, sum(secs)::bigint as secs from mine where pid is not null and at >= t_from and at < t_to group by pid) x), '{}'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_learning(jsonb) from public, anon;
grant execute on function public.admin_learning(jsonb) to authenticated;
