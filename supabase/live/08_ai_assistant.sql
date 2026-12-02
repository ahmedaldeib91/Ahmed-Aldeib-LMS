-- LIVE SNAPSHOT addendum 2026-12-02: AI Assistant Management, phase 1 (database).
-- Exact DDL applied to production via apply_migration as 'ai_assistant_mgmt' (the applied text omitted only this file's
-- leading comment block). Source: supabase/migrations/20261202140000_ai_assistant_mgmt.sql. Rollback SQL is in the header below.

-- AI Assistant Management, phase 1 (database): assistants per course, provider configuration, model prices,
-- usage logs and a minimal AI system log. NO knowledge base, embeddings, conversations or chat (later phases);
-- pgvector is NOT installed here.
--
-- Tables (RLS on; SELECT only for admins through the `*_admin_read` policies; NO insert/update/delete privilege
-- for anon/authenticated/service_role: every write goes through the SECURITY DEFINER functions below):
--   ai_provider_configs   one row per provider key (google | openai | anthropic). Non-secret settings only:
--                         enabled, default_model, models[] with capability flags, generation settings, limits,
--                         last connection test result. The API key lives in Vault (`integration:ai:api_key`,
--                         managed by the integration-secrets Edge Function) or the GEMINI_API_KEY Edge secret.
--   ai_model_prices       admin-entered price per 1M input/output tokens, effective from a timestamp. Rows are
--                         immutable (a price change = a new row). No backdating: past usage keeps the cost it was
--                         logged with.
--   ai_assistants         one assistant per course row; partial unique index: at most ONE status='active' per course.
--   ai_assistant_settings answer-property / capability toggles (jsonb, validated by _ai_settings_validate).
--   ai_usage_logs         one row per provider call (test|chat|embed|admin). No prompt/answer text, no keys.
--                         cost is computed at insert from the price effective at created_at; NULL = unpriced.
--   ai_system_logs        minimal operational log (level/source/event/message/details), sanitized, never keys.
--
-- Functions: admin RPCs (EXECUTE: authenticated, public.is_admin() checked inside, writes audited with
-- public._audit(section 'system')), service-role RPCs for the ai-test-connection Edge Function, internal helpers
-- (EXECUTE revoked from everyone).
--
-- Rollback (run as postgres):
--   drop function if exists public.ai_overview_stats(timestamptz, timestamptz, text);
--   drop function if exists public.ai_assistants_list();
--   drop function if exists public.ai_assistant_get(uuid);
--   drop function if exists public.ai_assistant_save(jsonb);
--   drop function if exists public.ai_assistant_set_status(uuid, text, text);
--   drop function if exists public.ai_assistant_delete(uuid);
--   drop function if exists public.ai_providers_list();
--   drop function if exists public.ai_provider_save(text, jsonb);
--   drop function if exists public.ai_model_price_save(jsonb);
--   drop function if exists public.ai_model_prices_list(text);
--   drop function if exists public.ai_model_price_delete(uuid);
--   drop function if exists public.ai_system_logs_list(text, text, uuid, timestamptz, timestamptz, text, int, bigint);
--   drop function if exists public._ai_log_usage(jsonb);
--   drop function if exists public._ai_provider_record_test(text, text, boolean, int, text, text, int, int);
--   drop function if exists public._ai_provider_runtime(text);
--   drop function if exists public._ai_system_log(text, text, text, text, jsonb, uuid, text);
--   drop function if exists public._ai_sanitize_text(text);
--   drop function if exists public._ai_sanitize_details(jsonb);
--   drop table if exists public.ai_system_logs, public.ai_usage_logs, public.ai_assistant_settings,
--                        public.ai_assistants, public.ai_model_prices, public.ai_provider_configs;
--   drop function if exists public._ai_settings_validate(jsonb);
--   drop function if exists public._ai_models_validate(jsonb);
--   drop function if exists public._ai_obj_validate(jsonb, jsonb);

