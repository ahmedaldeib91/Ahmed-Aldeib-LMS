-- System Administration, phase 1 (database): integrations registry, health probes, stats.
--
-- integrations         one row per integration (supabase, brevo, mypay, ga, turnstile, recaptcha, whatsapp, sms,
--                      ai, webhook). config holds NON-secret settings only (validated per integration against an
--                      allow-list; any secret-looking key or value is refused). Secrets live in Supabase Vault as
--                      `integration:<key>:<name>` and are written only by the `integration-secrets` Edge Function
--                      (service role). This table only records secret_set / secret_hint (last 4 chars, and only
--                      for secrets >= 12 chars) and a per-name metadata map `secrets`.
-- integration_events   test / error / enable / disable / config / secret_set / secret_clear / health ... rows.
-- RLS: admin read only; no direct writes for anyone. Writes go through:
--   admin_list_integrations(), admin_save_integration_config()                  admin (authenticated + is_admin)
--   _integration_record_event(), _integration_set_secret_state(),
--   _integration_secret_put(), _integration_secret_clear(), _integration_secret_get(),
--   _health_db_probe()                                                           service_role only (Edge Functions)
--   admin_health_stats()                                                         admin
--
-- send-email still reads BREVO_API_KEY from the Edge Function env (unchanged in this phase). A later phase can make it
-- call rpc('_integration_secret_get', {p_key:'brevo', p_name:'api_key'}) with its service-role client and fall back to
-- the env value when it returns null (platform-health already does exactly that).
--
-- Rollback:
--   drop function if exists public.admin_health_stats();
--   drop function if exists public._health_db_probe();
--   drop function if exists public._integration_secret_get(text, text);
--   drop function if exists public._integration_secret_clear(text, text, uuid, text, text);
--   drop function if exists public._integration_secret_put(text, text, text, uuid, text, text);
--   drop function if exists public._integration_set_secret_state(text, text, text, boolean, uuid, text, text);
--   drop function if exists public._integration_record_event(text, text, boolean, int, text, text, text, jsonb);
--   drop function if exists public.admin_save_integration_config(text, jsonb, boolean);
--   drop function if exists public.admin_list_integrations();
--   drop function if exists public._integration_validate_config(text, jsonb);
--   drop function if exists public._integration_secret_names(text);
--   delete from vault.secrets where name like 'integration:%';   -- only if you also want the stored secrets gone
--   drop table if exists public.integration_events; drop table if exists public.integrations;

-- ============================================================ 1. tables
create table if not exists public.integrations (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null check (length(name) between 1 and 80),
  category text not null check (category in ('platform', 'email', 'payments', 'analytics', 'security', 'messaging', 'ai', 'webhooks')),
  enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object' and length(config::text) <= 8000),
  secret_set boolean not null default false,
  secret_hint text check (secret_hint is null or length(secret_hint) <= 8),
  secrets jsonb not null default '{}'::jsonb check (jsonb_typeof(secrets) = 'object'),
  last_check_at timestamptz,
  last_ok_at timestamptz,
  last_status text check (last_status is null or last_status in ('healthy', 'warning', 'critical', 'unconfigured', 'disabled', 'unknown')),
  last_error text check (last_error is null or length(last_error) <= 1000),
  last_details jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table if not exists public.integration_events (
  id bigint generated always as identity primary key,
  integration_key text not null references public.integrations (key) on update cascade on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('test', 'health', 'error', 'enable', 'disable', 'config', 'secret_set', 'secret_clear', 'payment_error', 'send_test')),
  ok boolean,
  latency_ms int check (latency_ms is null or latency_ms between 0 and 600000),
  message text check (message is null or length(message) <= 1000),
  details jsonb,
  actor_id uuid
);
create index if not exists integration_events_key_idx on public.integration_events (integration_key, at desc);

alter table public.integrations enable row level security;
alter table public.integration_events enable row level security;
revoke all on public.integrations from public, anon, authenticated, service_role;
revoke all on public.integration_events from public, anon, authenticated, service_role;
grant select on public.integrations to authenticated;
grant select on public.integration_events to authenticated;
drop policy if exists integrations_admin_read on public.integrations;
create policy integrations_admin_read on public.integrations for select to authenticated using ((select public.is_admin()));
drop policy if exists integration_events_admin_read on public.integration_events;
create policy integration_events_admin_read on public.integration_events for select to authenticated using ((select public.is_admin()));

