-- AI Assistant Management, phase 3 (database): instruction versions (draft / published), learner + playground chat
-- (conversations, messages, cited sources, feedback), unanswered-question recording, chat access + limits, admin views.
--
-- ACCESS RULE (owner, binding): a course assistant is usable ONLY by subscribers of that course — an ACTIVE subscription
-- (status 'active', starts_at <= now < expires_at|null) whose program_id = the assistant's course_id (courses.id = the
-- "program"; units live in program_courses) with scope 'full' OR 'exams' (the two values of subscriptions.scope; 'exams'
-- is the quizzes-only package). The account must be active (profiles.status = 'active'), the assistant 'active' and it must
-- have a PUBLISHED instruction version. Admins are always allowed (testing; playground may use any status / draft text).
-- has_course_access() is NOT used: it only accepts scope 'full' and lets ungated courses through.
--
-- Tables (RLS on; no INSERT/UPDATE/DELETE privilege for anon/authenticated/service_role — writes only through the
-- SECURITY DEFINER functions below):
--   ai_instruction_versions  draft (at most one per assistant, version NULL) + published versions (1, 2, 3 …, immutable).
--                            ai_assistants.published_instruction_id points at the version learners get. Restore = a NEW
--                            published copy of an old version. Learners can never read this table (no grant, no policy).
--   ai_conversations         one chat thread (mode learner | playground) of one user with one assistant (course copied).
--   ai_messages              user / assistant turns; assistant turns carry model, real tokens (usageMetadata), latency,
--                            answer_status answered|no_source|refused|error|filtered, retrieved_count.
--   ai_message_sources       excerpts cited by an assistant turn ([n] -> source / page / lecture / score).
--   ai_feedback              one rating (up|down + optional reason <= 300) per user per assistant message.
--   ai_unanswered_questions  RECORD ONLY (admin page = phase 4): normalized question hash per course + reason, counter.
-- Learners SELECT their own conversations / messages / sources / feedback (RLS user_id = auth.uid()); admins read
-- conversations only through audited RPCs (ai_conversation_admin_get writes an 'ai_conversation_view' audit row).
--
-- Rollback (run as postgres; restores the 20261202150000 versions of ai_overview_stats / ai_assistants_list afterwards):
--   drop function if exists public.ai_course_assistant_status(text);
--   drop function if exists public.ai_my_conversations(text);
--   drop function if exists public.ai_conversation_messages(uuid);
--   drop function if exists public.ai_feedback_submit(uuid, text, text);
--   drop function if exists public.ai_instructions_get(uuid);
--   drop function if exists public.ai_instructions_save_draft(uuid, text, text);
--   drop function if exists public.ai_instructions_publish(uuid, text);
--   drop function if exists public.ai_instructions_restore(uuid, text);
--   drop function if exists public.ai_instructions_versions_list(uuid);
--   drop function if exists public.ai_conversations_admin_list(jsonb);
--   drop function if exists public.ai_conversation_admin_get(uuid);
--   drop function if exists public.ai_unanswered_summary(text);
--   drop function if exists public._ai_chat_access(uuid, text, uuid);
--   drop function if exists public._ai_chat_context(uuid, uuid, uuid, text, text);
--   drop function if exists public._ai_chat_limits(uuid, uuid, text);
--   drop function if exists public._ai_chat_begin(uuid, uuid, uuid, text, text);
--   drop function if exists public._ai_chat_record(jsonb);
--   drop function if exists public._ai_unanswered_add(uuid, text, text, text);
--   drop function if exists public._ai_redact(text, int);
--   drop function if exists public._ai_question_hash(text);
--   alter table public.ai_assistants drop column if exists published_instruction_id;
--   drop table if exists public.ai_unanswered_questions, public.ai_feedback, public.ai_message_sources, public.ai_messages,
--                        public.ai_conversations, public.ai_instruction_versions;
--   then re-run the ai_overview_stats / ai_assistants_list definitions from 20261202150000_ai_knowledge.sql.

-- ============================================================ 1. helpers
-- Like _ai_sanitize_text (credential-shaped strings -> [redacted]) but keeps line breaks and allows long text (chat content).
create or replace function public._ai_redact(p text, p_max int default 12000)
returns text language sql immutable set search_path = public, pg_temp as $$
  select left(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
           '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g'),
           'AIza[0-9A-Za-z_-]{20,}', '[redacted]', 'g'),
           '(sk|rk|pk)-[A-Za-z0-9_-]{8,}', '[redacted]', 'g'),
           'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(\.[A-Za-z0-9_-]*)?', '[redacted]', 'g'),
           '([Bb]earer)\s+[A-Za-z0-9._~+/=-]{8,}', '\1 [redacted]', 'g'),
           '([?&](key|api_key|apikey|token)=)[^&\s"]+', '\1[redacted]', 'gi'), greatest(1, least(coalesce(p_max, 12000), 40000)));
$$;
revoke execute on function public._ai_redact(text, int) from public, anon, authenticated, service_role;

-- Normalized question hash (Arabic-normalized via _ai_norm, case/space-insensitive) used to group unanswered questions.
create or replace function public._ai_question_hash(p text)
returns text language sql stable set search_path = public, pg_temp as $$
  select md5(btrim(regexp_replace(lower(public._ai_norm(coalesce(p, ''))), '[\s[:punct:]؟،؛]+', ' ', 'g')));
$$;
revoke execute on function public._ai_question_hash(text) from public, anon, authenticated, service_role;

-- ============================================================ 2. tables
create table if not exists public.ai_instruction_versions (
  id uuid primary key default gen_random_uuid(),
  assistant_id uuid not null references public.ai_assistants (id) on delete cascade,
  version int check (version is null or version between 1 and 100000),
  status text not null check (status in ('draft', 'published')),
  instructions text not null default '' check (length(instructions) <= 20000),
  note text check (note is null or length(note) <= 300),
  restored_from int check (restored_from is null or restored_from >= 1),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  check ((status = 'draft' and version is null) or (status = 'published' and version is not null)),
  unique (assistant_id, version),
  unique (id, assistant_id)
);
create unique index if not exists ai_instruction_versions_one_draft on public.ai_instruction_versions (assistant_id) where status = 'draft';

alter table public.ai_assistants add column if not exists published_instruction_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ai_assistants_published_instruction_fk') then
    -- composite FK: the pointer can only reference a version OF THIS assistant; deleting the version clears only the pointer
    alter table public.ai_assistants add constraint ai_assistants_published_instruction_fk
      foreign key (published_instruction_id, id) references public.ai_instruction_versions (id, assistant_id)
      on delete set null (published_instruction_id);
  end if;
end $$;

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  assistant_id uuid references public.ai_assistants (id) on delete set null,
  course_id text not null references public.courses (id) on update cascade on delete restrict,
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null default 'learner' check (mode in ('learner', 'playground')),
  title text check (title is null or length(title) <= 120),
  status text not null default 'open' check (status in ('open', 'archived')),
  message_count int not null default 0 check (message_count >= 0),
  rating_up int not null default 0 check (rating_up >= 0),
  rating_down int not null default 0 check (rating_down >= 0),
  last_answer_status text check (last_answer_status is null or last_answer_status in ('answered', 'no_source', 'refused', 'error', 'filtered')),
  started_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index if not exists ai_conversations_user_idx on public.ai_conversations (user_id, course_id, last_at desc);