-- ============================================================ 1. validation helpers (immutable, used by CHECKs)
-- Generic object validator: rules = {"key": "bool" | "int:min:max" | "num:min:max" | "enum:a|b|c"}.
-- Returns NULL when valid, else a short message. Unknown keys are rejected; JSON null values are rejected.
create or replace function public._ai_obj_validate(p jsonb, rules jsonb)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare c record; rule text; parts text[]; t text; s text; num numeric;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return 'object expected'; end if;
  for c in select e.key, e.value from jsonb_each(p) e loop
    rule := rules ->> c.key;
    if rule is null then return 'key "' || left(c.key, 40) || '" is not allowed'; end if;
    t := jsonb_typeof(c.value); parts := string_to_array(rule, ':');
    s := case when t = 'string' then c.value #>> '{}' end;
    num := case when t = 'number' then (c.value #>> '{}')::numeric end;
    if rule = 'bool' then
      if t <> 'boolean' then return c.key || ': boolean expected'; end if;
    elsif parts[1] = 'enum' then
      if s is null or not (s = any (string_to_array(substr(rule, 6), '|'))) then return c.key || ': must be one of ' || substr(rule, 6); end if;
    elsif parts[1] = 'int' then
      if num is null or num <> trunc(num) or num < parts[2]::numeric or num > parts[3]::numeric then return c.key || ': integer ' || parts[2] || '..' || parts[3] || ' expected'; end if;
    elsif parts[1] = 'num' then
      if num is null or num < parts[2]::numeric or num > parts[3]::numeric then return c.key || ': number ' || parts[2] || '..' || parts[3] || ' expected'; end if;
    else
      return c.key || ': no rule';
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public._ai_obj_validate(jsonb, jsonb) from public, anon, authenticated, service_role;

-- Assistant settings (answer properties + capabilities). Keys are optional; missing = UI default.
create or replace function public._ai_settings_validate(p jsonb)
returns text language sql immutable set search_path = public, pg_temp as $$
  select public._ai_obj_validate(p, '{
    "answer_length":"enum:short|medium|long",
    "tone":"enum:formal|friendly|neutral",
    "format":"enum:plain|markdown",
    "reply_language":"enum:assistant|learner",
    "cite_sources":"bool",
    "show_sources":"bool",
    "include_examples":"bool",
    "use_pmi_terms":"bool",
    "allow_general_knowledge":"bool",
    "refuse_off_topic":"bool",
    "admit_uncertainty":"bool",
    "cap_explain_concepts":"bool",
    "cap_practice_questions":"bool",
    "cap_generate_quizzes":"bool",
    "cap_summarize_lessons":"bool",
    "cap_exam_tips":"bool",
    "cap_study_plan":"bool",
    "cap_solve_graded_work":"bool"
  }'::jsonb);
$$;
revoke execute on function public._ai_settings_validate(jsonb) from public, anon, authenticated, service_role;

-- models: array (<= 30) of {id, label?, chat, embed, vision, context?}; ids unique.
create or replace function public._ai_models_validate(p jsonb)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare m jsonb; k text; ids text[] := '{}'; id text;
begin
  if p is null or jsonb_typeof(p) <> 'array' then return 'models: array expected'; end if;
  if jsonb_array_length(p) > 30 then return 'models: at most 30'; end if;
  for m in select x.value from jsonb_array_elements(p) x loop
    if jsonb_typeof(m) <> 'object' then return 'models: objects expected'; end if;
    for k in select jsonb_object_keys(m) loop
      if k <> all (array['id', 'label', 'chat', 'embed', 'vision', 'context']) then return 'models: key "' || left(k, 40) || '" not allowed'; end if;
    end loop;
    id := m ->> 'id';
    if jsonb_typeof(m -> 'id') is distinct from 'string' or id !~ '^[A-Za-z0-9._:-]{1,80}$' then return 'models: invalid id'; end if;
    if id = any (ids) then return 'models: duplicate id ' || id; end if;
    ids := ids || id;
    if m ? 'label' and (jsonb_typeof(m -> 'label') <> 'string' or length(m ->> 'label') > 80 or (m ->> 'label') ~ '[<>\x01-\x1f]') then return 'models: invalid label'; end if;
    if jsonb_typeof(m -> 'chat') is distinct from 'boolean' or jsonb_typeof(m -> 'embed') is distinct from 'boolean'
       or jsonb_typeof(m -> 'vision') is distinct from 'boolean' then return 'models: chat/embed/vision booleans required'; end if;
    if m ? 'context' and (jsonb_typeof(m -> 'context') <> 'number' or (m ->> 'context')::numeric not between 1 and 10000000
                          or (m ->> 'context')::numeric <> trunc((m ->> 'context')::numeric)) then return 'models: invalid context'; end if;
  end loop;
  return null;
end $$;
revoke execute on function public._ai_models_validate(jsonb) from public, anon, authenticated, service_role;

-- ============================================================ 2. tables
create table if not exists public.ai_provider_configs (
  provider text primary key check (provider in ('google', 'openai', 'anthropic')),
  display_name text not null check (length(display_name) between 1 and 80),
  supported boolean not null default false,            -- true only when ai-test-connection can really call it
  enabled boolean not null default false,
  default_model text check (default_model is null or default_model ~ '^[A-Za-z0-9._:-]{1,80}$'),
  models jsonb not null default '[]'::jsonb check (public._ai_models_validate(models) is null),
  generation jsonb not null default '{}'::jsonb check (public._ai_obj_validate(generation,
    '{"temperature":"num:0:2","top_p":"num:0:1","top_k":"int:1:100","max_output_tokens":"int:1:65536"}'::jsonb) is null),
  limits jsonb not null default '{}'::jsonb check (public._ai_obj_validate(limits,
    '{"requests_per_minute":"int:1:10000","daily_requests":"int:1:1000000","monthly_budget_usd":"num:0:1000000"}'::jsonb) is null),
  notes text check (notes is null or length(notes) <= 500),
  last_test_at timestamptz,
  last_test_ok boolean,
  last_test_model text,
  last_test_latency_ms int check (last_test_latency_ms is null or last_test_latency_ms between 0 and 600000),
  last_test_error text check (last_test_error is null or length(last_test_error) <= 300),
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_model_prices (
  id uuid primary key default gen_random_uuid(),
  provider text not null references public.ai_provider_configs (provider) on update cascade on delete restrict,
  model text not null check (model ~ '^[A-Za-z0-9._:-]{1,80}$'),
  input_per_million numeric(14, 6) not null check (input_per_million >= 0 and input_per_million <= 100000),
  output_per_million numeric(14, 6) not null check (output_per_million >= 0 and output_per_million <= 100000),
  currency text not null default 'USD' check (currency = 'USD'),
  effective_from timestamptz not null default now(),
  note text check (note is null or length(note) <= 300),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (provider, model, effective_from)
);
create index if not exists ai_model_prices_lookup_idx on public.ai_model_prices (provider, model, effective_from desc);

create table if not exists public.ai_assistants (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses (id) on update cascade on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 120),
  description text check (description is null or length(description) <= 2000),
  welcome_message text check (welcome_message is null or length(welcome_message) <= 2000),
  language text not null default 'auto' check (language in ('ar', 'en', 'auto')),
  provider text not null default 'google' references public.ai_provider_configs (provider) on update cascade on delete restrict,
  model text not null check (model ~ '^[A-Za-z0-9._:-]{1,80}$'),
  status text not null default 'draft' check (status in ('draft', 'active', 'paused')),
  teaching_style text not null default 'explanatory' check (teaching_style in ('explanatory', 'socratic', 'concise', 'step_by_step', 'exam_coach')),
  instructions text check (instructions is null or length(instructions) <= 20000),
  max_messages_per_user_day int check (max_messages_per_user_day is null or max_messages_per_user_day between 1 and 10000),
  max_output_tokens int check (max_output_tokens is null or max_output_tokens between 64 and 32000),
  monthly_token_budget bigint check (monthly_token_budget is null or monthly_token_budget between 1000 and 10000000000),
  monthly_cost_limit_usd numeric(12, 2) check (monthly_cost_limit_usd is null or monthly_cost_limit_usd between 0 and 1000000),
  status_note text check (status_note is null or length(status_note) <= 500),
  status_changed_at timestamptz,
  status_changed_by uuid,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists ai_assistants_one_active_per_course on public.ai_assistants (course_id) where status = 'active';
create index if not exists ai_assistants_course_idx on public.ai_assistants (course_id);

create table if not exists public.ai_assistant_settings (
  assistant_id uuid primary key references public.ai_assistants (id) on delete cascade,
  config jsonb not null default '{}'::jsonb check (public._ai_settings_validate(config) is null),
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_usage_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  assistant_id uuid references public.ai_assistants (id) on delete set null,
  course_id text references public.courses (id) on update cascade on delete set null,
  user_id uuid,
  provider text not null check (provider in ('google', 'openai', 'anthropic')),
  model text check (model is null or model ~ '^[A-Za-z0-9._:-]{1,80}$'),
  kind text not null check (kind in ('test', 'chat', 'embed', 'admin')),
  ok boolean not null,
  input_tokens int check (input_tokens is null or input_tokens between 0 and 100000000),
  output_tokens int check (output_tokens is null or output_tokens between 0 and 100000000),
  latency_ms int check (latency_ms is null or latency_ms between 0 and 600000),
  error_code text check (error_code is null or error_code ~ '^[a-z][a-z0-9_]{1,39}$'),
  price_id uuid references public.ai_model_prices (id) on delete restrict,
  cost numeric(16, 8) check (cost is null or cost >= 0),
  currency text check (currency is null or currency = 'USD')
);
create index if not exists ai_usage_logs_created_idx on public.ai_usage_logs (created_at desc);
create index if not exists ai_usage_logs_course_idx on public.ai_usage_logs (course_id, created_at desc);
create index if not exists ai_usage_logs_assistant_idx on public.ai_usage_logs (assistant_id, created_at desc);

create table if not exists public.ai_system_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  level text not null check (level in ('debug', 'info', 'warn', 'error')),
  source text not null check (source ~ '^[a-z][a-z0-9_.-]{1,39}$'),
  event text not null check (event ~ '^[a-z][a-z0-9_]{1,39}$'),
  assistant_id uuid references public.ai_assistants (id) on delete set null,
  course_id text references public.courses (id) on update cascade on delete set null,
  message text check (message is null or length(message) <= 500),
  details jsonb check (details is null or (jsonb_typeof(details) = 'object' and length(details::text) <= 4000)),
  actor_id uuid
);
create index if not exists ai_system_logs_created_idx on public.ai_system_logs (created_at desc);

-- RLS: admin read only, no direct writes for anyone.
do $$
declare t text;
begin
  foreach t in array array['ai_provider_configs', 'ai_model_prices', 'ai_assistants', 'ai_assistant_settings', 'ai_usage_logs', 'ai_system_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_read', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_admin()))', t || '_admin_read', t);
  end loop;