-- ============================================================ 2. seed (no secrets, nothing that changes behaviour)
insert into public.integrations (key, name, category, enabled, config, last_status) values
  ('supabase',  'Supabase',                 'platform',  true,  '{"project_ref": "nniixkrejckzifrxyupm"}', null),
  ('brevo',     'Brevo (transactional email)', 'email',  true,  '{"sender_email": "no-reply@ahmedaldeib.ly", "sender_name": "Ahmed Aldeib", "notes": "API key currently read from the BREVO_API_KEY Edge Function secret by send-email; sender values seeded from project notes, confirm with the platform-health email check"}', null),
  ('mypay',     'MyPay (payments)',         'payments',  false, '{}', 'unconfigured'),
  ('ga',        'Google Analytics',         'analytics', false, '{}', 'unconfigured'),
  ('turnstile', 'Cloudflare Turnstile',     'security',  false, '{"notes": "Auth CAPTCHA secret is configured in Supabase Auth settings, not here"}', 'unconfigured'),
  ('recaptcha', 'Google reCAPTCHA',         'security',  false, '{}', 'unconfigured'),
  ('whatsapp',  'WhatsApp Business',        'messaging', false, '{}', 'unconfigured'),
  ('sms',       'SMS gateway',              'messaging', false, '{}', 'unconfigured'),
  ('ai',        'AI provider',              'ai',        false, '{}', 'unconfigured'),
  ('webhook',   'Outgoing webhooks',        'webhooks',  false, '{}', 'unconfigured')
on conflict (key) do nothing;

-- ============================================================ 3. validation helpers
create or replace function public._integration_secret_names(p_key text)
returns text[] language sql immutable set search_path = public, pg_temp as $$
  select case p_key
    when 'brevo'     then array['api_key']
    when 'mypay'     then array['api_key', 'secret_key', 'webhook_secret']
    when 'ga'        then array['api_secret']
    when 'turnstile' then array['secret_key']
    when 'recaptcha' then array['secret_key']
    when 'whatsapp'  then array['access_token', 'app_secret']
    when 'sms'       then array['api_key', 'api_secret']
    when 'ai'        then array['api_key']
    when 'webhook'   then array['signing_secret']
    else array[]::text[] end;
$$;
revoke execute on function public._integration_secret_names(text) from public, anon, authenticated, service_role;

-- NULL when OK, else an error message. Only keys present in p_config are checked (null value = remove key).
create or replace function public._integration_validate_config(p_key text, p_config jsonb)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare
  rules constant jsonb := '{
    "supabase":  {"notes":"text500","project_ref":"re:^[a-z0-9]{20}$","region":"re:^[a-z0-9-]{2,30}$"},
    "brevo":     {"notes":"text500","sender_email":"email","sender_name":"text80","reply_to_email":"email","daily_limit":"int:0:100000"},
    "mypay":     {"notes":"text500","merchant_id":"re:^[A-Za-z0-9_-]{1,64}$","terminal_id":"re:^[A-Za-z0-9_-]{1,64}$","mode":"enum:sandbox|live","currency":"enum:LYD|USD|EUR","callback_url":"https","return_url":"https","cancel_url":"https"},
    "ga":        {"notes":"text500","measurement_id":"re:^G-[A-Z0-9]{4,20}$","anonymize_ip":"bool"},
    "turnstile": {"notes":"text500","site_key":"re:^[0-9A-Za-z_-]{10,100}$","widget_mode":"enum:managed|non-interactive|invisible"},
    "recaptcha": {"notes":"text500","site_key":"re:^[0-9A-Za-z_-]{20,100}$","version":"enum:v2|v3","min_score":"num:0:1"},
    "whatsapp":  {"notes":"text500","phone_number":"phone","phone_number_id":"re:^[0-9]{5,30}$","business_account_id":"re:^[0-9]{5,30}$","mode":"enum:sandbox|live"},
    "sms":       {"notes":"text500","provider":"enum:twilio|vonage|infobip|local|other","sender_id":"re:^[A-Za-z0-9 ]{1,11}$","mode":"enum:sandbox|live"},
    "ai":        {"notes":"text500","provider":"enum:anthropic|openai|google|azure|other","model":"re:^[A-Za-z0-9._:-]{1,80}$","endpoint_url":"https","max_tokens":"int:1:200000"},
    "webhook":   {"notes":"text500","url":"https","events":"events","mode":"enum:sandbox|live"}
  }'::jsonb;
  c record; rule text; s text; t text; num numeric; parts text[];
