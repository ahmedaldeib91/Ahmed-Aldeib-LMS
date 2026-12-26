-- تفاصيل أداء متدرب في الاختبارات (للمدير فقط، قراءة): المجال والصعوبة وصحة الإجابة دون نص الأسئلة.
create or replace function public.admin_learner_exam_detail(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('course_id', a.course_id, 'kind', a.kind, 'title', a.exam_title, 'pct', a.pct, 'passed', a.passed,
      'at', coalesce(a.submitted_at, a.started_at),
      'q', coalesce((select jsonb_agg(jsonb_build_object('domain', x ->> 'domain', 'difficulty', x ->> 'difficulty', 'ok', (x ->> 'ok')::boolean, 'got', x -> 'got', 'max', x -> 'max'))
            from jsonb_array_elements(case when jsonb_typeof(a.per_q) = 'array' then a.per_q else '[]'::jsonb end) x), '[]'::jsonb))
    order by coalesce(a.submitted_at, a.started_at) desc)
    from public.exam_attempts a where a.user_id = p_user and a.status <> 'in_progress'), '[]'::jsonb);
end $$;
revoke all on function public.admin_learner_exam_detail(uuid) from public, anon;
grant execute on function public.admin_learner_exam_detail(uuid) to authenticated;
