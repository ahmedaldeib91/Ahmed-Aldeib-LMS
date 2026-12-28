-- الزائر كان يُرفض عند قراءة المصطلحات لأن السياسة تستدعي is_admin() وهي غير متاحة لدور anon.
-- للزائر: المنشور فقط دون استدعاء الدالة. للمسجّل: المنشور، وللمدير الكل.
drop policy if exists glossary_select on public.glossary_terms;
drop policy if exists glossary_select_anon on public.glossary_terms;
create policy glossary_select_anon on public.glossary_terms for select to anon using (is_published);
create policy glossary_select on public.glossary_terms for select to authenticated using (is_published or (select public.is_admin()));