end $$;

-- ============================================================ 3. seed (no secrets; providers start disabled)
insert into public.ai_provider_configs (provider, display_name, supported, enabled, default_model, models, generation, limits, notes) values
  ('google', 'Google Gemini', true, false, 'gemini-2.5-flash',
   '[{"id":"gemini-2.5-flash","label":"Gemini 2.5 Flash","chat":true,"embed":false,"vision":true}]'::jsonb,
   '{"temperature":0.3,"max_output_tokens":1024}'::jsonb, '{}'::jsonb,
   'Enable after the API key is saved and a connection test succeeds.'),
  ('openai', 'OpenAI', false, false, null, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, 'Not yet connected: no server integration in phase 1.'),
  ('anthropic', 'Anthropic Claude', false, false, null, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, 'Not yet connected: no server integration in phase 1.')
on conflict (provider) do nothing;

-- ============================================================ 4. sanitizers + internal log writer
-- Masks things that look like credentials in free text (Google AIza…, sk-…, bearer tokens, JWTs, key=… params).
create or replace function public._ai_sanitize_text(p text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select left(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
           'AIza[0-9A-Za-z_-]{20,}', '[redacted]', 'g'),
           '(sk|rk|pk)-[A-Za-z0-9_-]{8,}', '[redacted]', 'g'),
           'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(\.[A-Za-z0-9_-]*)?', '[redacted]', 'g'),
           '([Bb]earer)\s+[A-Za-z0-9._~+/=-]{8,}', '\1 [redacted]', 'g'),
           '([?&](key|api_key|apikey|token)=)[^&\s"]+', '\1[redacted]', 'gi'), 500);
$$;
revoke execute on function public._ai_sanitize_text(text) from public, anon, authenticated, service_role;

