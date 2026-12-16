-- مجموعة الاختبارات: ترسل exams_for_course اسم المجموعة (config.group) ليعرضها الموقع مجلدًا واحدًا.
do $do$
declare d text := pg_get_functiondef('public.exams_for_course(text)'::regprocedure);
  a text := $a$'phase', e.config ->> 'phase',$a$;
begin
  if position($g$'group', e.config ->> 'group'$g$ in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception 'anchor not found in exams_for_course'; end if;
  execute replace(d, a, a || $b$ 'group', nullif(e.config ->> 'group', ''),$b$);
end $do$;
