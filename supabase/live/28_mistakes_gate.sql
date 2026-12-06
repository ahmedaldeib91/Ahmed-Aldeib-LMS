-- «اختبر أخطاءك»: يُفتح بعد إكمال الوحدات واجتياز كل اختبارات الوحدات (نفس شرط فتح الشاملة) وقبل الاختبارات الشاملة. يُفرض في الخادم.
-- لا تغيير في الجداول أو بيانات التقدّم؛ الاختبار يبقى اختياريًا (لا يُشترط لفتح الشاملة).
do $m$
declare d text; n text;
begin
  select pg_get_functiondef('public.exam_start(uuid,jsonb)'::regprocedure) into d;
  n := replace(d, 'if e.kind = ''full'' and not public._full_exams_ready(uid, e.course_id) then', 'if e.kind in (''full'', ''mistakes'') and not public._full_exams_ready(uid, e.course_id) then');
  if n = d then raise exception 'exam_start patch failed'; end if; execute n;
  select pg_get_functiondef('public.exams_for_course(text)'::regprocedure) into d;
  n := replace(d, '(e.kind = ''full'' and not public._full_exams_ready(auth.uid(), e.course_id))', '(e.kind in (''full'', ''mistakes'') and not public._full_exams_ready(auth.uid(), e.course_id))');
  if n = d then raise exception 'exams_for_course patch failed'; end if; execute n;
end $m$;

create or replace function public._exam_attempt_unit_gate() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare e public.exams;
begin
  select * into e from public.exams where id = new.exam_id;
  if e.id is null then return new; end if;
  if public.is_admin() then return new; end if;
  if e.kind in ('full', 'mistakes') then
    if not public._full_exams_ready(new.user_id, e.course_id) then raise exception 'complete all course requirements first' using errcode = '42501'; end if;
    return new;
  end if;
  if e.kind <> 'domain' or e.unit_id is null then return new; end if;
  if not exists (select 1 from public.program_courses pc where pc.program_id = e.course_id and pc.course_id = e.unit_id) then return new; end if;
  if public._has_full_scope(new.user_id, e.course_id) and not public._unit_ready(new.user_id, e.unit_id) then
    raise exception 'complete unit lessons first' using errcode = '42501';
  end if;
  return new;
end $$;