-- Drops secret-like keys (any depth is not traversed: only top-level scalars/objects are kept, strings masked).
create or replace function public._ai_sanitize_details(p jsonb)
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare o jsonb := '{}'::jsonb; e record;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return null; end if;
  for e in select x.key, x.value from jsonb_each(p) x loop
    continue when e.key !~ '^[A-Za-z0-9_]{1,40}$' or e.key ~* '(secret|token|password|passwd|api_?key|authorization|bearer|credential|prompt|answer|text)';
    if jsonb_typeof(e.value) = 'string' then
      o := o || jsonb_build_object(e.key, public._ai_sanitize_text(left(e.value #>> '{}', 300)));
    elsif jsonb_typeof(e.value) in ('number', 'boolean', 'null') then
      o := o || jsonb_build_object(e.key, e.value);
    end if;  -- nested objects/arrays are dropped on purpose
  end loop;
  if length(o::text) > 4000 then return jsonb_build_object('_truncated', true); end if;
  return o;
end $$;
revoke execute on function public._ai_sanitize_details(jsonb) from public, anon, authenticated, service_role;

create or replace function public._ai_system_log(p_level text, p_source text, p_event text, p_message text default null,
  p_details jsonb default null, p_assistant uuid default null, p_course text default null)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id bigint;
begin
  insert into public.ai_system_logs (level, source, event, assistant_id, course_id, message, details, actor_id)
  values (p_level, p_source, p_event,
          case when exists (select 1 from public.ai_assistants a where a.id = p_assistant) then p_assistant end,
          case when exists (select 1 from public.courses c where c.id = p_course) then p_course end,
          nullif(public._ai_sanitize_text(p_message), ''), public._ai_sanitize_details(p_details), auth.uid())
  returning id into v_id;
  return v_id;
exception when others then
  raise log '_ai_system_log failed (% / %): %', p_source, p_event, sqlerrm;
  return null;
end $$;
revoke execute on function public._ai_system_log(text, text, text, text, jsonb, uuid, text) from public, anon, authenticated, service_role;

-- ============================================================ 5. service-role RPCs (ai-test-connection)
-- Non-secret runtime config for one provider + how many tests ran in the last minute (rate limit in the function).
create or replace function public._ai_provider_runtime(p_provider text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('provider', c.provider, 'supported', c.supported, 'enabled', c.enabled,
           'default_model', c.default_model, 'models', c.models, 'generation', c.generation,
           'tests_last_minute', (select count(*) from public.ai_usage_logs u
                                  where u.provider = c.provider and u.kind = 'test' and u.created_at > now() - interval '1 minute'))
    from public.ai_provider_configs c where c.provider = p_provider;
$$;
revoke execute on function public._ai_provider_runtime(text) from public, anon, authenticated;
grant execute on function public._ai_provider_runtime(text) to service_role;

-- Inserts one usage row; cost = tokens x price effective at created_at (NULL when no price or no token counts).
-- p: {provider, model, kind, ok, input_tokens, output_tokens, latency_ms, error_code, assistant_id, course_id, user_id}
create or replace function public._ai_log_usage(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_at timestamptz := now(); v_provider text := p ->> 'provider'; v_model text := p ->> 'model';
  v_in int; v_out int; pr public.ai_model_prices; v_cost numeric; v_id bigint; v_course text; v_asst uuid; v_err text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'object expected' using errcode = '22023'; end if;
  v_in := case when jsonb_typeof(p -> 'input_tokens') = 'number' then greatest(0, (p ->> 'input_tokens')::numeric)::int end;
  v_out := case when jsonb_typeof(p -> 'output_tokens') = 'number' then greatest(0, (p ->> 'output_tokens')::numeric)::int end;
  v_asst := case when (p ->> 'assistant_id') ~ '^[0-9a-f-]{36}$' then (p ->> 'assistant_id')::uuid end;
  if v_asst is not null and not exists (select 1 from public.ai_assistants where id = v_asst) then v_asst := null; end if;
  v_course := p ->> 'course_id';
  if v_course is not null and not exists (select 1 from public.courses where id = v_course) then v_course := null; end if;
  if v_course is null and v_asst is not null then select course_id into v_course from public.ai_assistants where id = v_asst; end if;
  v_err := case when (p ->> 'error_code') ~ '^[a-z][a-z0-9_]{1,39}$' then p ->> 'error_code' end;
  if v_in is not null or v_out is not null then
    select * into pr from public.ai_model_prices m
     where m.provider = v_provider and m.model = v_model and m.effective_from <= v_at
     order by m.effective_from desc limit 1;
    if pr.id is not null then
      v_cost := round(coalesce(v_in, 0) * pr.input_per_million / 1000000.0 + coalesce(v_out, 0) * pr.output_per_million / 1000000.0, 8);
    end if;
  end if;
  insert into public.ai_usage_logs (created_at, assistant_id, course_id, user_id, provider, model, kind, ok, input_tokens, output_tokens,
                                    latency_ms, error_code, price_id, cost, currency)
  values (v_at, v_asst, v_course, case when (p ->> 'user_id') ~ '^[0-9a-f-]{36}$' then (p ->> 'user_id')::uuid end,
          v_provider, v_model, p ->> 'kind', coalesce((p ->> 'ok')::boolean, false), v_in, v_out,
          case when jsonb_typeof(p -> 'latency_ms') = 'number' then least(600000, greatest(0, (p ->> 'latency_ms')::numeric))::int end,
          v_err, pr.id, v_cost, case when pr.id is not null then pr.currency end)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'cost', v_cost, 'currency', pr.currency, 'priced', v_cost is not null);
end $$;
revoke execute on function public._ai_log_usage(jsonb) from public, anon, authenticated;
grant execute on function public._ai_log_usage(jsonb) to service_role;

-- Stores the last connection-test result on the provider row and writes one ai_system_logs row.
create or replace function public._ai_provider_record_test(p_provider text, p_model text, p_ok boolean, p_latency_ms int,
  p_error_code text, p_error text, p_http_status int default null, p_actor uuid default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text := case when p_error_code ~ '^[a-z][a-z0-9_]{1,39}$' then p_error_code end;
begin
  if not exists (select 1 from public.ai_provider_configs where provider = p_provider) then raise exception 'unknown provider' using errcode = '22023'; end if;
  update public.ai_provider_configs
     set last_test_at = now(), last_test_ok = p_ok,
         last_test_model = case when p_model ~ '^[A-Za-z0-9._:-]{1,80}$' then p_model end,
         last_test_latency_ms = case when p_latency_ms between 0 and 600000 then p_latency_ms end,
         last_test_error = case when p_ok then null else left(coalesce(v_code, 'error') || coalesce(': ' || nullif(public._ai_sanitize_text(p_error), ''), ''), 300) end
   where provider = p_provider;
  insert into public.ai_system_logs (level, source, event, message, details, actor_id)
  values (case when p_ok then 'info' else 'warn' end, 'ai-test-connection', case when p_ok then 'test_ok' else 'test_failed' end,
          nullif(public._ai_sanitize_text(case when p_ok then 'connection test succeeded' else coalesce(p_error, v_code, 'connection test failed') end), ''),
          public._ai_sanitize_details(jsonb_build_object('provider', p_provider, 'model', p_model, 'latency_ms', p_latency_ms,
                                                         'error_code', v_code, 'http_status', p_http_status)),
          case when exists (select 1 from public.profiles where id = p_actor) then p_actor end);
end $$;
revoke execute on function public._ai_provider_record_test(text, text, boolean, int, text, text, int, uuid) from public, anon, authenticated;
grant execute on function public._ai_provider_record_test(text, text, boolean, int, text, text, int, uuid) to service_role;

-- ============================================================ 6. admin RPCs: overview
create or replace function public.ai_overview_stats(p_from timestamptz default null, p_to timestamptz default null, p_tz text default 'UTC')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_to timestamptz := coalesce(p_to, now()); v_from timestamptz := coalesce(p_from, coalesce(p_to, now()) - interval '30 days');
  v_tz text := 'UTC'; r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_from >= v_to then raise exception 'invalid range: from must be before to' using errcode = '22023'; end if;
  if v_to - v_from > interval '400 days' then raise exception 'invalid range: at most 400 days' using errcode = '22023'; end if;
  if p_tz is not null and exists (select 1 from pg_timezone_names where name = p_tz) then v_tz := p_tz; end if;
  with u as (select * from public.ai_usage_logs where created_at >= v_from and created_at < v_to)
  select jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to, 'tz', v_tz),
    'assistants', (select jsonb_build_object('total', count(*), 'active', count(*) filter (where status = 'active'),
                     'paused', count(*) filter (where status = 'paused'), 'draft', count(*) filter (where status = 'draft'),
                     'courses_linked', count(distinct course_id)) from public.ai_assistants),
    'courses_total', (select count(*) from public.courses where archived_at is null),
    'usage', (select jsonb_build_object('requests', count(*), 'ok', count(*) filter (where ok), 'failed', count(*) filter (where not ok),
                 'by_kind', jsonb_build_object('test', count(*) filter (where kind = 'test'), 'chat', count(*) filter (where kind = 'chat'),
                                               'embed', count(*) filter (where kind = 'embed'), 'admin', count(*) filter (where kind = 'admin')),
                 'input_tokens', coalesce(sum(input_tokens), 0), 'output_tokens', coalesce(sum(output_tokens), 0),
                 'avg_latency_ms', round(avg(latency_ms) filter (where ok))) from u),
    'cost', (select jsonb_build_object('currency', 'USD', 'priced_total', coalesce(sum(cost), 0),
                 'priced_requests', count(*) filter (where cost is not null),
                 'unpriced_requests', count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0),
                 'unpriced_tokens', coalesce(sum(coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) filter (where cost is null), 0),
                 'prices_defined', (select count(*) from public.ai_model_prices)) from u),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day::date,'requests', coalesce(x.requests, 0), 'ok', coalesce(x.ok, 0),
                 'failed', coalesce(x.failed, 0), 'input_tokens', coalesce(x.tin, 0), 'output_tokens', coalesce(x.tout, 0),
                 'cost', coalesce(x.cost, 0), 'unpriced', coalesce(x.unpriced, 0)) order by d.day), '[]'::jsonb)
              from generate_series((v_from at time zone v_tz)::date, ((v_to - interval '1 microsecond') at time zone v_tz)::date, interval '1 day') d(day)
              left join (select (created_at at time zone v_tz)::date as day, count(*) requests, count(*) filter (where ok) ok,
                                count(*) filter (where not ok) failed, sum(input_tokens) tin, sum(output_tokens) tout, sum(cost) cost,
                                count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0) unpriced
                           from u group by 1) x on x.day = d.day::date),
    'by_course', (select coalesce(jsonb_agg(jsonb_build_object('course_id', y.course_id, 'title_ar', c.title_ar, 'title_en', c.title_en,
                     'requests', y.requests, 'input_tokens', y.tin, 'output_tokens', y.tout, 'cost', y.cost, 'unpriced', y.unpriced)
                     order by y.cost desc nulls last, y.requests desc), '[]'::jsonb)
                  from (select course_id, count(*) requests, coalesce(sum(input_tokens), 0) tin, coalesce(sum(output_tokens), 0) tout,
                               coalesce(sum(cost), 0) cost,
                               count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0) unpriced
                          from u where course_id is not null group by course_id) y
                  left join public.courses c on c.id = y.course_id),
    'unattributed', (select jsonb_build_object('requests', count(*), 'input_tokens', coalesce(sum(input_tokens), 0),
                        'output_tokens', coalesce(sum(output_tokens), 0), 'cost', coalesce(sum(cost), 0)) from u where course_id is null),
    -- Fields that need later phases: NULL (never zero) + the phase that brings them.
    'conversations', null, 'questions', null, 'unanswered', null, 'knowledge_sources', null, 'satisfaction', null,
    'not_available', jsonb_build_object('conversations', 2, 'questions', 2, 'unanswered', 2, 'knowledge_sources', 2, 'satisfaction', 3),
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('provider', provider, 'display_name', display_name, 'enabled', enabled,
                     'supported', supported, 'last_test_at', last_test_at, 'last_test_ok', last_test_ok) order by provider), '[]'::jsonb)
                  from public.ai_provider_configs),
    'generated_at', now()
  ) into r;
  return r;
