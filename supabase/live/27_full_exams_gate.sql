-- الاختبارات الشاملة: مقفلة حتى إكمال كل الوحدات (دروس + مصادر مطلوبة) واجتياز كل اختبارات الوحدات. تُفرض في الخادم (exam_start + مشغّل المحاولات + القوائم).
-- مشتركو الاختبارات فقط (بلا نطاق كامل) يبقى شرطهم اجتياز اختبارات المجالات. لا تغيير في الجداول أو بيانات التقدّم.
create or replace function public._full_exams_ready(p_uid uuid, p_prog text) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select public._cert_domain_exams_ok(p_uid, p_prog)
    and (not public._has_full_scope(p_uid, p_prog) or not exists (
      select 1 from public.program_courses pc join public.course_units cu on cu.course_id = pc.course_id
      where pc.program_id = p_prog and not cu.hidden and not public._unit_ready(p_uid, pc.course_id)));
$$;
revoke all on function public._full_exams_ready(uuid, text) from public, anon, authenticated;

do $m$
declare d text; n text;
begin
  -- exam_start
  select pg_get_functiondef('public.exam_start(uuid,jsonb)'::regprocedure) into d;
  n := regexp_replace(d, 'if e\.kind = ''full'' and exists \(select 1 from public\.exams dx.*?''complete domain exams first''; end if;',
    'if e.kind = ''full'' and not public._full_exams_ready(uid, e.course_id) then raise exception ''complete all course requirements first''; end if;');
  if n = d then raise exception 'exam_start patch failed'; end if; execute n;
  -- study_plan
  select pg_get_functiondef('public.study_plan(text)'::regprocedure) into d;
  n := replace(d, 'select not exists (select 1 from jsonb_array_elements(ex) z where z ->> ''kind'' = ''domain'' and not (z ->> ''passed'')::boolean) into all_dom;', 'all_dom := public._full_exams_ready(uid, p_program);');
  if n = d then raise exception 'study_plan patch failed'; end if; execute n;
  -- exams_for_course
  select pg_get_functiondef('public.exams_for_course(text)'::regprocedure) into d;
  n := regexp_replace(d, '''locked'', \(e\.kind = ''full'' and exists \(.*?ax\.passed\)\)\), ''domain_total''', '''locked'', (e.kind = ''full'' and not public._full_exams_ready(auth.uid(), e.course_id)), ''domain_total''');
  if n = d then raise exception 'exams_for_course patch failed'; end if; execute n;
end $m$;

create or replace function public._exam_attempt_unit_gate() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare e public.exams;
begin
  select * into e from public.exams where id = new.exam_id;
  if e.id is null then return new; end if;
  if public.is_admin() then return new; end if;
  if e.kind = 'full' then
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
