-- Registers external services the platform already uses but the Integrations page did not list.
-- They are informational ("linked", nothing to configure or test here). No secrets, no behaviour change.
-- Rollback: delete from public.integrations where key in ('google_auth','gdrive','video_embed','hibp','translate');
--           (and restore the previous _integration_validate_config / category check from 20261202120200_integrations.sql)

-- 1. new categories
alter table public.integrations drop constraint if exists integrations_category_check;
alter table public.integrations add constraint integrations_category_check
  check (category in ('platform','email','payments','analytics','security','messaging','ai','webhooks','auth','storage','media','content'));

-- 2. config rules for the new keys (notes only)
create or replace function public._integration_validate_config(p_key text, p_config jsonb)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare
  rules constant jsonb := '{
    "supabase":  {"notes":"text500","project_ref":"re:^[a-z0-9]{20}$","region":"re:^[a-z0-9-]{2,30}$"},
    "brevo":     {"notes":"text500","sender_email":"email","sender_name":"text80","reply_to_email":"email","daily_limit":"int:0:100000"},
    "mypay":     {"notes":"text500","merchant_id":"re:^[A-Za-z0-9_-]{1,64}$","terminal_id":"re:^[A-Za-z0-9_-]{1,64}$","mode":"enum:sandbox|live","currency":"enum:LYD|USD|EUR","endpoint_url":"https","callback_url":"https","return_url":"https","cancel_url":"https"},
    "ga":        {"notes":"text500","measurement_id":"re:^G-[A-Z0-9]{4,20}$","anonymize_ip":"bool"},
    "turnstile": {"notes":"text500","site_key":"re:^[0-9A-Za-z_-]{10,100}$","widget_mode":"enum:managed|non-interactive|invisible"},
    "recaptcha": {"notes":"text500","site_key":"re:^[0-9A-Za-z_-]{20,100}$","version":"enum:v2|v3","min_score":"num:0:1"},
    "whatsapp":  {"notes":"text500","phone_number":"phone","phone_number_id":"re:^[0-9]{5,30}$","business_account_id":"re:^[0-9]{5,30}$","mode":"enum:sandbox|live"},
    "sms":       {"notes":"text500","provider":"enum:twilio|vonage|infobip|local|other","sender_id":"re:^[A-Za-z0-9 ]{1,11}$","mode":"enum:sandbox|live"},
    "ai":        {"notes":"text500","provider":"enum:anthropic|openai|google|azure|other","model":"re:^[A-Za-z0-9._:-]{1,80}$","endpoint_url":"https","max_tokens":"int:1:200000"},
    "webhook":   {"notes":"text500","url":"https","events":"events","mode":"enum:sandbox|live"},
    "google_auth": {"notes":"text500"},
    "gdrive":      {"notes":"text500"},
    "video_embed": {"notes":"text500"},
    "hibp":        {"notes":"text500"},
    "translate":   {"notes":"text500"}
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

-- 3. rows
insert into public.integrations (key, name, category, enabled, config, last_status) values
  ('google_auth', 'Google sign-in (OAuth)', 'auth', true, '{"notes":"Provider configured in Supabase Auth (Google Cloud project ahmed-aldeib-lms); secrets live there, not here."}', 'unknown'),
  ('gdrive', 'Google Drive (PDF delivery)', 'storage', true, '{"notes":"Used by the pdf-deliver Edge Function (service account secret GDRIVE_SERVICE_ACCOUNT_JSON)."}', 'unknown'),
  ('video_embed', 'YouTube / Vimeo embeds', 'media', true, '{"notes":"Lesson videos are embedded from youtube-nocookie.com and player.vimeo.com."}', 'unknown'),
  ('hibp', 'Have I Been Pwned (password check)', 'security', true, '{"notes":"Only the first 5 characters of the SHA-1 hash are sent (k-anonymity)."}', 'unknown'),
  ('translate', 'Google Translate (question translation)', 'content', true, '{"notes":"Public endpoint used by the exam Translate button."}', 'unknown')
on conflict (key) do nothing;