create index if not exists ai_conversations_last_idx on public.ai_conversations (last_at desc, id desc);
create index if not exists ai_conversations_assistant_idx on public.ai_conversations (assistant_id, last_at desc);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,   -- owner of the conversation (RLS)
  role text not null check (role in ('user', 'assistant')),
  content text not null check (length(content) <= 20000),
  model text check (model is null or model ~ '^[A-Za-z0-9._:-]{1,80}$'),
  input_tokens int check (input_tokens is null or input_tokens between 0 and 100000000),
  output_tokens int check (output_tokens is null or output_tokens between 0 and 100000000),
  latency_ms int check (latency_ms is null or latency_ms between 0 and 600000),
  answer_status text check (answer_status is null or answer_status in ('answered', 'no_source', 'refused', 'error', 'filtered')),
  error_code text check (error_code is null or error_code ~ '^[a-z][a-z0-9_]{1,39}$'),
  retrieved_count int check (retrieved_count is null or retrieved_count between 0 and 100),
  instruction_version int,
  created_at timestamptz not null default now(),
  check ((role = 'user') = (answer_status is null))
);
create index if not exists ai_messages_conv_idx on public.ai_messages (conversation_id, created_at);
create index if not exists ai_messages_user_idx on public.ai_messages (user_id, created_at desc) where role = 'user';

create table if not exists public.ai_message_sources (
  id bigint generated always as identity primary key,
  message_id uuid not null references public.ai_messages (id) on delete cascade,
  n smallint not null check (n between 1 and 50),
  chunk_id bigint references public.ai_knowledge_chunks (id) on delete set null,
  source_id uuid references public.ai_knowledge_sources (id) on delete set null,
  title text check (title is null or length(title) <= 300),
  page int,
  lecture text check (lecture is null or length(lecture) <= 300),
  score numeric(10, 6),
  similarity numeric(6, 4),
  unique (message_id, n)
);
create index if not exists ai_message_sources_msg_idx on public.ai_message_sources (message_id);

create table if not exists public.ai_feedback (
  id bigint generated always as identity primary key,
  message_id uuid not null references public.ai_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating text not null check (rating in ('up', 'down')),
  reason text check (reason is null or length(reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (message_id, user_id)
);

create table if not exists public.ai_unanswered_questions (
  id bigint generated always as identity primary key,
  assistant_id uuid references public.ai_assistants (id) on delete set null,
  course_id text not null references public.courses (id) on update cascade on delete cascade,
  question_text text not null check (length(question_text) between 1 and 500),
  question_hash text not null check (question_hash ~ '^[0-9a-f]{32}$'),
  reason text not null check (reason in ('no_source', 'low_confidence', 'negative_feedback', 'refused')),
  count int not null default 1 check (count >= 1),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'reviewed')),
  unique (course_id, question_hash, reason)
);
create index if not exists ai_unanswered_course_idx on public.ai_unanswered_questions (course_id, last_seen desc);

-- RLS + privileges
do $$
declare t text;
begin
  foreach t in array array['ai_instruction_versions', 'ai_conversations', 'ai_messages', 'ai_message_sources', 'ai_feedback', 'ai_unanswered_questions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  foreach t in array array['ai_conversations', 'ai_messages', 'ai_message_sources', 'ai_feedback'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_own_read', t);
  end loop;
end $$;
create policy ai_conversations_own_read on public.ai_conversations for select to authenticated using (user_id = (select auth.uid()));
create policy ai_messages_own_read on public.ai_messages for select to authenticated using (user_id = (select auth.uid()));
create policy ai_feedback_own_read on public.ai_feedback for select to authenticated using (user_id = (select auth.uid()));
create policy ai_message_sources_own_read on public.ai_message_sources for select to authenticated
  using (exists (select 1 from public.ai_messages m where m.id = message_id and m.user_id = (select auth.uid())));

-- seed: legacy ai_assistants.instructions (phase 1 editor) become the DRAFT of each assistant (never published automatically)
insert into public.ai_instruction_versions (assistant_id, status, instructions, note, created_by, updated_by)
select a.id, 'draft', a.instructions, 'imported from the assistant form (phase 1)', a.updated_by, a.updated_by
  from public.ai_assistants a
 where nullif(btrim(coalesce(a.instructions, '')), '') is not null
   and not exists (select 1 from public.ai_instruction_versions v where v.assistant_id = a.id);

-- ============================================================ 3. access + limits (service role)
-- Who may chat with which assistant. Returns {allowed, reason, admin, assistant_id, course_id}.
--   reason: ok | no_user | account_inactive | not_subscribed | assistant_unavailable | assistant_mismatch
-- p_assistant given  -> that assistant (must belong to p_course when p_course is given); admins: any status.
-- p_assistant absent -> the ACTIVE assistant of p_course.
-- Learners additionally need: account active, active subscription (scope full|exams) to the course, assistant active,
-- published instructions, provider enabled, course not archived.
create or replace function public._ai_chat_access(p_user uuid, p_course text default null, p_assistant uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare pr public.profiles; a public.ai_assistants; v_admin boolean; v_course text := nullif(btrim(coalesce(p_course, '')), ''); v_sub boolean;
  deny constant jsonb := jsonb_build_object('allowed', false);
begin
  if p_user is null then return deny || jsonb_build_object('reason', 'no_user'); end if;
  select * into pr from public.profiles where id = p_user;
  if pr.id is null then return deny || jsonb_build_object('reason', 'no_user'); end if;
  v_admin := pr.role = 'admin';
  if p_assistant is not null then
    select * into a from public.ai_assistants where id = p_assistant;
    if a.id is not null and v_course is not null and a.course_id <> v_course then
      return deny || jsonb_build_object('reason', 'assistant_mismatch');
    end if;
  elsif v_course is not null then
    select * into a from public.ai_assistants where course_id = v_course and status = 'active';
  end if;
  v_course := coalesce(a.course_id, v_course);

  if v_admin then
    if a.id is null then return deny || jsonb_build_object('reason', 'assistant_unavailable', 'admin', true, 'course_id', v_course); end if;
    return jsonb_build_object('allowed', true, 'reason', 'ok', 'admin', true, 'assistant_id', a.id, 'course_id', a.course_id);
  end if;

  -- learners: account -> subscription -> assistant (a non-subscriber learns nothing about the assistant)
  if pr.status is distinct from 'active' then return deny || jsonb_build_object('reason', 'account_inactive'); end if;
  if v_course is null then return deny || jsonb_build_object('reason', 'not_subscribed'); end if;
  select exists (select 1 from public.subscriptions s
                  where s.user_id = p_user and s.program_id = v_course and s.status = 'active' and s.scope in ('full', 'exams')
                    and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now())) into v_sub;
  if not v_sub then return deny || jsonb_build_object('reason', 'not_subscribed'); end if;
  if a.id is null or a.status <> 'active' or a.published_instruction_id is null
     or not exists (select 1 from public.ai_provider_configs c where c.provider = a.provider and c.enabled and c.supported)
     or exists (select 1 from public.courses c where c.id = a.course_id and c.archived_at is not null) then
    return deny || jsonb_build_object('reason', 'assistant_unavailable');
  end if;
  return jsonb_build_object('allowed', true, 'reason', 'ok', 'admin', false, 'assistant_id', a.id, 'course_id', a.course_id);
