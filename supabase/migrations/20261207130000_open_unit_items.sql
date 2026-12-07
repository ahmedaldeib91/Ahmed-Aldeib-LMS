-- داخل الوحدة: البطاقات والخريطة واختبار الوحدة تُفتح دون اشتراط إكمال الدروس.
-- شروط الاشتراك وبوابة الاختبارات الشاملة و«أخطائك» تبقى كما هي.
create or replace function pg_temp.patch(p_fn regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_old in d) = 0 then raise exception 'patch text not found in %', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch('public.unit_resource_get(uuid)', $o$if not public._unit_lessons_done(uid, r.unit_id) then raise exception 'complete unit lessons first' using errcode = '42501'; end if;$o$, '');
select pg_temp.patch('public.unit_resource_complete(uuid)', $o$if not public._unit_lessons_done(uid, r.unit_id) then raise exception 'complete unit lessons first' using errcode = '42501'; end if;$o$, '');
select pg_temp.patch('public.course_activities(text)', $o$adm or public._unit_lessons_done(uid, cu.course_id)$o$, 'true');
select pg_temp.patch('public.study_plan(text)', $o$when not req_ok then 'locked' else$o$, 'else');
select pg_temp.patch('public.study_plan(text)', $o$elsif v_full and ej ->> 'link' = 'explicit' and not coalesce((ucomp ->> (ej ->> 'unit_id'))::boolean, true) then lock_r := 'lessons';$o$, '');
select pg_temp.patch('public._exam_attempt_unit_gate()', $o$if public._has_full_scope(new.user_id, e.course_id) and not public._unit_ready(new.user_id, e.unit_id) then
    raise exception 'complete unit lessons first' using errcode = '42501';
  end if;$o$, '');
