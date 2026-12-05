-- Live snapshot, 2026-12-03, after migration `ai_answer_policy_defaults` (repo file 20261203110000_ai_answer_policy_defaults.sql).
-- Definition copied from pg_get_functiondef('public._ai_chat_context(uuid,uuid,uuid,text,text)') after applying the migration.
-- Only _ai_chat_context changed: its short history now also includes a `no_source` assistant message that is a REAL answer
-- (model is not null and retrieved_count = 0). No table, column, setting row or default value changed. The behavioural default
-- (assistant setting `allow_general_knowledge` missing = ON) lives in the ai-chat Edge Function, not in the database.

CREATE OR REPLACE FUNCTION public._ai_chat_context(p_assistant uuid, p_user uuid, p_conversation uuid DEFAULT NULL::uuid, p_mode text DEFAULT 'learner'::text, p_source text DEFAULT 'published'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$;

-- Privileges (unchanged): EXECUTE for postgres and service_role only.
revoke execute on function public._ai_chat_context(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public._ai_chat_context(uuid, uuid, uuid, text, text) to service_role;