end $$;
revoke execute on function public._ai_chat_access(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public._ai_chat_access(uuid, text, uuid) to service_role;

-- Limits for one new user message. Returns {ok, code?, retry_after?, used_minute, used_day, daily_limit, max_output_tokens}.
-- Per user: 6 messages / minute (admins 15), daily = assistant.max_messages_per_user_day (rolling 24 h; default 200; admins
-- in playground are exempt from the daily cap). Per assistant: monthly_token_budget, monthly_cost_limit_usd (calendar month,
-- chat usage). Per provider: limits.requests_per_minute / daily_requests (all chat calls); monthly_budget_usd only when > 0.
create or replace function public._ai_chat_limits(p_user uuid, p_assistant uuid, p_mode text default 'learner')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.ai_assistants; c public.ai_provider_configs; v_admin boolean; per_min int; v_min int; v_day int; v_daily int;
  v_tok bigint; v_cost numeric; v_prov_min int; v_prov_day int; v_prov_cost numeric; lim jsonb;
begin
  select * into a from public.ai_assistants where id = p_assistant;
  if a.id is null then return jsonb_build_object('ok', false, 'code', 'assistant_unavailable'); end if;
  select * into c from public.ai_provider_configs where provider = a.provider;
  v_admin := exists (select 1 from public.profiles where id = p_user and role = 'admin');
  per_min := case when v_admin then 15 else 6 end;
  v_daily := coalesce(a.max_messages_per_user_day, 200);
  select count(*) filter (where m.created_at > now() - interval '1 minute'), count(*) filter (where m.created_at > now() - interval '24 hours')
    into v_min, v_day
    from public.ai_messages m where m.user_id = p_user and m.role = 'user' and m.created_at > now() - interval '24 hours';
  lim := jsonb_build_object('used_minute', v_min, 'used_day', v_day, 'daily_limit', v_daily, 'per_minute', per_min,
                            'max_output_tokens', coalesce(a.max_output_tokens, (c.generation ->> 'max_output_tokens')::int, 1024));
  if v_min >= per_min then return lim || jsonb_build_object('ok', false, 'code', 'rate_limited', 'scope', 'minute', 'retry_after', 60); end if;
  if not (v_admin and p_mode = 'playground') and v_day >= v_daily then
    return lim || jsonb_build_object('ok', false, 'code', 'rate_limited', 'scope', 'day', 'retry_after', 3600);
  end if;
  if a.monthly_token_budget is not null or a.monthly_cost_limit_usd is not null then
    select coalesce(sum(coalesce(input_tokens, 0) + coalesce(output_tokens, 0)), 0), coalesce(sum(cost), 0) into v_tok, v_cost
      from public.ai_usage_logs where assistant_id = a.id and kind = 'chat' and created_at >= date_trunc('month', now());
    if a.monthly_token_budget is not null and v_tok >= a.monthly_token_budget then
      return lim || jsonb_build_object('ok', false, 'code', 'budget_exceeded', 'scope', 'assistant_tokens');
    end if;
    if a.monthly_cost_limit_usd is not null and v_cost >= a.monthly_cost_limit_usd then
      return lim || jsonb_build_object('ok', false, 'code', 'budget_exceeded', 'scope', 'assistant_cost');
    end if;
  end if;
  if c.limits ? 'requests_per_minute' or c.limits ? 'daily_requests' then
    select count(*) filter (where created_at > now() - interval '1 minute'), count(*) into v_prov_min, v_prov_day
      from public.ai_usage_logs where provider = c.provider and kind = 'chat' and created_at > now() - interval '24 hours';
    if (c.limits ->> 'requests_per_minute')::int is not null and v_prov_min >= (c.limits ->> 'requests_per_minute')::int then
      return lim || jsonb_build_object('ok', false, 'code', 'rate_limited', 'scope', 'provider_minute', 'retry_after', 60);
    end if;
    if (c.limits ->> 'daily_requests')::int is not null and v_prov_day >= (c.limits ->> 'daily_requests')::int then
      return lim || jsonb_build_object('ok', false, 'code', 'rate_limited', 'scope', 'provider_day', 'retry_after', 3600);
    end if;
  end if;
  if coalesce((c.limits ->> 'monthly_budget_usd')::numeric, 0) > 0 then
    select coalesce(sum(cost), 0) into v_prov_cost from public.ai_usage_logs where provider = c.provider and created_at >= date_trunc('month', now());
    if v_prov_cost >= (c.limits ->> 'monthly_budget_usd')::numeric then
      return lim || jsonb_build_object('ok', false, 'code', 'budget_exceeded', 'scope', 'provider_cost');
    end if;
  end if;
  return lim || jsonb_build_object('ok', true);
end $$;
revoke execute on function public._ai_chat_limits(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public._ai_chat_limits(uuid, uuid, text) to service_role;

-- Everything the chat function needs for one turn, scoped to ONE assistant (and therefore one course):
-- assistant row (no other course), settings, instructions (published; or draft / none for p_source in playground),
-- provider runtime (generation, chat models, embedding model), limits, and the last 6 answered turns of the conversation
-- (only when it belongs to this user, this assistant and this mode). {ok:false, code} on any mismatch.
create or replace function public._ai_chat_context(p_assistant uuid, p_user uuid, p_conversation uuid default null,
  p_mode text default 'learner', p_source text default 'published')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.ai_assistants; c public.ai_provider_configs; v public.ai_instruction_versions; cv public.ai_conversations; hist jsonb := '[]'::jsonb;
begin
  if p_mode not in ('learner', 'playground') then return jsonb_build_object('ok', false, 'code', 'invalid_mode'); end if;
  if p_source not in ('published', 'draft') then return jsonb_build_object('ok', false, 'code', 'invalid_source'); end if;
  if p_mode = 'learner' and p_source <> 'published' then return jsonb_build_object('ok', false, 'code', 'invalid_source'); end if;
  select * into a from public.ai_assistants where id = p_assistant;
  if a.id is null then return jsonb_build_object('ok', false, 'code', 'assistant_unavailable'); end if;
  select * into c from public.ai_provider_configs where provider = a.provider;
  if p_conversation is not null then
    select * into cv from public.ai_conversations
     where id = p_conversation and user_id = p_user and assistant_id = a.id and course_id = a.course_id and mode = p_mode;
    if cv.id is null then return jsonb_build_object('ok', false, 'code', 'conversation_not_found'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('role', h.role, 'content', h.content) order by h.created_at, h.id), '[]'::jsonb) into hist
      from (select m.* from public.ai_messages m
             where m.conversation_id = cv.id and (m.role = 'user' or m.answer_status = 'answered')
             order by m.created_at desc, m.id desc limit 6) h;
  end if;
  if p_source = 'draft' then
    select * into v from public.ai_instruction_versions where assistant_id = a.id and status = 'draft';
  end if;
  if v.id is null then
    select * into v from public.ai_instruction_versions where id = a.published_instruction_id and assistant_id = a.id;
  end if;
  return jsonb_build_object('ok', true,
    'assistant', jsonb_build_object('id', a.id, 'course_id', a.course_id, 'name', a.name, 'status', a.status, 'language', a.language,
                   'teaching_style', a.teaching_style, 'provider', a.provider, 'model', a.model, 'max_output_tokens', a.max_output_tokens),
    'course', (select jsonb_build_object('id', co.id, 'title_ar', co.title_ar, 'title_en', co.title_en) from public.courses co where co.id = a.course_id),
    'settings', coalesce((select s.config from public.ai_assistant_settings s where s.assistant_id = a.id), '{}'::jsonb),
    'instructions', case when v.id is null then jsonb_build_object('kind', 'none', 'text', '', 'version', null)
                         else jsonb_build_object('kind', v.status, 'text', v.instructions, 'version', v.version, 'id', v.id) end,
    'provider', jsonb_build_object('provider', c.provider, 'enabled', c.enabled, 'supported', c.supported, 'generation', c.generation,
                   'chat_models', coalesce((select jsonb_agg(m ->> 'id') from jsonb_array_elements(c.models) m where (m ->> 'chat')::boolean), '[]'::jsonb),
                   'embedding_model', public._ai_kb_embed_model()),
    'conversation', case when cv.id is null then null else jsonb_build_object('id', cv.id, 'message_count', cv.message_count) end,
    'history', hist);
end $$;
revoke execute on function public._ai_chat_context(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public._ai_chat_context(uuid, uuid, uuid, text, text) to service_role;

-- Starts one turn atomically (per-user advisory lock, so parallel requests cannot bypass the limits): limits check,
-- conversation create-or-validate, store the (sanitized, <= 2000 chars) user message. {ok, conversation_id, message_id}
-- or {ok:false, code: rate_limited|budget_exceeded|conversation_not_found|invalid_message|assistant_unavailable, ...}.
create or replace function public._ai_chat_begin(p_user uuid, p_assistant uuid, p_conversation uuid, p_mode text, p_message text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.ai_assistants; cv public.ai_conversations; lim jsonb; v_msg text; v_id uuid;
begin
  if p_mode not in ('learner', 'playground') then return jsonb_build_object('ok', false, 'code', 'invalid_mode'); end if;
  v_msg := btrim(public._ai_redact(p_message, 2000));
  if length(v_msg) < 1 or length(btrim(coalesce(p_message, ''))) > 2000 then return jsonb_build_object('ok', false, 'code', 'invalid_message'); end if;
  select * into a from public.ai_assistants where id = p_assistant;
  if a.id is null then return jsonb_build_object('ok', false, 'code', 'assistant_unavailable'); end if;
  perform pg_advisory_xact_lock(hashtext('ai_chat_user:' || p_user::text));
  lim := public._ai_chat_limits(p_user, p_assistant, p_mode);
  if not (lim ->> 'ok')::boolean then return lim; end if;
  if p_conversation is null then
    insert into public.ai_conversations (assistant_id, course_id, user_id, mode, title)
    values (a.id, a.course_id, p_user, p_mode, left(regexp_replace(v_msg, '\s+', ' ', 'g'), 80))
    returning * into cv;
  else
    select * into cv from public.ai_conversations
     where id = p_conversation and user_id = p_user and assistant_id = a.id and course_id = a.course_id and mode = p_mode for update;
    if cv.id is null then return jsonb_build_object('ok', false, 'code', 'conversation_not_found'); end if;
  end if;
  insert into public.ai_messages (conversation_id, user_id, role, content) values (cv.id, p_user, 'user', v_msg) returning id into v_id;
  update public.ai_conversations set message_count = message_count + 1, last_at = now(), status = 'open' where id = cv.id;
  return jsonb_build_object('ok', true, 'conversation_id', cv.id, 'message_id', v_id, 'new_conversation', p_conversation is null,
                            'limits', lim - 'ok');
end $$;
revoke execute on function public._ai_chat_begin(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public._ai_chat_begin(uuid, uuid, uuid, text, text) to service_role;

-- Upsert one unanswered-question row (learner questions only; text trimmed to 500, grouped by normalized hash per course).
create or replace function public._ai_unanswered_add(p_assistant uuid, p_course text, p_question text, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare q text := left(btrim(regexp_replace(public._ai_redact(p_question, 2000), '\s+', ' ', 'g')), 500);
begin
  if q = '' or p_reason not in ('no_source', 'low_confidence', 'negative_feedback', 'refused') then return; end if;
  if not exists (select 1 from public.courses where id = p_course) then return; end if;
  insert into public.ai_unanswered_questions (assistant_id, course_id, question_text, question_hash, reason)
  values (case when exists (select 1 from public.ai_assistants where id = p_assistant and course_id = p_course) then p_assistant end,
          p_course, q, public._ai_question_hash(q), p_reason)
  on conflict (course_id, question_hash, reason) do update
    set count = public.ai_unanswered_questions.count + 1, last_seen = now(),
        assistant_id = coalesce(excluded.assistant_id, public.ai_unanswered_questions.assistant_id),
        status = 'new';
end $$;
revoke execute on function public._ai_unanswered_add(uuid, text, text, text) from public, anon, authenticated, service_role;

-- Stores the assistant turn of a begun conversation: message (sanitized), cited sources (only chunks/sources of the
-- conversation's own course are kept), real token usage via _ai_log_usage (kind chat), unanswered rows (learner mode),
-- system log on errors. p: {conversation_id, user_message_id, user_id, answer, model, input_tokens, output_tokens, latency_ms,
-- answer_status, error_code, retrieved_count, instruction_version, sources:[{n, chunk_id, source_id, title, page, lecture,
-- score, similarity}], unanswered_reason?, provider_called (bool), provider_ok (bool), error_message?}
create or replace function public._ai_chat_record(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare cv public.ai_conversations; um public.ai_messages; v_id uuid; v_status text := p ->> 'answer_status'; s jsonb; v_usage jsonb;
  v_err text := case when (p ->> 'error_code') ~ '^[a-z][a-z0-9_]{1,39}$' then p ->> 'error_code' end; v_model text; v_n int := 0;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid input' using errcode = '22023'; end if;
  if v_status is null or v_status not in ('answered', 'no_source', 'refused', 'error', 'filtered') then raise exception 'invalid answer_status' using errcode = '22023'; end if;
  select * into cv from public.ai_conversations where id = (p ->> 'conversation_id')::uuid and user_id = (p ->> 'user_id')::uuid for update;
  if cv.id is null then raise exception 'conversation not found' using errcode = 'P0002'; end if;
  select * into um from public.ai_messages where id = (p ->> 'user_message_id')::uuid and conversation_id = cv.id and role = 'user';
  if um.id is null then raise exception 'user message not found' using errcode = 'P0002'; end if;
  v_model := case when (p ->> 'model') ~ '^[A-Za-z0-9._:-]{1,80}$' then p ->> 'model' end;
  insert into public.ai_messages (conversation_id, user_id, role, content, model, input_tokens, output_tokens, latency_ms, answer_status,
                                  error_code, retrieved_count, instruction_version)
  values (cv.id, cv.user_id, 'assistant', public._ai_redact(coalesce(p ->> 'answer', ''), 20000), v_model,
          case when jsonb_typeof(p -> 'input_tokens') = 'number' then greatest(0, (p ->> 'input_tokens')::numeric)::int end,
          case when jsonb_typeof(p -> 'output_tokens') = 'number' then greatest(0, (p ->> 'output_tokens')::numeric)::int end,
          case when jsonb_typeof(p -> 'latency_ms') = 'number' then least(600000, greatest(0, (p ->> 'latency_ms')::numeric))::int end,
          v_status, v_err,
          case when jsonb_typeof(p -> 'retrieved_count') = 'number' then least(100, greatest(0, (p ->> 'retrieved_count')::numeric))::int end,
          case when jsonb_typeof(p -> 'instruction_version') = 'number' then (p ->> 'instruction_version')::int end)
  returning id into v_id;

  if jsonb_typeof(p -> 'sources') = 'array' then
    for s in select x.value from jsonb_array_elements(p -> 'sources') x limit 20 loop
      continue when jsonb_typeof(s -> 'n') <> 'number' or (s ->> 'n')::numeric not between 1 and 50;
      -- isolation: only chunks / sources of THIS conversation's course are stored
      continue when (s ->> 'chunk_id') is not null and not exists (select 1 from public.ai_knowledge_chunks k where k.id::text = s ->> 'chunk_id' and k.course_id = cv.course_id);
      continue when (s ->> 'source_id') is not null and not exists (select 1 from public.ai_knowledge_sources k where k.id::text = s ->> 'source_id' and k.course_id = cv.course_id);
      insert into public.ai_message_sources (message_id, n, chunk_id, source_id, title, page, lecture, score, similarity)
      values (v_id, (s ->> 'n')::int, (s ->> 'chunk_id')::bigint, (s ->> 'source_id')::uuid, left(public._ai_redact(s ->> 'title', 300), 300),
              case when jsonb_typeof(s -> 'page') = 'number' then (s ->> 'page')::int end, left(public._ai_redact(s ->> 'lecture', 300), 300),
              case when jsonb_typeof(s -> 'score') = 'number' then round((s ->> 'score')::numeric, 6) end,
              case when jsonb_typeof(s -> 'similarity') = 'number' then round((s ->> 'similarity')::numeric, 4) end)
      on conflict (message_id, n) do nothing;
      v_n := v_n + 1;
    end loop;
  end if;

  update public.ai_conversations set message_count = message_count + 1, last_at = now(), last_answer_status = v_status where id = cv.id;

  if coalesce((p ->> 'provider_called')::boolean, false) then
    v_usage := public._ai_log_usage(jsonb_build_object('provider', coalesce(p ->> 'provider', 'google'), 'model', v_model, 'kind', 'chat',
      'ok', coalesce((p ->> 'provider_ok')::boolean, false), 'input_tokens', p -> 'input_tokens', 'output_tokens', p -> 'output_tokens',
      'latency_ms', p -> 'latency_ms', 'error_code', v_err, 'assistant_id', cv.assistant_id, 'course_id', cv.course_id, 'user_id', cv.user_id));
  end if;

  if cv.mode = 'learner' and (p ->> 'unanswered_reason') in ('no_source', 'low_confidence', 'refused') then
    perform public._ai_unanswered_add(cv.assistant_id, cv.course_id, um.content, p ->> 'unanswered_reason');
  end if;

  if v_status = 'error' then
    perform public._ai_system_log('warn', 'ai-chat', 'chat_failed', coalesce(p ->> 'error_message', v_err, 'chat failed'),
      jsonb_build_object('error_code', v_err, 'mode', cv.mode, 'model', v_model), cv.assistant_id, cv.course_id);
  elsif v_status = 'filtered' then
    perform public._ai_system_log('info', 'ai-chat', 'answer_filtered', 'the provider blocked or returned no answer',
      jsonb_build_object('error_code', v_err, 'mode', cv.mode, 'model', v_model), cv.assistant_id, cv.course_id);
  end if;
  return jsonb_build_object('ok', true, 'message_id', v_id, 'sources_stored', v_n, 'usage', v_usage);
end $$;
revoke execute on function public._ai_chat_record(jsonb) from public, anon, authenticated;
grant execute on function public._ai_chat_record(jsonb) to service_role;

-- ============================================================ 4. learner RPCs (authenticated; own data only)
-- Whether the signed-in user can use the course assistant (same server-side check as the chat function).
create or replace function public.ai_course_assistant_status(p_course text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare acc jsonb; a public.ai_assistants; s jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('available', false, 'reason', 'no_user'); end if;
  acc := public._ai_chat_access(auth.uid(), p_course, null);
  if not (acc ->> 'allowed')::boolean then return jsonb_build_object('available', false, 'reason', acc ->> 'reason'); end if;
  select * into a from public.ai_assistants where id = (acc ->> 'assistant_id')::uuid;
  -- the learner card follows the learner rules (active + published) even for admins; admins test drafts in the playground
  if a.status <> 'active' or a.published_instruction_id is null then return jsonb_build_object('available', false, 'reason', 'assistant_unavailable'); end if;
  select config into s from public.ai_assistant_settings where assistant_id = a.id;
  return jsonb_build_object('available', true, 'assistant_id', a.id, 'course_id', a.course_id, 'name', a.name,
    'welcome_message', a.welcome_message, 'language', a.language, 'avatar', null,
    'show_sources', coalesce((s ->> 'show_sources')::boolean, true), 'format', coalesce(s ->> 'format', 'markdown'),
    'max_chars', 2000, 'daily_limit', coalesce(a.max_messages_per_user_day, 200));
end $$;
revoke execute on function public.ai_course_assistant_status(text) from public, anon, service_role;
grant execute on function public.ai_course_assistant_status(text) to authenticated;

create or replace function public.ai_my_conversations(p_course text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'message_count', c.message_count,
           'started_at', c.started_at, 'last_at', c.last_at) order by c.last_at desc), '[]'::jsonb)
    from (select * from public.ai_conversations
           where user_id = auth.uid() and course_id = p_course and mode = 'learner' and status = 'open'
           order by last_at desc limit 30) c;
$$;
revoke execute on function public.ai_my_conversations(text) from public, anon, service_role;
grant execute on function public.ai_my_conversations(text) to authenticated;

create or replace function public.ai_conversation_messages(p_conversation uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare cv public.ai_conversations; v_show boolean;
begin
  select * into cv from public.ai_conversations where id = p_conversation and user_id = auth.uid();
  if cv.id is null then raise exception 'conversation not found' using errcode = 'P0002'; end if;
  select coalesce((s.config ->> 'show_sources')::boolean, true) into v_show from public.ai_assistant_settings s where s.assistant_id = cv.assistant_id;
  v_show := coalesce(v_show, true) or cv.mode = 'playground';
  return jsonb_build_object('id', cv.id, 'course_id', cv.course_id, 'title', cv.title, 'mode', cv.mode,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'role', m.role, 'content', m.content, 'answer_status', m.answer_status,
        'created_at', m.created_at,
        'sources', case when v_show and m.role = 'assistant' then coalesce((select jsonb_agg(jsonb_build_object('n', x.n, 'title', x.title, 'page', x.page, 'lecture', x.lecture) order by x.n)
                     from public.ai_message_sources x where x.message_id = m.id), '[]'::jsonb) else '[]'::jsonb end,
        'my_rating', (select f.rating from public.ai_feedback f where f.message_id = m.id and f.user_id = auth.uid()))
        order by m.created_at, m.role desc) from public.ai_messages m where m.conversation_id = cv.id), '[]'::jsonb));
end $$;
revoke execute on function public.ai_conversation_messages(uuid) from public, anon, service_role;
grant execute on function public.ai_conversation_messages(uuid) to authenticated;

-- Rating of one assistant answer of the caller's OWN conversation (one per user + message; a change updates it).
-- A (new) negative rating also records the question as unanswered (reason negative_feedback).
create or replace function public.ai_feedback_submit(p_message uuid, p_rating text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); m public.ai_messages; cv public.ai_conversations; v_old text; v_reason text; q text;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_rating is null or p_rating not in ('up', 'down') then raise exception 'invalid input: rating must be up or down' using errcode = '22023'; end if;
  v_reason := nullif(btrim(regexp_replace(public._ai_redact(p_reason, 1000), '\s+', ' ', 'g')), '');
  if length(coalesce(v_reason, '')) > 300 then raise exception 'invalid input: reason <= 300 characters' using errcode = '22023'; end if;
  select * into m from public.ai_messages where id = p_message and user_id = uid and role = 'assistant';
  if m.id is null then raise exception 'message not found' using errcode = 'P0002'; end if;
  select * into cv from public.ai_conversations where id = m.conversation_id for update;
  select rating into v_old from public.ai_feedback where message_id = m.id and user_id = uid;
  insert into public.ai_feedback (message_id, user_id, rating, reason) values (m.id, uid, p_rating, v_reason)
  on conflict (message_id, user_id) do update set rating = excluded.rating, reason = excluded.reason, updated_at = now();
  update public.ai_conversations c set
    rating_up = (select count(*) from public.ai_feedback f join public.ai_messages mm on mm.id = f.message_id where mm.conversation_id = c.id and f.rating = 'up'),
    rating_down = (select count(*) from public.ai_feedback f join public.ai_messages mm on mm.id = f.message_id where mm.conversation_id = c.id and f.rating = 'down')
   where c.id = cv.id;
  if p_rating = 'down' and v_old is distinct from 'down' and cv.mode = 'learner' then
    select content into q from public.ai_messages u where u.conversation_id = cv.id and u.role = 'user' and u.created_at <= m.created_at
     order by u.created_at desc limit 1;
    perform public._ai_unanswered_add(cv.assistant_id, cv.course_id, q, 'negative_feedback');
  end if;
  return jsonb_build_object('ok', true, 'message_id', m.id, 'rating', p_rating);
end $$;
revoke execute on function public.ai_feedback_submit(uuid, text, text) from public, anon, service_role;
grant execute on function public.ai_feedback_submit(uuid, text, text) to authenticated;

-- ============================================================ 5. admin RPCs: instructions (audited)
create or replace function public.ai_instructions_get(p_assistant uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.ai_assistants; d public.ai_instruction_versions; pv public.ai_instruction_versions;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from public.ai_assistants where id = p_assistant;
  if a.id is null then raise exception 'assistant not found' using errcode = 'P0002'; end if;
  select * into d from public.ai_instruction_versions where assistant_id = a.id and status = 'draft';
  select * into pv from public.ai_instruction_versions where id = a.published_instruction_id;
  return jsonb_build_object('assistant', jsonb_build_object('id', a.id, 'name', a.name, 'course_id', a.course_id, 'status', a.status,
             'teaching_style', a.teaching_style, 'language', a.language),
    'draft', case when d.id is null then null else jsonb_build_object('id', d.id, 'text', d.instructions, 'note', d.note, 'updated_at', d.updated_at,
             'updated_by', (select coalesce(full_name, email) from public.profiles where id = d.updated_by)) end,
    'published', case when pv.id is null then null else jsonb_build_object('id', pv.id, 'version', pv.version, 'text', pv.instructions, 'note', pv.note,
             'created_at', pv.created_at, 'created_by', (select coalesce(full_name, email) from public.profiles where id = pv.created_by)) end,
    'versions', (select count(*) from public.ai_instruction_versions where assistant_id = a.id and status = 'published'),
    'draft_differs', d.id is not null and d.instructions is distinct from pv.instructions);
end $$;
revoke execute on function public.ai_instructions_get(uuid) from public, anon, service_role;
grant execute on function public.ai_instructions_get(uuid) to authenticated;

create or replace function public.ai_instructions_save_draft(p_assistant uuid, p_text text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); a public.ai_assistants; d public.ai_instruction_versions; v_text text := btrim(coalesce(p_text, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), ''); old_len int; old_md5 text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(v_text) > 20000 then raise exception 'invalid input: instructions <= 20000 characters' using errcode = '22023'; end if;
  if v_text ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then raise exception 'invalid input: control characters' using errcode = '22023'; end if;
  if length(coalesce(v_note, '')) > 300 then raise exception 'invalid input: note <= 300 characters' using errcode = '22023'; end if;
  select * into a from public.ai_assistants where id = p_assistant for update;
  if a.id is null then raise exception 'assistant not found' using errcode = 'P0002'; end if;
  select * into d from public.ai_instruction_versions where assistant_id = a.id and status = 'draft' for update;
  old_len := length(d.instructions); old_md5 := md5(d.instructions);
  if d.id is null then
    insert into public.ai_instruction_versions (assistant_id, status, instructions, note, created_by, updated_by)
    values (a.id, 'draft', v_text, v_note, uid, uid) returning * into d;
  else
    update public.ai_instruction_versions set instructions = v_text, note = v_note, updated_by = uid, updated_at = now() where id = d.id returning * into d;
  end if;
  perform public._audit('ai_instructions_draft_save', 'system', 'ai_assistant', a.id::text, a.name,
    jsonb_build_object('course_id', a.course_id, 'note', v_note),
    case when old_len is null then null else jsonb_build_object('length', old_len, 'md5', old_md5) end,
    jsonb_build_object('length', length(v_text), 'md5', md5(v_text)));
  return jsonb_build_object('ok', true, 'id', d.id, 'updated_at', d.updated_at, 'length', length(v_text));
end $$;
revoke execute on function public.ai_instructions_save_draft(uuid, text, text) from public, anon, service_role;
grant execute on function public.ai_instructions_save_draft(uuid, text, text) to authenticated;

-- Publishes the current draft as a NEW immutable version (n+1), points the assistant at it (learners use it from now on)
-- and removes the draft. Keeps the legacy ai_assistants.instructions column in sync (admin form length display).
create or replace function public.ai_instructions_publish(p_assistant uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); a public.ai_assistants; d public.ai_instruction_versions; n public.ai_instruction_versions; v_next int;
  v_note text := nullif(btrim(coalesce(p_note, '')), ''); old_ver int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(coalesce(v_note, '')) > 300 then raise exception 'invalid input: note <= 300 characters' using errcode = '22023'; end if;
  select * into a from public.ai_assistants where id = p_assistant for update;
  if a.id is null then raise exception 'assistant not found' using errcode = 'P0002'; end if;
  select * into d from public.ai_instruction_versions where assistant_id = a.id and status = 'draft' for update;
  if d.id is null then raise exception 'nothing to publish: save a draft first' using errcode = '22023'; end if;
  if length(btrim(d.instructions)) < 1 then raise exception 'invalid input: instructions are empty' using errcode = '22023'; end if;
  select coalesce(max(version), 0) + 1 into v_next from public.ai_instruction_versions where assistant_id = a.id;
  select version into old_ver from public.ai_instruction_versions where id = a.published_instruction_id;
  insert into public.ai_instruction_versions (assistant_id, version, status, instructions, note, created_by, updated_by)
  values (a.id, v_next, 'published', d.instructions, coalesce(v_note, d.note), uid, uid) returning * into n;
  delete from public.ai_instruction_versions where id = d.id;
  update public.ai_assistants set published_instruction_id = n.id, instructions = n.instructions, updated_by = uid, updated_at = now() where id = a.id;
  perform public._audit('ai_instructions_publish', 'system', 'ai_assistant', a.id::text, a.name,
    jsonb_build_object('course_id', a.course_id, 'version', v_next, 'note', n.note),
    jsonb_build_object('version', old_ver), jsonb_build_object('version', v_next, 'length', length(n.instructions), 'md5', md5(n.instructions)));
  perform public._ai_system_log('info', 'admin', 'instructions_published', a.name || ': instructions v' || v_next || ' published', null, a.id, a.course_id);
  return jsonb_build_object('ok', true, 'version', v_next, 'id', n.id);
end $$;
revoke execute on function public.ai_instructions_publish(uuid, text) from public, anon, service_role;
grant execute on function public.ai_instructions_publish(uuid, text) to authenticated;

-- Restore = publish a NEW version that copies an old one (history is never rewritten). The current draft is kept.
create or replace function public.ai_instructions_restore(p_version uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); src public.ai_instruction_versions; a public.ai_assistants; n public.ai_instruction_versions; v_next int; old_ver int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(coalesce(p_note, '')) > 300 then raise exception 'invalid input: note <= 300 characters' using errcode = '22023'; end if;
  select * into src from public.ai_instruction_versions where id = p_version and status = 'published';
  if src.id is null then raise exception 'version not found' using errcode = 'P0002'; end if;
  select * into a from public.ai_assistants where id = src.assistant_id for update;
  select coalesce(max(version), 0) + 1 into v_next from public.ai_instruction_versions where assistant_id = a.id;
  select version into old_ver from public.ai_instruction_versions where id = a.published_instruction_id;
  insert into public.ai_instruction_versions (assistant_id, version, status, instructions, note, restored_from, created_by, updated_by)
  values (a.id, v_next, 'published', src.instructions, coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'restored from v' || src.version), src.version, uid, uid)
  returning * into n;
  update public.ai_assistants set published_instruction_id = n.id, instructions = n.instructions, updated_by = uid, updated_at = now() where id = a.id;
  perform public._audit('ai_instructions_restore', 'system', 'ai_assistant', a.id::text, a.name,
    jsonb_build_object('course_id', a.course_id, 'restored_from', src.version, 'version', v_next),
    jsonb_build_object('version', old_ver), jsonb_build_object('version', v_next, 'md5', md5(n.instructions)));
  return jsonb_build_object('ok', true, 'version', v_next, 'id', n.id, 'restored_from', src.version);
end $$;
revoke execute on function public.ai_instructions_restore(uuid, text) from public, anon, service_role;
grant execute on function public.ai_instructions_restore(uuid, text) to authenticated;

create or replace function public.ai_instructions_versions_list(p_assistant uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'note', v.note, 'restored_from', v.restored_from,
           'text', v.instructions, 'length', length(v.instructions), 'created_at', v.created_at,
           'created_by', (select coalesce(full_name, email) from public.profiles where id = v.created_by),
           'current', v.id = a.published_instruction_id) order by v.version desc)
      from public.ai_instruction_versions v join public.ai_assistants a on a.id = v.assistant_id
     where v.assistant_id = p_assistant and v.status = 'published'), '[]'::jsonb);
