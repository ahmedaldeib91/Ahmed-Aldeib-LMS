-- System Administration, phase 1 (database): platform settings store.
--
-- platform_settings          key -> jsonb value. EMPTY table = current look (defaults live in client code);
--                            nothing is seeded. scope is decided by the server (_setting_scope) and enforced by a
--                            CHECK constraint, so a client can never mark an admin key public.
-- platform_settings_history  one row per changed key (old/new value, who, when, note). Append-only
--                            (same immutability triggers as audit_logs). Enables "restore previous" (re-save
--                            old_value) and "revert to default" (save JSON null / reset a group).
-- Reads:  public_platform_settings()  anon + authenticated, scope='public' rows only.
--         admin_get_settings(), admin_settings_history()  admin only.
-- Writes: admin_save_settings(), admin_reset_settings()  admin only; no direct table writes for anyone.
--
-- Key grammar: <group>.<leaf>[.<leaf>]{0,2}, groups: brand, theme.public, theme.instructor, theme.student,
-- badges, exam_display, i18n, general, registration, notifications, security, privacy, maintenance.
-- Scope: security.* and notifications.* are 'admin' unless the leaf starts with public_; any leaf starting
-- with admin_ is 'admin'; everything else is 'public'.
-- Value shape is chosen by the leaf name (see _setting_validate): *_color -> #RRGGBB, *_url/logo/... -> https
-- or same-origin path, font_size 10..40, spacing/radius/gap/padding/margin 0..64, *mode/*layout/... enums,
-- booleans for enabled/is_/show_/..., e-mail, phone, dates, counts, bilingual text {ar,en} <= 2000 chars.
-- Secret-looking leaves (password, token, secret, api_key, ...) are rejected: secrets never live here.
-- The front-end phase may need new leaf names: extend _setting_validate with CREATE OR REPLACE.
--
-- Rollback:
--   drop function if exists public.public_platform_settings();
--   drop function if exists public.admin_get_settings();
--   drop function if exists public.admin_save_settings(jsonb, text, timestamptz);
--   drop function if exists public.admin_reset_settings(text, text);
--   drop function if exists public.admin_settings_history(text, int);
--   drop table if exists public.platform_settings_history;
--   drop table if exists public.platform_settings;
--   drop function if exists public._setting_validate(text, jsonb);
--   drop function if exists public._setting_scope(text);

-- ============================================================ 1. helpers
create or replace function public._setting_scope(p_key text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case
    when regexp_replace(p_key, '^.*\.', '') like 'admin\_%' then 'admin'
    when p_key ~ '^(security|notifications)\.' and regexp_replace(p_key, '^.*\.', '') not like 'public\_%' then 'admin'
    else 'public' end;
$$;
revoke execute on function public._setting_scope(text) from public, anon, authenticated, service_role;

-- Returns NULL when (key, value) is acceptable, otherwise an error message.
create or replace function public._setting_validate(p_key text, v jsonb)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare
  leaf text; t text; s text; num numeric; e record;
  re_https constant text := '^https://[A-Za-z0-9.-]+(:[0-9]{2,5})?(/[^\s"''<>\\`]*)?$';
  re_path  constant text := '^/?[A-Za-z0-9_-][A-Za-z0-9._/-]{0,255}$';  -- PG regex repetition max is 255 (fixed by 20261202120400)
  re_email constant text := '^[^\s@<>()"'',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$';
  re_ctrl  constant text := '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]';
begin
  if p_key is null or length(p_key) > 120 or p_key !~ ('^(brand|theme\.(public|instructor|student)|badges|exam_display|i18n|general|registration|notifications|security|privacy|maintenance)'
                                                        || '\.[a-z][a-z0-9_]{0,60}(\.[a-z][a-z0-9_]{0,60}){0,2}$') then
    return 'unknown key';
  end if;
  leaf := regexp_replace(p_key, '^.*\.', '');
  if leaf ~ '(^|_)(secret|secrets|token|tokens|password|passwd|api_?key|private_?key|client_secret|credential|credentials)$' then
    return 'secret-like keys are not allowed in settings';
  end if;
  if v is null or jsonb_typeof(v) = 'null' then return 'null value (use reset)'; end if;
  if length(v::text) > 8000 then return 'value too large'; end if;
  if v::text ~* '"(api_?key|secret|token|password|private_?key)"\s*:' then return 'secret-like nested key'; end if;
  t := jsonb_typeof(v);
  s := case when t = 'string' then v #>> '{}' end;
  if s is not null and (s ~ re_ctrl or s ~* '(<\s*script|javascript:|vbscript:|data:text/html)') then return 'invalid characters'; end if;
  if t = 'number' then num := (v #>> '{}')::numeric; end if;

  -- booleans
  if leaf ~ '(^|_)(enabled|disabled|visible|hidden|required|allowed|active)$' or leaf ~ '^(is|show|hide|allow|enable|require|use|has|auto)_' then
    return case when t = 'boolean' then null else 'boolean expected' end;
  end if;
  -- colors
  if leaf ~ '(^|_)colou?r$' or leaf ~ '^colou?r_' then
    return case when s ~ '^#[0-9A-Fa-f]{6}$' then null else 'color must be #RRGGBB' end;
  end if;
  -- URLs / images
  if leaf ~ '(^|_)(url|href|link|logo|image|img|icon|favicon|avatar|cover|banner|background_image)$' then
    if s is null or length(s) > 500 then return 'url string expected (<= 500)'; end if;
    return case when s = '' or s ~ re_https or (s ~ re_path and s !~ '\.\.') then null else 'url must be https:// or a same-origin path' end;
  end if;
  -- sizes / spacing
  if leaf ~ '(^|_)font_size$' then
    return case when num between 10 and 40 then null else 'font size must be 10..40' end;
  end if;
  if leaf ~ '(^|_)(spacing|radius|gap|padding|margin)$' then
    return case when num between 0 and 64 then null else 'value must be 0..64' end;
  end if;
  if leaf ~ '(^|_)line_height$' then
    return case when num between 0.8 and 3 then null else 'line height must be 0.8..3' end;
  end if;
  if leaf ~ '(^|_)(scale|zoom)$' then
    return case when num between 0.5 and 2 then null else 'scale must be 0.5..2' end;
  end if;
  if leaf ~ '(^|_)opacity$' then
    return case when num between 0 and 1 then null else 'opacity must be 0..1' end;
  end if;
  if leaf ~ '(^|_)(width|height)$' then
    return case when num between 0 and 4000 then null else 'value must be 0..4000' end;
  end if;
  if leaf ~ '(^|_)(font|font_family)$' then
    return case when s ~ '^[A-Za-z0-9 -]{1,60}$' then null else 'font family: letters, digits, spaces, dashes' end;
  end if;
  if leaf ~ '(^|_)font_weight$' then
    return case when num in (300, 400, 500, 600, 700, 800, 900) then null else 'font weight must be 300..900' end;
  end if;
  -- enums
  if leaf ~ '(^|_)mode$' then
    return case when s in ('light', 'dark', 'auto', 'system', 'on', 'off') then null else 'mode must be light|dark|auto|system|on|off' end;
  end if;
  if leaf ~ '(^|_)theme$' then
    return case when s in ('light', 'dark', 'auto', 'system', 'default', 'classic', 'modern', 'navy', 'gold') then null else 'invalid theme' end;
  end if;
  if leaf ~ '(^|_)layout$' then
    return case when s in ('default', 'compact', 'comfortable', 'wide', 'boxed', 'cards', 'list', 'grid', 'table', 'sidebar', 'topbar', 'one_page', 'paged') then null else 'invalid layout' end;
  end if;
  if leaf ~ '(^|_)density$' then
    return case when s in ('compact', 'normal', 'comfortable') then null else 'density must be compact|normal|comfortable' end;
  end if;
  if leaf ~ '(^|_)(align|alignment)$' then
    return case when s in ('start', 'center', 'end', 'left', 'right') then null else 'invalid alignment' end;
  end if;
  if leaf ~ '(^|_)position$' then
    return case when s in ('top', 'bottom', 'start', 'end', 'left', 'right', 'center') then null else 'invalid position' end;
  end if;
  if leaf ~ '(^|_)(lang|language|locale)$' then
    return case when s in ('ar', 'en') then null else 'language must be ar|en' end;
  end if;
  if leaf ~ '(^|_)(direction|dir)$' then
    return case when s in ('rtl', 'ltr', 'auto') then null else 'direction must be rtl|ltr|auto' end;
  end if;
  if leaf ~ '(^|_)(style|variant|shape|preset|format)$' then
    return case when s ~ '^[a-z][a-z0-9_-]{0,30}$' then null else 'lowercase slug expected' end;
  end if;
  -- contact
  if leaf ~ '(^|_)email$' then
    return case when s = '' or (length(s) <= 254 and s ~ re_email) then null else 'invalid email' end;
  end if;
  if leaf ~ '(^|_)(phone|whatsapp|mobile)$' then
    return case when s = '' or s ~ '^[0-9+() -]{5,25}$' then null else 'invalid phone' end;
  end if;
  -- dates
  if leaf ~ '(^|_)(at|date|from|until|until_at)$' then
    if s is null or length(s) > 40 then return 'ISO date string expected'; end if;
    if s = '' then return null; end if;
    begin perform s::timestamptz; exception when others then return 'invalid date'; end;
    return null;
  end if;
  -- numbers
  if leaf ~ '(^|_)(percent|pct)$' then
    return case when num between 0 and 100 then null else 'percent must be 0..100' end;
  end if;
  if leaf ~ '(^|_)(seconds|minutes|hours|days|count|max|min|limit|attempts|length|size|per_page|threshold|weeks|months)$' or leaf ~ '^(max|min)_' then
    return case when num between 0 and 1000000 and num = trunc(num) then null else 'integer 0..1000000 expected' end;
  end if;
  -- lists
  if leaf ~ '(^|_)(list|items|domains|origins|countries|tags|order)$' then
    if t <> 'array' or jsonb_array_length(v) > 200 then return 'array (<= 200 items) expected'; end if;
    for e in select x.value from jsonb_array_elements(v) x loop
      if jsonb_typeof(e.value) not in ('string', 'number', 'boolean')
         or length(e.value #>> '{}') > 200 or (e.value #>> '{}') ~ re_ctrl then return 'list items must be short scalars'; end if;
    end loop;
    return null;
  end if;
  -- bilingual / plain text
  if t = 'object' and (select bool_and(k in ('ar', 'en')) from jsonb_object_keys(v) k) then
    for e in select x.key, x.value from jsonb_each(v) x loop
      if jsonb_typeof(e.value) <> 'string' or length(e.value #>> '{}') > 2000 or (e.value #>> '{}') ~ re_ctrl
         or (e.value #>> '{}') ~* '(<\s*script|javascript:|vbscript:)' then return 'text {ar,en} must be strings <= 2000'; end if;
    end loop;
    return null;
  end if;
  if t = 'string' then
    return case when length(s) <= 2000 then null else 'text too long (<= 2000)' end;
  end if;
  if t = 'boolean' then return null; end if;
  if t = 'number' then
    return case when abs(num) <= 1000000000 then null else 'number out of range' end;
  end if;
  -- other objects / arrays: allowed under i18n.*, badges.*, exam_display.* only (structured config)
  if t in ('object', 'array') and p_key ~ '^(i18n|badges|exam_display)\.' then
    if v::text ~ re_ctrl or v::text ~* '(<\s*script|javascript:|vbscript:)' then return 'invalid characters'; end if;
    return null;
  end if;
  return 'unsupported value shape for this key';
end $$;
revoke execute on function public._setting_validate(text, jsonb) from public, anon, authenticated, service_role;

-- ============================================================ 2. tables
create table if not exists public.platform_settings (
  key text primary key check (length(key) between 3 and 120),
  value jsonb not null,
  scope text not null default 'public' check (scope in ('public', 'admin')),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint platform_settings_scope_rule check (scope = public._setting_scope(key))
);

create table if not exists public.platform_settings_history (
  id bigint generated always as identity primary key,
  key text not null,
  old_value jsonb,
  new_value jsonb,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  note text check (note is null or length(note) <= 500)
);
create index if not exists platform_settings_history_key_idx on public.platform_settings_history (key, changed_at desc);
create index if not exists platform_settings_history_at_idx on public.platform_settings_history (changed_at desc);

alter table public.platform_settings enable row level security;
alter table public.platform_settings_history enable row level security;
revoke all on public.platform_settings from public, anon, authenticated, service_role;
revoke all on public.platform_settings_history from public, anon, authenticated, service_role;
grant select on public.platform_settings to authenticated;
grant select on public.platform_settings_history to authenticated;
drop policy if exists platform_settings_admin_read on public.platform_settings;
create policy platform_settings_admin_read on public.platform_settings for select to authenticated using ((select public.is_admin()));
drop policy if exists platform_settings_history_admin_read on public.platform_settings_history;
create policy platform_settings_history_admin_read on public.platform_settings_history for select to authenticated using ((select public.is_admin()));

drop trigger if exists platform_settings_history_immutable_row on public.platform_settings_history;
create trigger platform_settings_history_immutable_row before update or delete on public.platform_settings_history
  for each row execute function public._audit_logs_immutable();
drop trigger if exists platform_settings_history_immutable_truncate on public.platform_settings_history;
create trigger platform_settings_history_immutable_truncate before truncate on public.platform_settings_history
  for each statement execute function public._audit_logs_immutable();

-- ============================================================ 3. public read
create or replace function public.public_platform_settings()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb)
    from public.platform_settings s
   where s.scope = 'public' and public._setting_scope(s.key) = 'public';
$$;
revoke execute on function public.public_platform_settings() from public, service_role;
grant execute on function public.public_platform_settings() to anon, authenticated;

-- ============================================================ 4. admin RPCs
create or replace function public.admin_get_settings()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(s.key, jsonb_build_object('value', s.value, 'scope', s.scope,
                           'updated_at', s.updated_at, 'updated_by', s.updated_by)) from public.platform_settings s), '{}'::jsonb),
    'updated_at', greatest((select max(updated_at) from public.platform_settings), (select max(changed_at) from public.platform_settings_history)));
end $$;
revoke execute on function public.admin_get_settings() from public, anon, service_role;
grant execute on function public.admin_get_settings() to authenticated;

-- p_changes: {"key": value, ...}; a JSON null value deletes the key (= back to the client default).
-- p_expected_updated_at: optional optimistic-concurrency token (the "updated_at" returned by
-- admin_get_settings / a previous save). If any of the changed keys was modified after it -> error 40001.
create or replace function public.admin_save_settings(p_changes jsonb, p_note text default null, p_expected_updated_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid(); c record; err text; cur jsonb; keys text[] := '{}';
  olds jsonb := '{}'::jsonb; news jsonb := '{}'::jsonb; n int := 0; v_note text := nullif(btrim(p_note), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then raise exception 'changes must be an object' using errcode = '22023'; end if;
  if (select count(*) from jsonb_object_keys(p_changes)) not between 1 and 200 then raise exception 'between 1 and 200 keys per save' using errcode = '22023'; end if;
  if v_note is not null and length(v_note) > 500 then raise exception 'note too long' using errcode = '22023'; end if;
  for c in select e.key, e.value from jsonb_each(p_changes) e loop
    if jsonb_typeof(c.value) = 'null' then
      -- delete: only the key has to be valid (key checks run before the null check)
      err := public._setting_validate(c.key, c.value);
      if err is distinct from 'null value (use reset)' then
        raise exception 'invalid setting %: %', c.key, coalesce(err, '?') using errcode = '22023';
      end if;
    else
      err := public._setting_validate(c.key, c.value);
      if err is not null then raise exception 'invalid setting %: %', c.key, err using errcode = '22023'; end if;
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtext('platform_settings'));
  if p_expected_updated_at is not null and exists (
      select 1 from public.platform_settings_history h
       where h.key in (select jsonb_object_keys(p_changes)) and h.changed_at > p_expected_updated_at) then
    raise exception 'conflict: settings changed by someone else, reload' using errcode = '40001';
  end if;

  for c in select e.key, e.value from jsonb_each(p_changes) e order by e.key loop
    select s.value into cur from public.platform_settings s where s.key = c.key;
    if jsonb_typeof(c.value) = 'null' then
      if cur is null then continue; end if;
      delete from public.platform_settings where key = c.key;
      insert into public.platform_settings_history (key, old_value, new_value, changed_by, note) values (c.key, cur, null, uid, v_note);
    else
      if cur is not distinct from c.value then continue; end if;
      insert into public.platform_settings (key, value, scope, updated_by, updated_at)
      values (c.key, c.value, public._setting_scope(c.key), uid, now())
      on conflict (key) do update set value = excluded.value, scope = excluded.scope, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
      insert into public.platform_settings_history (key, old_value, new_value, changed_by, note) values (c.key, cur, c.value, uid, v_note);
    end if;
    n := n + 1; keys := keys || c.key;
    olds := olds || jsonb_build_object(c.key, cur);
    news := news || jsonb_build_object(c.key, case when jsonb_typeof(c.value) = 'null' then null else c.value end);
    cur := null;
  end loop;

  if n > 0 then
    perform public._audit('settings_change', 'settings', 'settings', null, left(array_to_string(keys, ', '), 200),
      jsonb_build_object('keys', to_jsonb(keys), 'count', n, 'note', v_note), olds, news);
  end if;
  return jsonb_build_object('ok', true, 'changed', n, 'keys', to_jsonb(keys), 'updated_at', now());
end $$;
revoke execute on function public.admin_save_settings(jsonb, text, timestamptz) from public, anon, service_role;
grant execute on function public.admin_save_settings(jsonb, text, timestamptz) to authenticated;

-- Reset one group to client defaults (= delete its rows). p_prefix is a group name, e.g. 'theme.public' or 'brand'.
create or replace function public.admin_reset_settings(p_prefix text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); r record; n int := 0; olds jsonb := '{}'::jsonb; v_note text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_prefix is null or p_prefix not in ('brand', 'theme', 'theme.public', 'theme.instructor', 'theme.student', 'badges', 'exam_display',
                                          'i18n', 'general', 'registration', 'notifications', 'security', 'privacy', 'maintenance') then
    raise exception 'invalid group' using errcode = '22023';
  end if;
  v_note := left(coalesce(nullif(btrim(p_note), ''), 'reset ' || p_prefix), 500);
  perform pg_advisory_xact_lock(hashtext('platform_settings'));
  for r in delete from public.platform_settings where key like replace(p_prefix, '_', '\_') || '.%' returning key, value loop
    insert into public.platform_settings_history (key, old_value, new_value, changed_by, note) values (r.key, r.value, null, uid, v_note);
    olds := olds || jsonb_build_object(r.key, r.value); n := n + 1;
  end loop;
  if n > 0 then
    perform public._audit('settings_reset', 'settings', 'settings', p_prefix, p_prefix,
      jsonb_build_object('group', p_prefix, 'count', n, 'note', v_note), olds, null);
  end if;
  return jsonb_build_object('ok', true, 'deleted', n);
end $$;
revoke execute on function public.admin_reset_settings(text, text) from public, anon, service_role;
grant execute on function public.admin_reset_settings(text, text) to authenticated;

-- p_key: exact key, or a group prefix ending with '.' (e.g. 'theme.public.'), or NULL for everything.
create or replace function public.admin_settings_history(p_key text default null, p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', h.id, 'key', h.key, 'old_value', h.old_value, 'new_value', h.new_value,
             'changed_by', h.changed_by, 'changed_by_name', p.full_name, 'changed_by_email', p.email,
             'changed_at', h.changed_at, 'note', h.note) order by h.id desc)
      from (select * from public.platform_settings_history h0
             where p_key is null
                or (right(p_key, 1) = '.' and h0.key like replace(p_key, '_', '\_') || '%')
                or h0.key = p_key
             order by h0.id desc limit least(greatest(coalesce(p_limit, 50), 1), 500)) h
      left join public.profiles p on p.id = h.changed_by), '[]'::jsonb);
end $$;
revoke execute on function public.admin_settings_history(text, int) from public, anon, service_role;
grant execute on function public.admin_settings_history(text, int) to authenticated;
