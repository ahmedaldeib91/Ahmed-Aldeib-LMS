-- تطبيق Android للاختبارات: يقبله الخادم كما يقبل Safe Exam Browser (2026-12-23).
-- التطبيق يرسل p_seb.app = sha256(رابط الصفحة + مفتاحه). المفتاح في جدول مغلق لا يقرؤه أي مستخدم ولا يدخل سجل التدقيق.
-- سلوك Safe Exam Browser لا يتغير. للتراجع: delete from public.seb_app_keys;
create table if not exists public.seb_app_keys (
  key text primary key,
  created_at timestamptz not null default now()
);
alter table public.seb_app_keys enable row level security;
revoke all on public.seb_app_keys from public, anon, authenticated;
insert into public.seb_app_keys (key)
  select encode(extensions.gen_random_bytes(32), 'hex') where not exists (select 1 from public.seb_app_keys);

do $patch$
declare d text := pg_get_functiondef('public._seb_verify(jsonb)'::regprocedure);
        old text := 'if public.is_admin() then return; end if;';
begin
  if position('seb_app_keys' in d) > 0 then return; end if;
  if position(old in d) = 0 then raise exception 'patch text not found'; end if;
  execute replace(d, old, old || $new$
  if coalesce(p ->> 'app', '') <> '' and starts_with(url, 'https://ahmedaldeib.ly/')
     and exists (select 1 from public.seb_app_keys a where lower(p ->> 'app') = encode(extensions.digest(url || a.key, 'sha256'), 'hex')) then return; end if;$new$);
end $patch$;