end $$;
revoke execute on function public.ai_overview_stats(timestamptz, timestamptz, text) from public, anon, service_role;
grant execute on function public.ai_overview_stats(timestamptz, timestamptz, text) to authenticated;

-- ============================================================ 7. admin RPCs: assistants
create or replace function public.ai_assistants_list()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg((to_jsonb(a) - 'instructions') || jsonb_build_object(
             'instructions_len', length(coalesce(a.instructions, '')),
             'course_title_ar', c.title_ar, 'course_title_en', c.title_en, 'course_archived', c.archived_at is not null,
             'provider_name', pc.display_name, 'provider_enabled', pc.enabled, 'provider_supported', pc.supported,
             'usage_30d', (select jsonb_build_object('requests', count(*), 'failed', count(*) filter (where not ok),
                              'tokens', coalesce(sum(coalesce(input_tokens, 0) + coalesce(output_tokens, 0)), 0),
                              'cost', coalesce(sum(cost), 0),
                              'unpriced', count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0))
                             from public.ai_usage_logs u where u.assistant_id = a.id and u.created_at > now() - interval '30 days'),
             'last_used_at', (select max(created_at) from public.ai_usage_logs u where u.assistant_id = a.id),
             'conversations', null, 'knowledge_sources', null)
           order by a.updated_at desc)
      from public.ai_assistants a
      join public.courses c on c.id = a.course_id
      join public.ai_provider_configs pc on pc.provider = a.provider), '[]'::jsonb);
end $$;
revoke execute on function public.ai_assistants_list() from public, anon, service_role;
grant execute on function public.ai_assistants_list() to authenticated;