begin
  if p_config is null or jsonb_typeof(p_config) <> 'object' then return 'config must be an object'; end if;
  if not rules ? p_key then return 'unknown integration'; end if;
  for c in select e.key, e.value from jsonb_each(p_config) e loop
    if c.key ~* '(secret|token|password|passwd|api_?key|private|credential|signing|bearer|auth)' then
      return 'secret-like key "' || left(c.key, 40) || '" refused: store secrets with the integration-secrets function';
    end if;
    rule := rules -> p_key ->> c.key;
    if rule is null then return 'key "' || left(c.key, 40) || '" is not allowed for ' || p_key; end if;
    t := jsonb_typeof(c.value);
    if t = 'null' then continue; end if;
    s := case when t = 'string' then c.value #>> '{}' end;
    if s is not null and (s ~ '[\x01-\x1f\x7f]' or s ~* '(<\s*script|javascript:)') then return c.key || ': invalid characters'; end if;
    if s is not null and s ~ '^(xkeysib-|xsmtpsib-|sk-|sk_live_|sk_test_|rk_live_|ghp_|AKIA|eyJ[A-Za-z0-9_-]{10,}\.)' then
      return c.key || ': value looks like a secret; refused';
    end if;
    if t = 'number' then num := (c.value #>> '{}')::numeric; else num := null; end if;
    parts := string_to_array(rule, ':');
    if rule = 'text500' then
      if s is null or length(s) > 500 then return c.key || ': text <= 500 expected'; end if;
    elsif rule = 'text80' then
      if s is null or length(s) > 80 then return c.key || ': text <= 80 expected'; end if;
    elsif rule = 'email' then
      if s is null or length(s) > 254 or s !~ '^[^\s@<>()"'',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$' then return c.key || ': invalid email'; end if;
    elsif rule = 'phone' then
      if s is null or s !~ '^[0-9+() -]{5,25}$' then return c.key || ': invalid phone'; end if;
    elsif rule = 'https' then
      if s is null or length(s) > 500 or s !~ '^https://[A-Za-z0-9.-]+(:[0-9]{2,5})?(/[^\s"''<>\\`]*)?$' then return c.key || ': https URL expected'; end if;
    elsif rule = 'bool' then
      if t <> 'boolean' then return c.key || ': boolean expected'; end if;
    elsif parts[1] = 'enum' then
      if s is null or not (s = any (string_to_array(substr(rule, 6), '|'))) then return c.key || ': must be one of ' || substr(rule, 6); end if;
    elsif parts[1] = 're' then
      if s is null or s !~ substr(rule, 4) then return c.key || ': invalid format'; end if;
    elsif parts[1] = 'int' then
      if num is null or num <> trunc(num) or num < parts[2]::numeric or num > parts[3]::numeric then return c.key || ': integer ' || parts[2] || '..' || parts[3] || ' expected'; end if;
    elsif parts[1] = 'num' then
      if num is null or num < parts[2]::numeric or num > parts[3]::numeric then return c.key || ': number ' || parts[2] || '..' || parts[3] || ' expected'; end if;
    elsif rule = 'events' then
      if t <> 'array' or jsonb_array_length(c.value) > 30
         or exists (select 1 from jsonb_array_elements(c.value) x where jsonb_typeof(x.value) <> 'string' or (x.value #>> '{}') !~ '^[a-z][a-z0-9_.]{0,39}$') then
        return c.key || ': array of event names expected';
      end if;
    else
      return c.key || ': no rule';
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public._integration_validate_config(text, jsonb) from public, anon, authenticated, service_role;

-- ============================================================ 4. admin RPCs
create or replace function public.admin_list_integrations()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(i) || jsonb_build_object(
             'secret_names', to_jsonb(public._integration_secret_names(i.key)),
             'recent_events', coalesce((select jsonb_agg(to_jsonb(e) - 'integration_key' order by e.at desc)
                                          from (select * from public.integration_events e0 where e0.integration_key = i.key
                                                 order by e0.at desc limit 10) e), '[]'::jsonb))
           order by case i.category when 'platform' then 0 when 'email' then 1 when 'payments' then 2 else 3 end, i.key)
      from public.integrations i), '[]'::jsonb);