end $$;
revoke execute on function public.ai_instructions_versions_list(uuid) from public, anon, service_role;
grant execute on function public.ai_instructions_versions_list(uuid) to authenticated;

-- ============================================================ 6. admin RPCs: conversations
-- p: {course?, assistant?, user_q? (name/email), keyword? (message text), from?, to?, rating? up|down|none,
--     answer_status?, mode? learner (default) | playground | all, before_at?, before_id?, limit? 1..100 (50)}
-- Keyset paging on (last_at desc, id desc); returns {rows, next:{before_at, before_id}|null}. No message text in the list.
create or replace function public.ai_conversations_admin_list(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int; v_mode text; v_uq text; v_kw text; v_rows jsonb; n int; v_last jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p := coalesce(p, '{}'::jsonb);
  lim := least(greatest(coalesce((p ->> 'limit')::int, 50), 1), 100);
  v_mode := coalesce(nullif(p ->> 'mode', ''), 'learner');
  if v_mode not in ('learner', 'playground', 'all') then raise exception 'invalid input: mode' using errcode = '22023'; end if;
  if (p ->> 'rating') is not null and (p ->> 'rating') not in ('', 'up', 'down', 'none') then raise exception 'invalid input: rating' using errcode = '22023'; end if;
  if nullif(p ->> 'answer_status', '') is not null and (p ->> 'answer_status') not in ('answered', 'no_source', 'refused', 'error', 'filtered') then
    raise exception 'invalid input: answer_status' using errcode = '22023';
  end if;
  v_uq := nullif(btrim(coalesce(p ->> 'user_q', '')), '');
  v_kw := nullif(btrim(coalesce(p ->> 'keyword', '')), '');
  if length(coalesce(v_uq, '')) > 100 or length(coalesce(v_kw, '')) > 100 then raise exception 'invalid input: search <= 100 characters' using errcode = '22023'; end if;
  v_uq := replace(replace(replace(v_uq, '\', '\\'), '%', '\%'), '_', '\_');
  v_kw := replace(replace(replace(v_kw, '\', '\\'), '%', '\%'), '_', '\_');
  with f as (
    select c.* from public.ai_conversations c
      left join public.profiles pr on pr.id = c.user_id
     where (v_mode = 'all' or c.mode = v_mode)
       and (nullif(p ->> 'course', '') is null or c.course_id = p ->> 'course')
       and (nullif(p ->> 'assistant', '') is null or c.assistant_id::text = p ->> 'assistant')
       and (nullif(p ->> 'from', '') is null or c.last_at >= (p ->> 'from')::timestamptz)
       and (nullif(p ->> 'to', '') is null or c.started_at < (p ->> 'to')::timestamptz)
       and (coalesce(p ->> 'rating', '') = '' or (p ->> 'rating' = 'up' and c.rating_up > 0) or (p ->> 'rating' = 'down' and c.rating_down > 0)
            or (p ->> 'rating' = 'none' and c.rating_up = 0 and c.rating_down = 0))
       and (nullif(p ->> 'answer_status', '') is null or exists (select 1 from public.ai_messages m where m.conversation_id = c.id and m.answer_status = p ->> 'answer_status'))
       and (v_uq is null or pr.full_name ilike '%' || v_uq || '%' or pr.email ilike '%' || v_uq || '%')
       and (v_kw is null or c.title ilike '%' || v_kw || '%' or exists (select 1 from public.ai_messages m where m.conversation_id = c.id and m.content ilike '%' || v_kw || '%'))
       and (nullif(p ->> 'before_at', '') is null or (c.last_at, c.id) < ((p ->> 'before_at')::timestamptz, coalesce(nullif(p ->> 'before_id', ''), 'ffffffff-ffff-ffff-ffff-ffffffffffff')::uuid))
     order by c.last_at desc, c.id desc
     limit lim + 1)
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'mode', f.mode, 'status', f.status, 'title', f.title,
           'user_id', f.user_id, 'user_name', pr.full_name, 'user_email', pr.email,
           'course_id', f.course_id, 'course_title_ar', co.title_ar, 'course_title_en', co.title_en,
           'assistant_id', f.assistant_id, 'assistant_name', a.name,
           'started_at', f.started_at, 'last_at', f.last_at, 'message_count', f.message_count,
           'rating_up', f.rating_up, 'rating_down', f.rating_down, 'last_answer_status', f.last_answer_status,
           'avg_latency_ms', (select round(avg(m.latency_ms)) from public.ai_messages m where m.conversation_id = f.id and m.role = 'assistant'),
           'statuses', (select jsonb_object_agg(x.answer_status, x.n) from (select m.answer_status, count(*) n from public.ai_messages m
                          where m.conversation_id = f.id and m.role = 'assistant' group by 1) x))
           order by f.last_at desc, f.id desc), '[]'::jsonb), count(*)
    into v_rows, n
    from f left join public.profiles pr on pr.id = f.user_id
           left join public.courses co on co.id = f.course_id
           left join public.ai_assistants a on a.id = f.assistant_id;
  if n > lim then
    v_rows := (select jsonb_agg(x.value order by x.ordinality) from jsonb_array_elements(v_rows) with ordinality x where x.ordinality <= lim);
    v_last := v_rows -> (lim - 1);
    return jsonb_build_object('rows', v_rows, 'next', jsonb_build_object('before_at', v_last ->> 'last_at', 'before_id', v_last ->> 'id'));
  end if;
  return jsonb_build_object('rows', v_rows, 'next', null);
end $$;
revoke execute on function public.ai_conversations_admin_list(jsonb) from public, anon, service_role;
grant execute on function public.ai_conversations_admin_list(jsonb) to authenticated;

-- Full conversation for an admin. PRIVACY: every call writes an audit row ('ai_conversation_view'); if the audit row
-- cannot be written the conversation is NOT returned.
create or replace function public.ai_conversation_admin_get(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare cv public.ai_conversations; pr public.profiles; v_audit bigint;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into cv from public.ai_conversations where id = p_id;
  if cv.id is null then raise exception 'conversation not found' using errcode = 'P0002'; end if;
  select * into pr from public.profiles where id = cv.user_id;
  v_audit := public._audit('ai_conversation_view', 'system', 'ai_conversation', cv.id::text, left(coalesce(pr.full_name, pr.email, cv.user_id::text), 200),
    jsonb_build_object('course_id', cv.course_id, 'assistant_id', cv.assistant_id, 'learner_id', cv.user_id, 'mode', cv.mode, 'messages', cv.message_count));
  if v_audit is null then raise exception 'audit unavailable: conversation not shown' using errcode = '55000'; end if;
  return jsonb_build_object('id', cv.id, 'mode', cv.mode, 'status', cv.status, 'title', cv.title,
    'user', jsonb_build_object('id', pr.id, 'name', pr.full_name, 'email', pr.email),
    'course_id', cv.course_id, 'course_title_ar', (select title_ar from public.courses where id = cv.course_id),
    'course_title_en', (select title_en from public.courses where id = cv.course_id),
    'assistant_id', cv.assistant_id, 'assistant_name', (select name from public.ai_assistants where id = cv.assistant_id),
    'started_at', cv.started_at, 'last_at', cv.last_at, 'message_count', cv.message_count, 'rating_up', cv.rating_up, 'rating_down', cv.rating_down,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'role', m.role, 'content', m.content, 'created_at', m.created_at,
        'model', m.model, 'input_tokens', m.input_tokens, 'output_tokens', m.output_tokens, 'latency_ms', m.latency_ms,
        'answer_status', m.answer_status, 'error_code', m.error_code, 'retrieved_count', m.retrieved_count, 'instruction_version', m.instruction_version,
        'sources', coalesce((select jsonb_agg(jsonb_build_object('n', x.n, 'title', x.title, 'page', x.page, 'lecture', x.lecture,
                     'score', x.score, 'similarity', x.similarity, 'chunk_id', x.chunk_id, 'source_id', x.source_id) order by x.n)
                     from public.ai_message_sources x where x.message_id = m.id), '[]'::jsonb),
        'feedback', (select jsonb_build_object('rating', f.rating, 'reason', f.reason, 'at', f.updated_at) from public.ai_feedback f where f.message_id = m.id limit 1))
        order by m.created_at, m.role desc) from public.ai_messages m where m.conversation_id = cv.id), '[]'::jsonb),
    'audit_id', v_audit);
end $$;
revoke execute on function public.ai_conversation_admin_get(uuid) from public, anon, service_role;
grant execute on function public.ai_conversation_admin_get(uuid) to authenticated;

-- Phase 3 records unanswered questions only; this summary feeds the overview (the review page is phase 4).
create or replace function public.ai_unanswered_summary(p_course text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select jsonb_build_object('total', count(*), 'new', count(*) filter (where status = 'new'), 'occurrences', coalesce(sum(count), 0),
            'by_reason', jsonb_build_object('no_source', count(*) filter (where reason = 'no_source'), 'low_confidence', count(*) filter (where reason = 'low_confidence'),
                                            'negative_feedback', count(*) filter (where reason = 'negative_feedback'), 'refused', count(*) filter (where reason = 'refused')))
            from public.ai_unanswered_questions where p_course is null or course_id = p_course);
end $$;
revoke execute on function public.ai_unanswered_summary(text) from public, anon, service_role;
grant execute on function public.ai_unanswered_summary(text) to authenticated;

-- ============================================================ 7. overview + assistants list: real chat numbers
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
  with u as (select * from public.ai_usage_logs where created_at >= v_from and created_at < v_to),
       lm as (select m.* from public.ai_messages m join public.ai_conversations c on c.id = m.conversation_id
               where c.mode = 'learner' and m.created_at >= v_from and m.created_at < v_to),
       fb as (select f.* from public.ai_feedback f join public.ai_messages m on m.id = f.message_id join public.ai_conversations c on c.id = m.conversation_id
               where c.mode = 'learner' and f.updated_at >= v_from and f.updated_at < v_to)
  select jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to, 'tz', v_tz),
    'assistants', (select jsonb_build_object('total', count(*), 'active', count(*) filter (where status = 'active'),
                     'paused', count(*) filter (where status = 'paused'), 'draft', count(*) filter (where status = 'draft'),
                     'courses_linked', count(distinct course_id), 'published', count(*) filter (where published_instruction_id is not null)) from public.ai_assistants),
    'courses_total', (select count(*) from public.courses where archived_at is null),
    'usage', (select jsonb_build_object('requests', count(*), 'ok', count(*) filter (where ok), 'failed', count(*) filter (where not ok),
                 'by_kind', jsonb_build_object('test', count(*) filter (where kind = 'test'), 'chat', count(*) filter (where kind = 'chat'),
                                               'embed', count(*) filter (where kind = 'embed'), 'admin', count(*) filter (where kind = 'admin')),
                 'input_tokens', coalesce(sum(input_tokens), 0), 'output_tokens', coalesce(sum(output_tokens), 0),
                 'estimated_token_requests', count(*) filter (where tokens_estimated),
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
    'knowledge_sources', (select count(*) from public.ai_knowledge_sources),
    'knowledge', (select jsonb_build_object('total', count(*), 'indexed', count(*) filter (where status = 'indexed'),
                     'failed', count(*) filter (where status = 'failed'),
                     'processing', count(*) filter (where status in ('pending', 'processing', 'updating')),
                     'approved', count(*) filter (where approved), 'searchable', count(*) filter (where approved and status = 'indexed'),
                     'chunks', coalesce(sum(chunk_count), 0)) from public.ai_knowledge_sources),
    -- phase 3: learner chat (playground excluded), within the period
    'conversations', (select count(*) from public.ai_conversations c where c.mode = 'learner' and c.started_at >= v_from and c.started_at < v_to),
    'questions', (select count(*) from lm where role = 'user'),
    'chat_users', (select count(distinct user_id) from lm where role = 'user'),
    'answers', (select jsonb_build_object('total', count(*), 'answered', count(*) filter (where answer_status = 'answered'),
                  'no_source', count(*) filter (where answer_status = 'no_source'), 'refused', count(*) filter (where answer_status = 'refused'),
                  'error', count(*) filter (where answer_status = 'error'), 'filtered', count(*) filter (where answer_status = 'filtered'),
                  'avg_latency_ms', round(avg(latency_ms))) from lm where role = 'assistant'),
    'unanswered', (select count(*) from public.ai_unanswered_questions q where q.last_seen >= v_from and q.last_seen < v_to),
    'satisfaction', (select jsonb_build_object('up', count(*) filter (where rating = 'up'), 'down', count(*) filter (where rating = 'down'),
                       'pct', case when count(*) > 0 then round(100.0 * count(*) filter (where rating = 'up') / count(*)) end) from fb),
    'not_available', '{}'::jsonb,
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('provider', provider, 'display_name', display_name, 'enabled', enabled,
                     'supported', supported, 'last_test_at', last_test_at, 'last_test_ok', last_test_ok) order by provider), '[]'::jsonb)
                  from public.ai_provider_configs),
    'generated_at', now()
  ) into r;
  return r;
