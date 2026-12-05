-- Content protection: optional "apply to admin accounts" switch (default OFF) so the owner can test copy/screenshot warnings and see the events in the security report.
-- Rollback: re-apply 16_content_protection.sql function bodies; alter table public.content_protection_config drop column if exists apply_to_admins;
alter table public.content_protection_config add column if not exists apply_to_admins boolean not null default false;
create or replace function public.content_protection_config()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.content_protection_config;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into r from public.content_protection_config where id = 1;
  return jsonb_build_object('enabled', r.enabled, 'copy_protection', r.copy_protection, 'watermark', r.watermark,
    'capture_detection', r.capture_detection, 'blur_on_leave', r.blur_on_leave, 'logging', r.logging, 'apply_to_admins', r.apply_to_admins, 'log_events', r.log_events,
    'warn_seconds', r.warn_seconds, 'title_ar', r.title_ar, 'title_en', r.title_en, 'message_ar', r.message_ar, 'message_en', r.message_en,
    'updated_at', r.updated_at);
end $$;

create or replace function public.admin_content_protection_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare old public.content_protection_config; k text; ev jsonb; evk text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid payload' using errcode = '22023'; end if;
  select * into old from public.content_protection_config where id = 1 for update;
  foreach k in array array['enabled', 'copy_protection', 'watermark', 'capture_detection', 'blur_on_leave', 'logging', 'apply_to_admins'] loop
    if p ? k and jsonb_typeof(p -> k) <> 'boolean' then raise exception 'invalid value for %', k using errcode = '22023'; end if;
  end loop;
  if p ? 'warn_seconds' and (jsonb_typeof(p -> 'warn_seconds') <> 'number' or (p ->> 'warn_seconds')::numeric <> trunc((p ->> 'warn_seconds')::numeric)
     or (p ->> 'warn_seconds')::numeric not between 2 and 60) then raise exception 'warn_seconds must be an integer 2..60' using errcode = '22023'; end if;
  foreach k in array array['title_ar', 'title_en', 'message_ar', 'message_en'] loop
    if p ? k and (jsonb_typeof(p -> k) <> 'string' or btrim(p ->> k) = '' or char_length(p ->> k) > case when k like 'title%' then 120 else 500 end
       or (p ->> k) ~ '[\x00-\x08\x0B\x0C\x0E-\x1F]') then raise exception 'invalid text for %', k using errcode = '22023'; end if;
  end loop;
  ev := old.log_events;
  if p ? 'log_events' then
    if jsonb_typeof(p -> 'log_events') <> 'object' then raise exception 'invalid log_events' using errcode = '22023'; end if;
    for evk in select jsonb_object_keys(p -> 'log_events') loop
      if evk not in ('copy', 'select', 'contextmenu', 'capture', 'print') or jsonb_typeof(p -> 'log_events' -> evk) <> 'boolean' then
        raise exception 'invalid log_events key %', evk using errcode = '22023'; end if;
      ev := ev || jsonb_build_object(evk, p -> 'log_events' -> evk);
    end loop;
  end if;
  update public.content_protection_config set
    enabled = coalesce((p ->> 'enabled')::boolean, enabled), copy_protection = coalesce((p ->> 'copy_protection')::boolean, copy_protection),
    watermark = coalesce((p ->> 'watermark')::boolean, watermark), capture_detection = coalesce((p ->> 'capture_detection')::boolean, capture_detection),
    blur_on_leave = coalesce((p ->> 'blur_on_leave')::boolean, blur_on_leave), logging = coalesce((p ->> 'logging')::boolean, logging), apply_to_admins = coalesce((p ->> 'apply_to_admins')::boolean, apply_to_admins),
    log_events = ev, warn_seconds = coalesce((p ->> 'warn_seconds')::int, warn_seconds),
    title_ar = coalesce(btrim(p ->> 'title_ar'), title_ar), title_en = coalesce(btrim(p ->> 'title_en'), title_en),
    message_ar = coalesce(btrim(p ->> 'message_ar'), message_ar), message_en = coalesce(btrim(p ->> 'message_en'), message_en),
    updated_at = now(), updated_by = auth.uid()
   where id = 1;
  perform public._audit('settings_change', 'settings', 'content_protection', '1', 'content_protection', jsonb_build_object('keys', (select jsonb_agg(key) from jsonb_object_keys(p) key)));
  return public.content_protection_config();
end $$;

create or replace function public.log_security_event(p_type text, p_course text default null, p_lesson int default null, p_meta jsonb default null, p_route text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); cfg public.content_protection_config; ek text; m jsonb := '{}'::jsonb; e record; n int; c text; l int;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_type is null or p_type not in ('copy_attempt', 'select_attempt', 'contextmenu_attempt', 'screen_capture', 'print_attempt') then
    raise exception 'invalid event type' using errcode = '22023'; end if;
  select * into cfg from public.content_protection_config where id = 1;
  if not (cfg.enabled and cfg.logging) then return jsonb_build_object('logged', false, 'reason', 'disabled'); end if;
  ek := case p_type when 'copy_attempt' then 'copy' when 'select_attempt' then 'select' when 'contextmenu_attempt' then 'contextmenu'
                    when 'screen_capture' then 'capture' else 'print' end;
  if coalesce((cfg.log_events ->> ek)::boolean, true) is not true then return jsonb_build_object('logged', false, 'reason', 'disabled'); end if;
  if public.is_admin() and not cfg.apply_to_admins then return jsonb_build_object('logged', false, 'reason', 'admin_exempt'); end if;
  c := case when p_course ~ '^[A-Za-z0-9_-]{1,60}$' then p_course end;
  l := case when p_lesson between 0 and 9999 then p_lesson end;
  if p_meta is not null and jsonb_typeof(p_meta) = 'object' then
    for e in select key, value from jsonb_each(p_meta) where key in ('surface', 'via', 'key', 'kind', 'touch') loop
      if jsonb_typeof(e.value) in ('string', 'boolean', 'number') then m := m || jsonb_build_object(e.key, left(e.value #>> '{}', 40)); end if;
    end loop;
  end if;
  perform pg_advisory_xact_lock(hashtext('log_security_event:' || uid::text));
  select count(*) into n from public.security_events where user_id = uid and created_at > clock_timestamp() - interval '1 minute';
  if n >= 20 then return jsonb_build_object('logged', false, 'reason', 'rate_limited'); end if;
  if exists (select 1 from public.security_events where user_id = uid and event_type = p_type and course_id is not distinct from c and lesson_idx is not distinct from l
              and created_at > clock_timestamp() - interval '10 seconds') then
    return jsonb_build_object('logged', false, 'reason', 'duplicate'); end if;
  insert into public.security_events (user_id, event_type, course_id, lesson_idx, route, meta)
  values (uid, p_type, c, l, left(regexp_replace(coalesce(p_route, ''), '[?].*$', ''), 120), m);
  select count(*) into n from public.security_events where user_id = uid and event_type <> 'repeated_violation' and created_at > clock_timestamp() - interval '10 minutes';
  if n >= 5 and not exists (select 1 from public.security_events where user_id = uid and event_type = 'repeated_violation' and created_at > clock_timestamp() - interval '10 minutes') then
    insert into public.security_events (user_id, event_type, course_id, lesson_idx, meta) values (uid, 'repeated_violation', c, l, jsonb_build_object('count', n));
  end if;
  return jsonb_build_object('logged', true);
end $$;