end $$;
revoke execute on function public.admin_list_integrations() from public, anon, service_role;
grant execute on function public.admin_list_integrations() to authenticated;

-- p_config is MERGED into the stored config; a key with JSON null is removed. p_enabled null = unchanged.
create or replace function public.admin_save_integration_config(p_key text, p_config jsonb default null, p_enabled boolean default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); i public.integrations; err text; newcfg jsonb; v_action text; v_status text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into i from public.integrations where key = p_key for update;
  if i.key is null then raise exception 'unknown integration' using errcode = '22023'; end if;
  if p_config is not null then
    err := public._integration_validate_config(p_key, p_config);
    if err is not null then raise exception 'invalid config: %', err using errcode = '22023'; end if;
    newcfg := jsonb_strip_nulls(i.config || p_config);
  else
    newcfg := i.config;
  end if;
  if newcfg is not distinct from i.config and (p_enabled is null or p_enabled = i.enabled) then
    return to_jsonb(i);
  end if;
  v_status := case when p_enabled is false then 'disabled'
                   when p_enabled is true and i.last_status = 'disabled' then null
                   else i.last_status end;
  update public.integrations
     set config = newcfg, enabled = coalesce(p_enabled, enabled), last_status = v_status, updated_by = uid, updated_at = now()
   where key = p_key;
  if newcfg is distinct from i.config then
    insert into public.integration_events (integration_key, kind, ok, message, actor_id) values (p_key, 'config', true, 'configuration updated', uid);
  end if;
  if p_enabled is not null and p_enabled <> i.enabled then
    insert into public.integration_events (integration_key, kind, ok, message, actor_id)
    values (p_key, case when p_enabled then 'enable' else 'disable' end, true, case when p_enabled then 'enabled' else 'disabled' end, uid);
  end if;
  v_action := case when p_enabled is not null and p_enabled <> i.enabled then case when p_enabled then 'integration_enable' else 'integration_disable' end
                   else 'integration_config' end;
  perform public._audit(v_action, 'integrations', 'integration', p_key, i.name,
    jsonb_build_object('config_changed', newcfg is distinct from i.config, 'enabled', coalesce(p_enabled, i.enabled)),
    jsonb_build_object('enabled', i.enabled, 'config', i.config),
    jsonb_build_object('enabled', coalesce(p_enabled, i.enabled), 'config', newcfg));
  return (select to_jsonb(x) from public.integrations x where x.key = p_key);
end $$;
revoke execute on function public.admin_save_integration_config(text, jsonb, boolean) from public, anon, service_role;
grant execute on function public.admin_save_integration_config(text, jsonb, boolean) to authenticated;

-- ============================================================ 5. service-role RPCs (Edge Functions)
create or replace function public._integration_record_event(p_key text, p_kind text, p_ok boolean, p_latency_ms int default null,
  p_message text default null, p_status text default null, p_error text default null, p_details jsonb default null)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id bigint; d jsonb;
begin
  if not exists (select 1 from public.integrations where key = p_key) then raise exception 'unknown integration' using errcode = '22023'; end if;
  if p_details is not null and jsonb_typeof(p_details) = 'object' then
    select jsonb_object_agg(e.key, e.value) into d from jsonb_each(p_details) e where e.key !~* '(secret|token|password|api_?key|authorization)';
    d := public._audit_trim(d);
  end if;
  insert into public.integration_events (integration_key, kind, ok, latency_ms, message, details)
  values (p_key, p_kind, p_ok, case when p_latency_ms between 0 and 600000 then p_latency_ms end, left(p_message, 1000), d)
  returning id into v_id;
  if p_status is not null then
    update public.integrations
       set last_check_at = now(),
           last_ok_at = case when p_ok then now() else last_ok_at end,
           last_status = p_status,
           last_error = case when p_ok then null else left(p_error, 1000) end,
           last_details = coalesce(d, last_details)
     where key = p_key;
  end if;
  return v_id;
