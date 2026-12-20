-- المصطلحات المهنية: جدول يدير المدير مصطلحاته (إضافة/تعديل/حذف/إخفاء). الزوار يقرؤون المنشور فقط؛ الكتابة للمدير (is_admin) فقط.
-- الموقع يرجع إلى القائمة الثابتة js/glossary-data.js إذا كان الجدول فارغًا (استيراد الـ200 من زر «استيراد المصطلحات» في اللوحة).
create table if not exists public.glossary_terms (
  id uuid primary key default gen_random_uuid(),
  group_key text not null check (group_key ~ '^[a-z]{2,20}$'),
  term_en text not null check (char_length(btrim(term_en)) between 1 and 120),
  term_ar text not null check (char_length(btrim(term_ar)) between 1 and 120),
  def_ar text not null check (char_length(btrim(def_ar)) between 1 and 2500),
  def_en text not null check (char_length(btrim(def_en)) between 1 and 2500),
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists glossary_terms_en_uq on public.glossary_terms (lower(btrim(term_en)));
alter table public.glossary_terms enable row level security;
create policy glossary_select on public.glossary_terms for select to anon, authenticated using (is_published or public.is_admin());
create policy glossary_admin_ins on public.glossary_terms for insert to authenticated with check (public.is_admin());
create policy glossary_admin_upd on public.glossary_terms for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy glossary_admin_del on public.glossary_terms for delete to authenticated using (public.is_admin());
revoke all on public.glossary_terms from anon, authenticated;
grant select on public.glossary_terms to anon, authenticated;
grant insert, update, delete on public.glossary_terms to authenticated;
