-- لا تُقرأ الترجمة إلا لعنوان يراه القارئ أصلًا (الاستعلامان يخضعان لصلاحيات القراءة على الدروس والوحدات).
drop policy if exists title_tr_read on public.title_translations;
create policy title_tr_read_anon on public.title_translations for select to anon using (
  exists (select 1 from public.lesson_outline o where public.title_key(o.title) = ar)
  or exists (select 1 from public.course_units u where public.title_key(u.title) = ar));
create policy title_tr_read_auth on public.title_translations for select to authenticated using (
  (select public.is_admin())
  or exists (select 1 from public.lesson_outline o where public.title_key(o.title) = ar)
  or exists (select 1 from public.course_units u where public.title_key(u.title) = ar));
create index if not exists lesson_outline_title_key_idx on public.lesson_outline (public.title_key(title));
create index if not exists course_units_title_key_idx on public.course_units (public.title_key(title));
