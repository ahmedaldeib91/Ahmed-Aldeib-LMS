-- ترجمة إنجليزية لعناوين الوحدات والدروس، مفتاحها العنوان العربي (بعد توحيد المسافات) فلا تضيع عند النقل أو النسخ أو إعادة الترتيب.
-- الترجمات نفسها بيانات تُدار من لوحة الإدارة (نافذة الوحدة ونافذة الدرس).
create or replace function public.title_key(t text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select btrim(regexp_replace(replace(coalesce(t, ''), 'ـ', ''), '\s+', ' ', 'g')) $$;
create table if not exists public.title_translations (
  ar text primary key check (length(ar) between 1 and 200),
  en text not null check (length(en) between 1 and 250),
  updated_at timestamptz not null default now()
);
alter table public.title_translations enable row level security;
create policy title_tr_read on public.title_translations for select to anon, authenticated using (true);
create policy title_tr_insert on public.title_translations for insert to authenticated with check ((select public.is_admin()));
create policy title_tr_update on public.title_translations for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy title_tr_delete on public.title_translations for delete to authenticated using ((select public.is_admin()));
revoke all on public.title_translations from anon, authenticated;
grant select on public.title_translations to anon, authenticated;
grant insert, update, delete on public.title_translations to authenticated;