end $$;
revoke execute on function public._integration_record_event(text, text, boolean, int, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public._integration_record_event(text, text, boolean, int, text, text, text, jsonb) to service_role;

-- Records that a secret was set/cleared (never the value). p_actor must be an admin (checked again here).
create or replace function public._integration_set_secret_state(p_key text, p_name text, p_hint text, p_set boolean,
  p_actor uuid, p_ip text default null, p_ua text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare i public.integrations; newsec jsonb;
begin
  if p_actor is null or not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'actor is not an admin' using errcode = '42501';
  end if;
  select * into i from public.integrations where key = p_key for update;
  if i.key is null or not (p_name = any (public._integration_secret_names(p_key))) then
    raise exception 'secret name not allowed' using errcode = '22023';
  end if;
  if p_hint is not null and p_hint !~ '^…?[\x21-\x7e]{1,4}$' then p_hint := null; end if;
  if p_set then
    newsec := i.secrets || jsonb_build_object(p_name, jsonb_build_object('set', true, 'hint', p_hint, 'updated_at', now(), 'updated_by', p_actor));
  else
    newsec := i.secrets - p_name;
  end if;
  update public.integrations
     set secrets = newsec,
         secret_set = exists (select 1 from jsonb_each(newsec)),
         secret_hint = case when p_set then p_hint
                            else (select x.value ->> 'hint' from jsonb_each(newsec) x order by x.value ->> 'updated_at' desc limit 1) end,
         last_status = case when not p_set and last_status in ('healthy', 'warning') then null else last_status end,
         updated_by = p_actor, updated_at = now()
   where key = p_key;
  insert into public.integration_events (integration_key, kind, ok, message, actor_id)
  values (p_key, case when p_set then 'secret_set' else 'secret_clear' end, true, p_name || case when p_set then ' set' else ' cleared' end, p_actor);
  perform public._audit(case when p_set then 'integration_secret_set' else 'integration_secret_clear' end,
    'integrations', 'integration', p_key, i.name, jsonb_build_object('name', p_name, 'hint', p_hint),
    null, null, p_actor, p_ip, p_ua);
end $$;
revoke execute on function public._integration_set_secret_state(text, text, text, boolean, uuid, text, text) from public, anon, authenticated;
grant execute on function public._integration_set_secret_state(text, text, text, boolean, uuid, text, text) to service_role;

-- Upsert the secret in Vault as `integration:<key>:<name>`, then record state + audit (no value anywhere else).
create or replace function public._integration_secret_put(p_key text, p_name text, p_value text,
  p_actor uuid, p_ip text default null, p_ua text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_name text := 'integration:' || p_key || ':' || p_name; sid uuid; v_hint text;
begin
  if not (p_name = any (public._integration_secret_names(p_key))) then raise exception 'secret name not allowed' using errcode = '22023'; end if;
  if p_value is null or length(p_value) < 8 or length(p_value) > 4096 or p_value ~ '[\x01-\x20\x7f]' then
    raise exception 'secret must be 8..4096 printable characters without spaces' using errcode = '22023';
  end if;
  if p_actor is null or not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'actor is not an admin' using errcode = '42501';
  end if;
  select s.id into sid from vault.secrets s where s.name = v_name;
  if sid is null then
    perform vault.create_secret(p_value, v_name, 'LMS integration secret ' || p_key || '/' || p_name);
  else
    perform vault.update_secret(sid, p_value);
  end if;
  v_hint := case when length(p_value) >= 12 then '…' || right(p_value, 4) end;
  perform public._integration_set_secret_state(p_key, p_name, v_hint, true, p_actor, p_ip, p_ua);
  return jsonb_build_object('ok', true, 'key', p_key, 'name', p_name, 'secret_set', true, 'hint', v_hint);
end $$;
revoke execute on function public._integration_secret_put(text, text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public._integration_secret_put(text, text, text, uuid, text, text) to service_role;

create or replace function public._integration_secret_clear(p_key text, p_name text, p_actor uuid, p_ip text default null, p_ua text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not (p_name = any (public._integration_secret_names(p_key))) then raise exception 'secret name not allowed' using errcode = '22023'; end if;
  if p_actor is null or not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'actor is not an admin' using errcode = '42501';
  end if;
  delete from vault.secrets where name = 'integration:' || p_key || ':' || p_name;
  get diagnostics n = row_count;
  perform public._integration_set_secret_state(p_key, p_name, null, false, p_actor, p_ip, p_ua);
  return jsonb_build_object('ok', true, 'key', p_key, 'name', p_name, 'secret_set', false, 'deleted', n);
end $$;
revoke execute on function public._integration_secret_clear(text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public._integration_secret_clear(text, text, uuid, text, text) to service_role;

-- Read a stored secret (service role only). For Edge Functions (platform-health; later send-email).
create or replace function public._integration_secret_get(p_key text, p_name text)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select d.decrypted_secret from vault.decrypted_secrets d
   where d.name = 'integration:' || p_key || ':' || p_name and p_name = any (public._integration_secret_names(p_key))
   limit 1;
$$;
revoke execute on function public._integration_secret_get(text, text) from public, anon, authenticated;
grant execute on function public._integration_secret_get(text, text) to service_role;

-- Database probe for platform-health (service_role has no table grants).
create or replace function public._health_db_probe()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t0 timestamptz := clock_timestamp(); found_row boolean; ms numeric;
begin
  select exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-000000000000'::uuid) into found_row;  -- PK index read
  ms := extract(epoch from clock_timestamp() - t0) * 1000;
  return jsonb_build_object('ok', true, 'probe_ms', round(ms, 2), 'server_time', now(),
    'db_size_bytes', pg_database_size(current_database()), 'server_version', current_setting('server_version'),
    'connections', (select count(*) from pg_stat_activity), 'max_connections', current_setting('max_connections')::int);
end $$;
revoke execute on function public._health_db_probe() from public, anon, authenticated;
grant execute on function public._health_db_probe() to service_role;

-- ============================================================ 6. admin stats
create or replace function public.admin_health_stats()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'at', now(),
    'db_size_bytes', pg_database_size(current_database()),
    'rows', jsonb_build_object(
      'learners', (select count(*) from public.profiles where role = 'learner'),
      'admins', (select count(*) from public.profiles where role = 'admin'),
      'suspended', (select count(*) from public.profiles where status = 'suspended'),
      'courses', (select count(*) from public.courses),
      'units', (select count(*) from public.course_units),
      'lessons', (select count(*) from public.lesson_content),
      'lesson_files', (select count(*) from public.lesson_files),
      'questions', (select count(*) from public.qb_questions),
      'exams', (select count(*) from public.exams),
      'exam_attempts', (select count(*) from public.exam_attempts),
      'certificates_valid', (select count(*) from public.certificates where status = 'valid'),
      'subscriptions_active', (select count(*) from public.subscriptions where status = 'active' and (expires_at is null or expires_at > now())),
      'audit_logs', (select count(*) from public.audit_logs)),
    'audit_24h', (select count(*) from public.audit_logs where created_at > now() - interval '24 hours'),
    'logins_24h', (select count(*) from public.audit_logs where section = 'auth' and action = 'login' and created_at > now() - interval '24 hours'),
    'failed_logins_24h', null,
    'failed_logins_note', 'not available: Supabase Auth does not store failed sign-ins in the database (Dashboard > Logs > Auth)',
    'sessions_live', (select count(*) from auth.sessions),
    'email', jsonb_build_object(
      'queued', (select count(*) from public.email_log where status = 'queued'),
      'sending', (select count(*) from public.email_log where status = 'sending'),
      'failed', (select count(*) from public.email_log where status = 'failed'),
      'failed_24h', (select count(*) from public.email_log where status = 'failed' and updated_at > now() - interval '24 hours'),
      'sent_24h', (select count(*) from public.email_log where status = 'sent' and sent_at > now() - interval '24 hours'),
      'oldest_queued_at', (select min(created_at) from public.email_log where status = 'queued')),
    'lesson_files_orphans', (select count(*) from public.lesson_files_orphans),
    'integrations', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'enabled', enabled, 'last_status', last_status,
                                                                  'last_check_at', last_check_at) order by key) from public.integrations), '[]'::jsonb));
end $$;
revoke execute on function public.admin_health_stats() from public, anon, service_role;
grant execute on function public.admin_health_stats() to authenticated;
