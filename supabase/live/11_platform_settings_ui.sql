-- Live copy of supabase/migrations/20261202170000_platform_settings_ui.sql (applied to project as migration 'platform_settings_ui'). Idempotent: safe to re-run.
-- Platform Settings UI (System Administration, phase 4): stricter per-key validation + brand-assets bucket.
--
-- 1. _setting_validate is kept intact and renamed to _setting_validate_base; a new _setting_validate runs the base
--    rules FIRST (so every existing rule, the "null value (use reset)" contract of admin_save_settings and the
--    secret-key rejection keep working) and then adds key-specific rules used by the settings page:
--      * fonts: allow-list slugs only (no arbitrary font names / external URLs)
--      * brand images (logo, dark_logo, favicon): '' or same-origin assets/ path or the public brand-assets bucket
--      * bilingual texts ({ar,en}) with per-key length caps; any HTML-tag-like or on*= text is rejected
--      * tighter numeric ranges for font size, radius, exam display, security/privacy policy numbers
--    Purely additive: it can only REJECT more values, never accept something the base rejected.
-- 2. Storage bucket brand-assets: public read (logos/favicon are shown to visitors), 1 MiB, png/jpeg/webp/ico only
--    (SVG deliberately NOT allowed: it can carry script). Writes/updates/deletes/listing: admins only (is_admin()).
--
-- Rollback:
--   drop function if exists public._setting_validate(text, jsonb);
--   alter function public._setting_validate_base(text, jsonb) rename to _setting_validate;
--   revoke execute on function public._setting_validate(text, jsonb) from public, anon, authenticated, service_role;
--   drop policy if exists brand_assets_admin_select on storage.objects;  (and _insert/_update/_delete)
--   delete from storage.buckets where id = 'brand-assets';   -- only after emptying it from the dashboard

-- ============================================================ 1. validator wrapper
do $$
begin
  if to_regprocedure('public._setting_validate_base(text, jsonb)') is null then
    alter function public._setting_validate(text, jsonb) rename to _setting_validate_base;
  end if;
end $$;
revoke execute on function public._setting_validate_base(text, jsonb) from public, anon, authenticated, service_role;

create or replace function public._setting_validate(p_key text, v jsonb)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare
  err text; leaf text; t text; s text; num numeric; maxlen int; e record;
  re_bucket constant text := '^https://[a-z0-9]{20}\.supabase\.co/storage/v1/object/public/brand-assets/[A-Za-z0-9._/-]{1,200}$';
  re_asset  constant text := '^assets/[A-Za-z0-9._/-]{1,200}$';
  re_html   constant text := '(<\s*/?\s*[A-Za-z!?]|\mon[a-z]+\s*=)';
begin
  err := public._setting_validate_base(p_key, v);
  if err is not null then return err; end if;           -- includes 'null value (use reset)' for deletes
  leaf := regexp_replace(p_key, '^.*\.', '');
  t := jsonb_typeof(v);
  s := case when t = 'string' then v #>> '{}' end;
  if t = 'number' then num := (v #>> '{}')::numeric; end if;

  -- fonts: allow-list only (must match js/site-settings.js FONTS)
  if p_key ~ '^theme\.(public|instructor|student)\.(font_family|heading_font)$' then
    return case when s in ('default', 'plex', 'alexandria', 'inter', 'manrope', 'system') then null else 'font not in allow-list' end;
  end if;
  if p_key ~ '^theme\.(public|instructor|student)\.base_font_size$' then
    return case when num between 14 and 20 then null else 'base font size must be 14..20' end;
  end if;
  if p_key ~ '^theme\.(public|instructor|student)\.radius$' then
    return case when num between 0 and 24 then null else 'radius must be 0..24' end;
  end if;

  -- brand images: only our bucket or a same-origin assets/ path
  if p_key in ('brand.logo', 'brand.dark_logo', 'brand.favicon') then
    return case when s = '' or ((s ~ re_bucket or s ~ re_asset) and s !~ '\.\.') then null
                else 'image must be uploaded to brand-assets (or an assets/ path)' end;
  end if;

  -- bilingual public texts: {ar,en} objects with per-key caps, no HTML
  maxlen := case p_key when 'brand.name' then 80 when 'brand.tagline' then 200 when 'brand.footer_text' then 300
                       when 'maintenance.message' then 1000 when 'registration.closed_message' then 500 else null end;
  if maxlen is not null then
    if t <> 'object' then return 'text {ar,en} expected'; end if;
    for e in select x.key, x.value from jsonb_each(v) x loop
      if length(e.value #>> '{}') > maxlen then return 'text too long (<= ' || maxlen || ')'; end if;
    end loop;
  end if;
  if p_key ~ '^(brand|maintenance|registration|general|privacy|i18n)\.' and v::text ~* re_html then
    return 'HTML / script-like text is not allowed';
  end if;

  -- exam display (display only)
  if p_key = 'exam_display.question_font_size' then
    return case when num between 14 and 28 then null else 'question font size must be 14..28' end;
  end if;
  if p_key = 'exam_display.question_line_height' then
    return case when num between 1.2 and 2.6 then null else 'line height must be 1.2..2.6' end;
  end if;

  -- policy numbers
  if p_key = 'security.min_password_length' then
    return case when num between 8 and 128 then null else 'must be 8..128' end;
  end if;
  if p_key = 'security.session_timeout_minutes' then
    return case when num between 5 and 43200 then null else 'must be 5..43200' end;
  end if;
  if p_key = 'privacy.data_retention_days' then
    return case when num between 0 and 3650 then null else 'must be 0..3650' end;
  end if;
  return null;
end $$;
revoke execute on function public._setting_validate(text, jsonb) from public, anon, authenticated, service_role;

-- ============================================================ 2. brand-assets bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-assets', 'brand-assets', true, 1048576, array['image/png', 'image/jpeg', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Public files are served through /storage/v1/object/public/ without any SELECT policy; listing stays admin-only.
drop policy if exists brand_assets_admin_select on storage.objects;
create policy brand_assets_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'brand-assets' and (select public.is_admin()));
drop policy if exists brand_assets_admin_insert on storage.objects;
create policy brand_assets_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'brand-assets' and (select public.is_admin()));
drop policy if exists brand_assets_admin_update on storage.objects;
create policy brand_assets_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'brand-assets' and (select public.is_admin()))
  with check (bucket_id = 'brand-assets' and (select public.is_admin()));
drop policy if exists brand_assets_admin_delete on storage.objects;
create policy brand_assets_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'brand-assets' and (select public.is_admin()));