end $$;
revoke execute on function public.ai_overview_stats(timestamptz, timestamptz, text) from public, anon, service_role;
grant execute on function public.ai_overview_stats(timestamptz, timestamptz, text) to authenticated;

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
             'conversations', (select count(*) from public.ai_conversations cv where cv.assistant_id = a.id and cv.mode = 'learner'),
             'conversations_30d', (select count(*) from public.ai_conversations cv where cv.assistant_id = a.id and cv.mode = 'learner' and cv.last_at > now() - interval '30 days'),
             'published_version', (select v.version from public.ai_instruction_versions v where v.id = a.published_instruction_id),
             'has_draft', exists (select 1 from public.ai_instruction_versions v where v.assistant_id = a.id and v.status = 'draft'),
             'knowledge_sources', (select count(*) from public.ai_knowledge_sources k where k.course_id = a.course_id and (k.assistant_id = a.id or k.assistant_id is null)),
             'knowledge_own', (select count(*) from public.ai_knowledge_sources k where k.assistant_id = a.id),
             'knowledge_ready', (select count(*) from public.ai_knowledge_sources k where k.course_id = a.course_id and (k.assistant_id = a.id or k.assistant_id is null)
                                   and k.approved and k.status = 'indexed'))
           order by a.updated_at desc)
      from public.ai_assistants a
      join public.courses c on c.id = a.course_id
      join public.ai_provider_configs pc on pc.provider = a.provider), '[]'::jsonb);
end $$;
revoke execute on function public.ai_assistants_list() from public, anon, service_role;
grant execute on function public.ai_assistants_list() to authenticated;
