-- AI answer policy (owner decision, 2026-12-03): the course assistant gives COMPREHENSIVE professional answers. The approved
-- course sources are the primary basis; accurate general professional knowledge enriches the answer as long as it never
-- contradicts a source; the learner is NEVER told whether something is inside or outside the course.
--
-- DEFAULTS (code-level, no stored default exists or is needed):
--   * assistant settings key `allow_general_knowledge`: a MISSING key now means ON (supplementation). `false` is STRICT mode
--     (sources only; a neutral reply when nothing relevant is retrieved). Settings are stored as the admin form saves them
--     (explicit booleans), `_ai_settings_validate` only validates keys/types, so this file does not touch any settings row.
--   * live data at apply time: the only assistant (capm) already stores allow_general_knowledge = true, so nothing changes for it.
--     Rows that store `false` cannot be told apart from a deliberate strict choice and are left alone.
--
-- WHAT THIS MIGRATION CHANGES (additive; same signature, same grants):
--   _ai_chat_context(...) -- the short history sent to the model now also includes a `no_source` assistant message when it is a
--   REAL answer: model is not null AND retrieved_count = 0. With the new policy the chat function answers a question even when
--   nothing relevant was retrieved (default mode) and stores that answer with answer_status = 'no_source' (admins still see
--   that no source backed it; the unanswered-question row is recorded as before). Without this, follow-up questions would
--   lose the assistant's own previous answer. Canned neutral replies stay OUT of the history: strict mode without a model
--   call (model is null) and the NO_ANSWER marker reply (retrieved_count > 0).
--
-- Chat function source: supabase/functions/ai-chat (deployed separately).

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
             where m.conversation_id = cv.id
               and (m.role = 'user' or m.answer_status = 'answered'
                    or (m.answer_status = 'no_source' and m.model is not null and coalesce(m.retrieved_count, 0) = 0))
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