create or replace function public.ai_assistant_get(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select to_jsonb(a) || jsonb_build_object('settings', coalesce(s.config, '{}'::jsonb),
           'course_title_ar', c.title_ar, 'course_title_en', c.title_en)
    into r
    from public.ai_assistants a join public.courses c on c.id = a.course_id
    left join public.ai_assistant_settings s on s.assistant_id = a.id
   where a.id = p_id;
  if r is null then raise exception 'assistant not found' using errcode = 'P0002'; end if;
  return r;
end $$;
revoke execute on function public.ai_assistant_get(uuid) from public, anon, service_role;
grant execute on function public.ai_assistant_get(uuid) to authenticated;

-- Create (no id) or update (id). Status is NOT set here (new assistants are 'draft'; use ai_assistant_set_status).
-- p: {id?, course_id, name, description, welcome_message, language, provider, model, teaching_style, instructions,
--     max_messages_per_user_day, max_output_tokens, monthly_token_budget, monthly_cost_limit_usd, settings{...}}
-- Keys absent from p keep their stored value on update; JSON null clears an optional field.
create or replace function public.ai_assistant_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid(); old public.ai_assistants; n public.ai_assistants; is_new boolean; k text; err text;
  old_set jsonb; new_set jsonb; prov public.ai_provider_configs;
  allowed constant text[] := array['id', 'course_id', 'name', 'description', 'welcome_message', 'language', 'provider', 'model',
    'teaching_style', 'instructions', 'max_messages_per_user_day', 'max_output_tokens', 'monthly_token_budget', 'monthly_cost_limit_usd', 'settings'];
  fn text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid input: object expected' using errcode = '22023'; end if;
  if p ? 'status' then raise exception 'invalid input: use ai_assistant_set_status to change status' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if not (k = any (allowed)) then raise exception 'invalid input: field "%" is not allowed', left(k, 40) using errcode = '22023'; end if;
  end loop;

  is_new := nullif(p ->> 'id', '') is null;
  if is_new then
    n.status := 'draft'; n.language := 'auto'; n.provider := 'google'; n.teaching_style := 'explanatory';
    n.created_by := uid; n.created_at := now();
  else
    begin select * into old from public.ai_assistants where id = (p ->> 'id')::uuid for update;
    exception when invalid_text_representation then raise exception 'invalid input: id' using errcode = '22023'; end;
    if old.id is null then raise exception 'assistant not found' using errcode = 'P0002'; end if;
    n := old;
  end if;

  -- text fields (trimmed; empty optional -> null)
  if p ? 'course_id' then n.course_id := nullif(btrim(p ->> 'course_id'), ''); end if;
  if p ? 'name' then n.name := btrim(coalesce(p ->> 'name', '')); end if;
  if p ? 'description' then n.description := nullif(btrim(coalesce(p ->> 'description', '')), ''); end if;
  if p ? 'welcome_message' then n.welcome_message := nullif(btrim(coalesce(p ->> 'welcome_message', '')), ''); end if;
  if p ? 'instructions' then n.instructions := nullif(btrim(coalesce(p ->> 'instructions', '')), ''); end if;
  if p ? 'language' then n.language := p ->> 'language'; end if;
  if p ? 'provider' then n.provider := p ->> 'provider'; end if;
  if p ? 'model' then n.model := btrim(coalesce(p ->> 'model', '')); end if;
  if p ? 'teaching_style' then n.teaching_style := p ->> 'teaching_style'; end if;
  -- numeric limits (null clears)
  foreach fn in array array['max_messages_per_user_day', 'max_output_tokens', 'monthly_token_budget', 'monthly_cost_limit_usd'] loop
    if p ? fn and jsonb_typeof(p -> fn) not in ('number', 'null') then raise exception 'invalid input: % must be a number or null', fn using errcode = '22023'; end if;
    if fn <> 'monthly_cost_limit_usd' and jsonb_typeof(p -> fn) = 'number' and (p ->> fn)::numeric <> trunc((p ->> fn)::numeric) then
      raise exception 'invalid input: % must be a whole number', fn using errcode = '22023';
    end if;
  end loop;
  if p ? 'max_messages_per_user_day' then n.max_messages_per_user_day := (p ->> 'max_messages_per_user_day')::numeric; end if;
  if p ? 'max_output_tokens' then n.max_output_tokens := (p ->> 'max_output_tokens')::numeric; end if;
  if p ? 'monthly_token_budget' then n.monthly_token_budget := (p ->> 'monthly_token_budget')::numeric; end if;
  if p ? 'monthly_cost_limit_usd' then n.monthly_cost_limit_usd := (p ->> 'monthly_cost_limit_usd')::numeric; end if;

  -- validation with clear messages
  if n.course_id is null or not exists (select 1 from public.courses where id = n.course_id) then raise exception 'invalid input: course not found' using errcode = '22023'; end if;
  if (is_new or n.course_id is distinct from old.course_id) and exists (select 1 from public.courses where id = n.course_id and archived_at is not null) then
    raise exception 'invalid input: course is archived' using errcode = '22023';
  end if;
  if not is_new and n.course_id is distinct from old.course_id and old.status = 'active' then
    raise exception 'invalid input: pause the assistant before moving it to another course' using errcode = '22023';
  end if;
  if length(coalesce(n.name, '')) not between 1 and 120 then raise exception 'invalid input: name is required (1..120 characters)' using errcode = '22023'; end if;
  if coalesce(n.name, '') || coalesce(n.description, '') || coalesce(n.welcome_message, '') ~'[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then raise exception 'invalid input: control characters' using errcode = '22023'; end if;
  if length(coalesce(n.description, '')) > 2000 or length(coalesce(n.welcome_message, '')) > 2000 then raise exception 'invalid input: description / welcome message <= 2000 characters' using errcode = '22023'; end if;
  if length(coalesce(n.instructions, '')) > 20000 then raise exception 'invalid input: instructions <= 20000 characters' using errcode = '22023'; end if;
  if n.language is null or n.language not in ('ar', 'en', 'auto') then raise exception 'invalid input: language must be ar, en or auto' using errcode = '22023'; end if;
  if n.teaching_style is null or n.teaching_style not in ('explanatory', 'socratic', 'concise', 'step_by_step', 'exam_coach') then raise exception 'invalid input: teaching_style' using errcode = '22023'; end if;
  select * into prov from public.ai_provider_configs where provider = n.provider;
  if prov.provider is null then raise exception 'invalid input: unknown provider' using errcode = '22023'; end if;
  if coalesce(n.model, '') !~ '^[A-Za-z0-9._:-]{1,80}$' then raise exception 'invalid input: model' using errcode = '22023'; end if;
  if not exists (select 1 from jsonb_array_elements(prov.models) m where m ->> 'id' = n.model and (m ->> 'chat')::boolean) then
    raise exception 'invalid input: model "%" is not a chat model of provider % (add it in AI settings first)', n.model, n.provider using errcode = '22023';
  end if;
  if n.max_messages_per_user_day is not null and n.max_messages_per_user_day not between 1 and 10000 then raise exception 'invalid input: max_messages_per_user_day 1..10000' using errcode = '22023'; end if;
  if n.max_output_tokens is not null and n.max_output_tokens not between 64 and 32000 then raise exception 'invalid input: max_output_tokens 64..32000' using errcode = '22023'; end if;
  if n.monthly_token_budget is not null and n.monthly_token_budget not between 1000 and 10000000000 then raise exception 'invalid input: monthly_token_budget 1000..10000000000' using errcode = '22023'; end if;
  if n.monthly_cost_limit_usd is not null and n.monthly_cost_limit_usd not between 0 and 1000000 then raise exception 'invalid input: monthly_cost_limit_usd 0..1000000' using errcode = '22023'; end if;

  if p ? 'settings' then
    if jsonb_typeof(p -> 'settings') <> 'object' then raise exception 'invalid input: settings must be an object' using errcode = '22023'; end if;
    err := public._ai_settings_validate(p -> 'settings');
    if err is not null then raise exception 'invalid input: settings: %', err using errcode = '22023'; end if;
  end if;

  if is_new then
    insert into public.ai_assistants (course_id, name, description, welcome_message, language, provider, model, status, teaching_style,
      instructions, max_messages_per_user_day, max_output_tokens, monthly_token_budget, monthly_cost_limit_usd, created_by, updated_by)
    values (n.course_id, n.name, n.description, n.welcome_message, n.language, n.provider, n.model, 'draft', n.teaching_style,
      n.instructions, n.max_messages_per_user_day, n.max_output_tokens, n.monthly_token_budget, n.monthly_cost_limit_usd, uid, uid)
    returning * into n;
  else
    update public.ai_assistants set course_id = n.course_id, name = n.name, description = n.description, welcome_message = n.welcome_message,
      language = n.language, provider = n.provider, model = n.model, teaching_style = n.teaching_style, instructions = n.instructions,
      max_messages_per_user_day = n.max_messages_per_user_day, max_output_tokens = n.max_output_tokens,
      monthly_token_budget = n.monthly_token_budget, monthly_cost_limit_usd = n.monthly_cost_limit_usd, updated_by = uid, updated_at = now()
     where id = n.id returning * into n;
  end if;

  select config into old_set from public.ai_assistant_settings where assistant_id = n.id;
  if p ? 'settings' or is_new then
    new_set := coalesce(p -> 'settings', old_set, '{}'::jsonb);
    insert into public.ai_assistant_settings (assistant_id, config, updated_by, updated_at) values (n.id, new_set, uid, now())
    on conflict (assistant_id) do update set config = excluded.config, updated_by = uid, updated_at = now()
      where public.ai_assistant_settings.config is distinct from excluded.config;
  else
    new_set := old_set;
  end if;

  perform public._audit(case when is_new then 'ai_assistant_create' else 'ai_assistant_update' end, 'system', 'ai_assistant', n.id::text, n.name,
    jsonb_build_object('course_id', n.course_id, 'settings_changed', new_set is distinct from old_set),
    case when is_new then null else (to_jsonb(old) - 'updated_at' - 'updated_by') || jsonb_build_object('settings', old_set) end,
    (to_jsonb(n) - 'updated_at' - 'updated_by') || jsonb_build_object('settings', new_set));
  return to_jsonb(n) || jsonb_build_object('settings', coalesce(new_set, '{}'::jsonb));
end $$;
revoke execute on function public.ai_assistant_save(jsonb) from public, anon, service_role;
grant execute on function public.ai_assistant_save(jsonb) to authenticated;

-- Allowed transitions: draft->active, active->paused, paused->active, paused->draft.
-- Activation needs: provider enabled, model still a chat model of the provider, course not archived,
-- and no other active assistant on the same course (also guaranteed by the partial unique index).
create or replace function public.ai_assistant_set_status(p_id uuid, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); a public.ai_assistants; n public.ai_assistants; other record; prov public.ai_provider_configs;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('draft', 'active', 'paused') then raise exception 'invalid input: status' using errcode = '22023'; end if;
  if p_note is not null and length(p_note) > 500 then raise exception 'invalid input: note <= 500 characters' using errcode = '22023'; end if;
  select * into a from public.ai_assistants where id = p_id for update;
  if a.id is null then raise exception 'assistant not found' using errcode = 'P0002'; end if;
  if a.status = p_status then return to_jsonb(a); end if;
  if not ((a.status = 'draft' and p_status = 'active') or (a.status = 'active' and p_status = 'paused')
          or (a.status = 'paused' and p_status in ('active', 'draft'))) then
    raise exception 'invalid transition: % -> %', a.status, p_status using errcode = '22023';
  end if;
  if p_status = 'active' then
    -- serialize activations per course so the check below and the index agree under concurrency
    perform pg_advisory_xact_lock(hashtext('ai_assistant_active:' || a.course_id));
    select x.id, x.name into other from public.ai_assistants x where x.course_id = a.course_id and x.status = 'active' and x.id <> a.id limit 1;
    if found then
      raise exception 'another assistant is already active for this course: "%" — pause it first', other.name using errcode = '23505';
    end if;
    select * into prov from public.ai_provider_configs where provider = a.provider;
    if not prov.enabled then raise exception 'cannot activate: provider % is disabled in AI settings', a.provider using errcode = '22023'; end if;
    if not exists (select 1 from jsonb_array_elements(prov.models) m where m ->> 'id' = a.model and (m ->> 'chat')::boolean) then
      raise exception 'cannot activate: model % is no longer a chat model of %', a.model, a.provider using errcode = '22023';
    end if;
    if exists (select 1 from public.courses where id = a.course_id and archived_at is not null) then
      raise exception 'cannot activate: course is archived' using errcode = '22023';
    end if;
  end if;
  begin
    update public.ai_assistants set status = p_status, status_note = nullif(btrim(coalesce(p_note, '')), ''), status_changed_at = now(),
           status_changed_by = uid, updated_by = uid, updated_at = now()
     where id = p_id returning * into n;
  exception when unique_violation then
    raise exception 'another assistant is already active for this course — pause it first' using errcode = '23505';
  end;
  perform public._audit(case p_status when 'active' then 'ai_assistant_activate' when 'paused' then 'ai_assistant_pause' else 'ai_assistant_to_draft' end,
    'system', 'ai_assistant', a.id::text, a.name, jsonb_build_object('course_id', a.course_id, 'note', n.status_note),
    jsonb_build_object('status', a.status), jsonb_build_object('status', n.status));
  perform public._ai_system_log('info', 'admin', 'assistant_status', a.name || ': ' || a.status || ' -> ' || n.status, null, a.id, a.course_id);
  return to_jsonb(n);
end $$;
revoke execute on function public.ai_assistant_set_status(uuid, text, text) from public, anon, service_role;
grant execute on function public.ai_assistant_set_status(uuid, text, text) to authenticated;

create or replace function public.ai_assistant_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.ai_assistants;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from public.ai_assistants where id = p_id for update;
  if a.id is null then raise exception 'assistant not found' using errcode = 'P0002'; end if;
  if a.status <> 'draft' then raise exception 'only draft assistants can be deleted (current status: %)', a.status using errcode = '22023'; end if;
  delete from public.ai_assistants where id = p_id;  -- settings cascade; usage/system logs keep their rows (assistant_id -> null)
  perform public._audit('ai_assistant_delete', 'system', 'ai_assistant', a.id::text, a.name, jsonb_build_object('course_id', a.course_id),
    to_jsonb(a) - 'updated_at', null);
  return jsonb_build_object('ok', true, 'id', p_id);
end $$;
revoke execute on function public.ai_assistant_delete(uuid) from public, anon, service_role;
grant execute on function public.ai_assistant_delete(uuid) to authenticated;

-- ============================================================ 8. admin RPCs: providers + prices
create or replace function public.ai_providers_list()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i public.integrations;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into i from public.integrations where key = 'ai';
  return jsonb_build_object(
    'providers', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object(
                    'assistants', (select count(*) from public.ai_assistants a where a.provider = c.provider),
                    'active_assistants', (select count(*) from public.ai_assistants a where a.provider = c.provider and a.status = 'active'))
                  order by case c.provider when 'google' then 0 when 'openai' then 1 else 2 end) from public.ai_provider_configs c), '[]'::jsonb),
    -- key STATE only (never the value): Vault secret integration:ai:api_key via the integration-secrets function
    'key', jsonb_build_object('set', coalesce((i.secrets -> 'api_key' ->> 'set')::boolean, false),
                              'hint', i.secrets -> 'api_key' ->> 'hint',
                              'updated_at', i.secrets -> 'api_key' ->> 'updated_at',
                              'env_fallback', 'GEMINI_API_KEY (Edge Function secret; presence is only known after a connection test)'),
    'prices', coalesce((select jsonb_agg(to_jsonb(m) || jsonb_build_object('used', exists (select 1 from public.ai_usage_logs u where u.price_id = m.id),
                    'current', m.effective_from = (select max(m2.effective_from) from public.ai_model_prices m2
                                                    where m2.provider = m.provider and m2.model = m.model and m2.effective_from <= now()))
                  order by m.provider, m.model, m.effective_from desc) from public.ai_model_prices m), '[]'::jsonb));
end $$;
revoke execute on function public.ai_providers_list() from public, anon, service_role;
grant execute on function public.ai_providers_list() to authenticated;

-- p: {enabled?, display_name?, default_model?, models?, generation?, limits?, notes?} (absent = unchanged)
create or replace function public.ai_provider_save(p_provider text, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); o public.ai_provider_configs; n public.ai_provider_configs; k text; err text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid input: object expected' using errcode = '22023'; end if;
  select * into o from public.ai_provider_configs where provider = p_provider for update;
  if o.provider is null then raise exception 'unknown provider' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k <> all (array['enabled', 'display_name', 'default_model', 'models', 'generation', 'limits', 'notes']) then
      raise exception 'invalid input: field "%" is not allowed', left(k, 40) using errcode = '22023';
    end if;
  end loop;
  n := o;
  if p ? 'enabled' then
    if jsonb_typeof(p -> 'enabled') <> 'boolean' then raise exception 'invalid input: enabled must be boolean' using errcode = '22023'; end if;
    n.enabled := (p ->> 'enabled')::boolean;
  end if;
  if p ? 'display_name' then n.display_name := btrim(coalesce(p ->> 'display_name', '')); end if;
  if p ? 'default_model' then n.default_model := nullif(btrim(coalesce(p ->> 'default_model', '')), ''); end if;
  if p ? 'models' then err := public._ai_models_validate(p -> 'models'); if err is not null then raise exception 'invalid input: %', err using errcode = '22023'; end if; n.models := p -> 'models'; end if;
  if p ? 'generation' then
    err := public._ai_obj_validate(p -> 'generation', '{"temperature":"num:0:2","top_p":"num:0:1","top_k":"int:1:100","max_output_tokens":"int:1:65536"}'::jsonb);
    if err is not null then raise exception 'invalid input: generation: %', err using errcode = '22023'; end if; n.generation := p -> 'generation';
  end if;
  if p ? 'limits' then
    err := public._ai_obj_validate(p -> 'limits', '{"requests_per_minute":"int:1:10000","daily_requests":"int:1:1000000","monthly_budget_usd":"num:0:1000000"}'::jsonb);
    if err is not null then raise exception 'invalid input: limits: %', err using errcode = '22023'; end if; n.limits := p -> 'limits';
  end if;
  if p ? 'notes' then n.notes := nullif(btrim(coalesce(p ->> 'notes', '')), ''); end if;
  if length(coalesce(n.display_name, '')) not between 1 and 80 or n.display_name ~ '[<>\x01-\x1f]' then raise exception 'invalid input: display_name 1..80 characters' using errcode = '22023'; end if;
  if length(coalesce(n.notes, '')) > 500 then raise exception 'invalid input: notes <= 500 characters' using errcode = '22023'; end if;
  if n.default_model is not null and not exists (select 1 from jsonb_array_elements(n.models) m where m ->> 'id' = n.default_model and (m ->> 'chat')::boolean) then
    raise exception 'invalid input: default model must be one of the chat models in the list' using errcode = '22023';
  end if;
  if n.enabled and not o.supported then
    raise exception 'provider % is not connected yet (no server integration in this phase); it cannot be enabled', p_provider using errcode = '22023';
  end if;
  if n.enabled and n.default_model is null then raise exception 'invalid input: set a default chat model before enabling' using errcode = '22023'; end if;
  -- models used by assistants cannot be removed / lose chat capability
  if exists (select 1 from public.ai_assistants a where a.provider = p_provider
              and not exists (select 1 from jsonb_array_elements(n.models) m where m ->> 'id' = a.model and (m ->> 'chat')::boolean)) then
    raise exception 'invalid input: a model used by an assistant cannot be removed or lose chat capability' using errcode = '22023';
  end if;
  if not n.enabled and o.enabled and exists (select 1 from public.ai_assistants a where a.provider = p_provider and a.status = 'active') then
    raise exception 'pause the active assistants of this provider before disabling it' using errcode = '22023';
  end if;
  if to_jsonb(n) = to_jsonb(o) then return to_jsonb(o); end if;
  update public.ai_provider_configs set enabled = n.enabled, display_name = n.display_name, default_model = n.default_model, models = n.models,
         generation = n.generation, limits = n.limits, notes = n.notes, updated_by = uid, updated_at = now()
   where provider = p_provider returning * into n;
  perform public._audit(case when n.enabled is distinct from o.enabled then case when n.enabled then 'ai_provider_enable' else 'ai_provider_disable' end else 'ai_provider_update' end,
    'system', 'ai_provider', p_provider, n.display_name, null,
    to_jsonb(o) - 'updated_at' - 'updated_by' - 'last_test_at' - 'last_test_ok' - 'last_test_model' - 'last_test_latency_ms' - 'last_test_error',
    to_jsonb(n) - 'updated_at' - 'updated_by' - 'last_test_at' - 'last_test_ok' - 'last_test_model' - 'last_test_latency_ms' - 'last_test_error');
  return to_jsonb(n);
end $$;
revoke execute on function public.ai_provider_save(text, jsonb) from public, anon, service_role;
grant execute on function public.ai_provider_save(text, jsonb) to authenticated;

-- p: {provider, model, input_per_million, output_per_million, currency?='USD', effective_from?=now(), note?}
-- Prices are immutable; backdating is refused so already-logged usage never changes cost retroactively.
create or replace function public.ai_model_price_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); r public.ai_model_prices; v_eff timestamptz; v_in numeric; v_out numeric; k text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid input: object expected' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k <> all (array['provider', 'model', 'input_per_million', 'output_per_million', 'currency', 'effective_from', 'note']) then
      raise exception 'invalid input: field "%" is not allowed', left(k, 40) using errcode = '22023';
    end if;
  end loop;
  if not exists (select 1 from public.ai_provider_configs where provider = p ->> 'provider') then raise exception 'invalid input: unknown provider' using errcode = '22023'; end if;
  if coalesce(p ->> 'model', '') !~ '^[A-Za-z0-9._:-]{1,80}$' then raise exception 'invalid input: model' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'input_per_million') is distinct from 'number' or jsonb_typeof(p -> 'output_per_million') is distinct from 'number' then
    raise exception 'invalid input: input_per_million and output_per_million must be numbers' using errcode = '22023';
  end if;
  v_in := (p ->> 'input_per_million')::numeric; v_out := (p ->> 'output_per_million')::numeric;
  if v_in < 0 or v_in > 100000 or v_out < 0 or v_out > 100000 then raise exception 'invalid input: price 0..100000 per million tokens' using errcode = '22023'; end if;
  if coalesce(p ->> 'currency', 'USD') <> 'USD' then raise exception 'invalid input: only USD prices are supported' using errcode = '22023'; end if;
  begin v_eff := coalesce(nullif(p ->> 'effective_from', '')::timestamptz, now());
  exception when others then raise exception 'invalid input: effective_from' using errcode = '22023'; end;
  if v_eff < now() - interval '2 minutes' then raise exception 'invalid input: prices cannot be backdated (past usage keeps its recorded cost)' using errcode = '22023'; end if;
  if length(coalesce(p ->> 'note', '')) > 300 then raise exception 'invalid input: note <= 300 characters' using errcode = '22023'; end if;
  begin
    insert into public.ai_model_prices (provider, model, input_per_million, output_per_million, currency, effective_from, note, created_by)
    values (p ->> 'provider', p ->> 'model', v_in, v_out, 'USD', v_eff, nullif(btrim(coalesce(p ->> 'note', '')), ''), uid)
    returning * into r;
  exception when unique_violation then raise exception 'a price for this model already starts at that time' using errcode = '23505';
  end;
  perform public._audit('ai_price_create', 'system', 'ai_model_price', r.id::text, r.provider || '/' || r.model, null, null, to_jsonb(r));
  return to_jsonb(r);
end $$;
revoke execute on function public.ai_model_price_save(jsonb) from public, anon, service_role;
grant execute on function public.ai_model_price_save(jsonb) to authenticated;

create or replace function public.ai_model_prices_list(p_provider text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(m) || jsonb_build_object('used', exists (select 1 from public.ai_usage_logs u where u.price_id = m.id))
                   order by m.provider, m.model, m.effective_from desc)
                     from public.ai_model_prices m where p_provider is null or m.provider = p_provider), '[]'::jsonb);
end $$;
revoke execute on function public.ai_model_prices_list(text) from public, anon, service_role;
grant execute on function public.ai_model_prices_list(text) to authenticated;

-- Only a price that no usage row has been costed with can be deleted (mistyped entries).
create or replace function public.ai_model_price_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.ai_model_prices;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into r from public.ai_model_prices where id = p_id for update;
  if r.id is null then raise exception 'price not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.ai_usage_logs where price_id = p_id) then
    raise exception 'this price was already used to cost usage and cannot be deleted; add a new price instead' using errcode = '22023';
  end if;
  delete from public.ai_model_prices where id = p_id;
  perform public._audit('ai_price_delete', 'system', 'ai_model_price', r.id::text, r.provider || '/' || r.model, null, to_jsonb(r), null);
  return jsonb_build_object('ok', true, 'id', p_id);
end $$;
revoke execute on function public.ai_model_price_delete(uuid) from public, anon, service_role;
grant execute on function public.ai_model_price_delete(uuid) to authenticated;

-- ============================================================ 9. admin RPC: system logs
create or replace function public.ai_system_logs_list(p_level text default null, p_source text default null, p_assistant uuid default null,
  p_from timestamptz default null, p_to timestamptz default null, p_q text default null, p_limit int default 50, p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int := least(greatest(coalesce(p_limit, 50), 1), 200); pat text; rows jsonb; last_id bigint;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_level is not null and p_level not in ('debug', 'info', 'warn', 'error') then raise exception 'invalid input: level' using errcode = '22023'; end if;
  pat := case when nullif(btrim(p_q), '') is null then null
              else '%' || replace(replace(replace(left(btrim(p_q), 200), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  select coalesce(jsonb_agg((to_jsonb(x) - 'aname') || jsonb_build_object('assistant_name', x.aname) order by x.id desc), '[]'::jsonb), min(x.id)
    into rows, last_id
    from (select l.*, a.name as aname from public.ai_system_logs l left join public.ai_assistants a on a.id = l.assistant_id
           where (p_level is null or l.level = p_level)
             and (p_source is null or l.source = p_source)
             and (p_assistant is null or l.assistant_id = p_assistant)
             and (p_from is null or l.created_at >= p_from)
             and (p_to is null or l.created_at < p_to)
             and (p_before is null or l.id < p_before)
             and (pat is null or l.message ilike pat or l.event ilike pat or l.source ilike pat)
           order by l.id desc limit lim) x;
  return jsonb_build_object('rows', rows, 'next_before', case when jsonb_array_length(rows) = lim then last_id end,
                            'sources', coalesce((select jsonb_agg(distinct s.source) from public.ai_system_logs s), '[]'::jsonb));
end $$;
revoke execute on function public.ai_system_logs_list(text, text, uuid, timestamptz, timestamptz, text, int, bigint) from public, anon, service_role;
grant execute on function public.ai_system_logs_list(text, text, uuid, timestamptz, timestamptz, text, int, bigint) to authenticated;
