-- AI chat (phase 3) live test. Run the WHOLE file as ONE batch as postgres (Supabase SQL editor / MCP execute_sql).
-- Everything (fixture auth users, profiles, subscriptions, versions, conversations …) is rolled back by the final RAISE;
-- the output is the error text "RESULTS:" followed by PASS/FAIL lines. Needs: one admin profile, courses capm/pmp/rmp,
-- the Google provider enabled with chat model gemini-3.5-flash-lite.
do $t$
declare
  out text := ''; adm uuid; u_full uuid := gen_random_uuid(); u_ex uuid := gen_random_uuid(); u_none uuid := gen_random_uuid();
  u_exp uuid := gen_random_uuid(); u_oth uuid := gen_random_uuid(); u_susp uuid := gen_random_uuid();
  a_capm uuid; a_pmp uuid; a_rmp uuid; v jsonb; r jsonb; n int; n2 int; e text; ok boolean;
  conv uuid; conv_b uuid; conv_pmp uuid; um uuid; am uuid; am_b uuid; s_capm uuid; s_pmp uuid; ver1 uuid;
  cl text; conv_h uuid; h_txt text;
  procedure_dummy int;
begin
  select id into adm from profiles where role = 'admin' limit 1;
  -- ---------- fixtures
  insert into auth.users (id, email, aud, role, instance_id)
  select x, 'aichat-test-' || left(x::text, 8) || '@example.invalid', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'
    from unnest(array[u_full, u_ex, u_none, u_exp, u_oth, u_susp]) x;
  insert into profiles (id, email, full_name, role, status)
  select x, 'aichat-test-' || left(x::text, 8) || '@example.invalid', 'AI Test ' || left(x::text, 4), 'learner', 'active'
    from unnest(array[u_full, u_ex, u_none, u_exp, u_oth, u_susp]) x
  on conflict (id) do update set role = 'learner', status = 'active', full_name = excluded.full_name;
  update profiles set status = 'suspended' where id = u_susp;
  insert into subscriptions (user_id, program_id, plan, status, scope, starts_at, expires_at) values
    (u_full, 'capm', 't', 'active', 'full', now() - interval '1 day', now() + interval '30 days'),
    (u_ex, 'capm', 't', 'active', 'exams', now() - interval '1 day', null),
    (u_exp, 'capm', 't', 'active', 'full', '2025-01-01', '2025-06-01'),
    (u_oth, 'pmp', 't', 'active', 'full', now() - interval '1 day', now() + interval '30 days'),
    (u_susp, 'capm', 't', 'active', 'full', now() - interval '1 day', now() + interval '30 days');
  select id into a_capm from ai_assistants where course_id = 'capm' and status = 'active';
  if a_capm is null then
    insert into ai_assistants (course_id, name, provider, model, status) values ('capm', 'T-capm', 'google', 'gemini-3.5-flash-lite', 'active') returning id into a_capm;
  end if;
  insert into ai_assistants (course_id, name, provider, model, status) values ('pmp', 'T-pmp', 'google', 'gemini-3.5-flash-lite', 'active') returning id into a_pmp;
  insert into ai_assistants (course_id, name, provider, model, status) values ('rmp', 'T-rmp', 'google', 'gemini-3.5-flash-lite', 'active') returning id into a_rmp;
  update course_access set requires_subscription = false where program_id = 'rmp';   -- "free" (ungated) course

  -- ---------- before publishing: nobody (learner) gets the capm assistant
  v := _ai_chat_access(u_full, 'capm', null);
  if exists (select 1 from ai_assistants where id = a_capm and published_instruction_id is not null) then
    out := out || E'\nSKIP unpublished assistant hidden from subscriber (the live capm assistant is already published, so this precondition does not exist)';
  else
    out := out || E'\n' || case when not (v ->> 'allowed')::boolean and v ->> 'reason' = 'assistant_unavailable' then 'PASS' else 'FAIL' end || ' unpublished assistant hidden from subscriber: ' || v::text;
  end if;

  -- ---------- admin publishes instructions (as admin JWT)
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform ai_instructions_save_draft(a_capm, 'TEXT-A published instructions', 'v1');
  r := ai_instructions_publish(a_capm, null);
  perform ai_instructions_save_draft(a_pmp, 'PMP instructions', null); perform ai_instructions_publish(a_pmp, null);
  perform ai_instructions_save_draft(a_rmp, 'RMP instructions', null); perform ai_instructions_publish(a_rmp, null);
  perform ai_instructions_save_draft(a_capm, 'TEXT-B draft only', null);
  reset role;
  out := out || E'\n' || case when (r ->> 'version')::int >= 1 then 'PASS' else 'FAIL' end || ' publish creates version ' || (r ->> 'version');
  select count(*) into n from audit_logs where action in ('ai_instructions_publish', 'ai_instructions_draft_save') and entity_id = a_capm::text and created_at > now() - interval '1 minute';
  out := out || E'\n' || case when n >= 3 then 'PASS' else 'FAIL' end || ' instruction changes audited (' || n || ')';

  -- ---------- access matrix
  for cl, ok, e in select * from (values
      ('full-scope subscriber', true, u_full::text), ('quizzes-only (exams) subscriber', true, u_ex::text),
      ('non-subscriber', false, u_none::text), ('expired subscription', false, u_exp::text),
      ('subscriber of another course', false, u_oth::text), ('suspended account', false, u_susp::text), ('admin', true, adm::text)) x(a, b, c) loop
    v := _ai_chat_access(e::uuid, 'capm', null);
    out := out || E'\n' || case when (v ->> 'allowed')::boolean = ok then 'PASS' else 'FAIL' end || ' access capm: ' || cl || ' -> ' || coalesce(v ->> 'reason', '?');
  end loop;
  v := _ai_chat_access(u_susp, 'capm', null);
  out := out || E'\n' || case when v ->> 'reason' = 'account_inactive' then 'PASS' else 'FAIL' end || ' suspended reason = account_inactive';
  v := _ai_chat_access(u_none, 'capm', null);
  out := out || E'\n' || case when v ->> 'reason' = 'not_subscribed' and not v ? 'assistant_id' then 'PASS' else 'FAIL' end || ' non-subscriber learns nothing about the assistant';
  v := _ai_chat_access(u_none, 'rmp', null);
  out := out || E'\n' || case when not (v ->> 'allowed')::boolean and v ->> 'reason' = 'not_subscribed' then 'PASS' else 'FAIL' end || ' free/ungated course visitor without subscription denied';
  v := _ai_chat_access(u_oth, 'pmp', a_capm);
  out := out || E'\n' || case when not (v ->> 'allowed')::boolean then 'PASS' else 'FAIL' end || ' assistant of another course refused (' || (v ->> 'reason') || ')';
  -- status RPC as learners
  perform set_config('request.jwt.claims', json_build_object('sub', u_ex, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := ai_course_assistant_status('capm');
  reset role;
  out := out || E'\n' || case when (v ->> 'available')::boolean and v ->> 'assistant_id' = a_capm::text and not v ? 'instructions' then 'PASS' else 'FAIL' end || ' status RPC: quizzes-only subscriber sees card, no instructions leaked';
  perform set_config('request.jwt.claims', json_build_object('sub', u_none, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := ai_course_assistant_status('capm');
  reset role;
  out := out || E'\n' || case when not (v ->> 'available')::boolean then 'PASS' else 'FAIL' end || ' status RPC: non-subscriber -> unavailable';
  -- paused assistant
  update ai_assistants set status = 'paused' where id = a_pmp;
  v := _ai_chat_access(u_oth, 'pmp', null);
  out := out || E'\n' || case when not (v ->> 'allowed')::boolean then 'PASS' else 'FAIL' end || ' paused assistant denied for learner';
  v := _ai_chat_access(adm, 'pmp', a_pmp);
  out := out || E'\n' || case when (v ->> 'allowed')::boolean then 'PASS' else 'FAIL' end || ' paused assistant allowed for admin (explicit assistant)';
  update ai_assistants set status = 'draft' where id = a_pmp;
  v := _ai_chat_access(u_oth, 'pmp', a_pmp);
  out := out || E'\n' || case when not (v ->> 'allowed')::boolean then 'PASS' else 'FAIL' end || ' draft assistant denied for learner';
  update ai_assistants set status = 'active' where id = a_pmp;

  -- ---------- draft vs published
  v := _ai_chat_context(a_capm, u_full, null, 'learner', 'published');
  out := out || E'\n' || case when v -> 'instructions' ->> 'text' = 'TEXT-A published instructions' then 'PASS' else 'FAIL' end || ' learner context uses PUBLISHED text';
  v := _ai_chat_context(a_capm, u_full, null, 'learner', 'draft');
  out := out || E'\n' || case when v ->> 'code' = 'invalid_source' then 'PASS' else 'FAIL' end || ' learner context cannot request the draft';
  v := _ai_chat_context(a_capm, adm, null, 'playground', 'draft');
  out := out || E'\n' || case when v -> 'instructions' ->> 'text' = 'TEXT-B draft only' then 'PASS' else 'FAIL' end || ' playground context uses the draft';
  select id into ver1 from ai_instruction_versions where assistant_id = a_capm and status = 'published' and instructions = 'TEXT-A published instructions';
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform ai_instructions_publish(a_capm, 'B');
  r := ai_instructions_restore(ver1, null);
  reset role;
  v := _ai_chat_context(a_capm, u_full, null, 'learner', 'published');
  select count(*) into n from ai_instruction_versions where assistant_id = a_capm and status = 'published';
  out := out || E'\n' || case when v -> 'instructions' ->> 'text' = 'TEXT-A published instructions' and (r ->> 'restored_from')::int >= 1 and n >= 3 then 'PASS' else 'FAIL' end || ' restore publishes a NEW copy (versions=' || n || ', now v' || (r ->> 'version') || ')';
  begin
    update ai_assistants set published_instruction_id = (select id from ai_instruction_versions where assistant_id = a_pmp limit 1) where id = a_capm;
    out := out || E'\nFAIL pointer to another assistant''s version accepted';
  exception when foreign_key_violation then out := out || E'\nPASS composite FK: pointer only to own versions'; end;

  -- ---------- chat flow (service role functions, called as owner)
  v := _ai_chat_begin(u_full, a_capm, null, 'learner', 'What is the WBS? my key AIzaSyA1234567890abcdefghijklmnop please');
  conv := (v ->> 'conversation_id')::uuid; um := (v ->> 'message_id')::uuid;
  select content into e from ai_messages where id = um;
  out := out || E'\n' || case when (v ->> 'ok')::boolean and e not like '%AIza%' and e like '%[redacted]%' then 'PASS' else 'FAIL' end || ' begin stores user message with key-shaped string redacted';
  -- sources: one capm source, one pmp source (must be dropped)
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  s_capm := (ai_source_create_text('capm', null, null, null, 'CAPM src', 'Capm course content about the WBS for tests.') ->> 'id')::uuid;
  s_pmp := (ai_source_create_text('pmp', null, null, null, 'PMP src', 'Pmp course content, never cited by capm answers.') ->> 'id')::uuid;
  reset role;
  r := _ai_chat_record(jsonb_build_object('conversation_id', conv, 'user_message_id', um, 'user_id', u_full, 'answer', 'WBS answer [1] token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc',
        'answer_status', 'answered', 'model', 'gemini-3.5-flash-lite', 'input_tokens', 321, 'output_tokens', 45, 'latency_ms', 900, 'retrieved_count', 2,
        'provider_called', true, 'provider_ok', true, 'unanswered_reason', 'low_confidence',
        'sources', jsonb_build_array(jsonb_build_object('n', 1, 'source_id', s_capm, 'title', 'CAPM src', 'page', 2, 'score', 0.03),
                                     jsonb_build_object('n', 2, 'source_id', s_pmp, 'title', 'PMP src'))));
  am := (r ->> 'message_id')::uuid;
  select count(*) into n from ai_message_sources where message_id = am;
  out := out || E'\n' || case when n = 1 and (r ->> 'sources_stored')::int = 1 then 'PASS' else 'FAIL' end || ' record keeps only same-course sources (' || n || ')';
  select count(*) into n from ai_usage_logs where kind = 'chat' and user_id = u_full and input_tokens = 321 and output_tokens = 45;
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' usage logged with real tokens';
  select content into e from ai_messages where id = am;
  out := out || E'\n' || case when e not like '%eyJhbGci%' then 'PASS' else 'FAIL' end || ' assistant answer sanitized (JWT-shaped string redacted)';
  select count(*) into n from ai_unanswered_questions where course_id = 'capm' and reason = 'low_confidence' and question_text not like '%AIza%';
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' unanswered row recorded (low_confidence, redacted text)';
  select message_count into n from ai_conversations where id = conv;
  out := out || E'\n' || case when n = 2 then 'PASS' else 'FAIL' end || ' conversation message_count = 2';
  -- second learner + other course conversation
  v := _ai_chat_begin(u_ex, a_capm, null, 'learner', 'Learner B question'); conv_b := (v ->> 'conversation_id')::uuid;
  r := _ai_chat_record(jsonb_build_object('conversation_id', conv_b, 'user_message_id', v ->> 'message_id', 'user_id', u_ex, 'answer', 'B answer', 'answer_status', 'no_source', 'unanswered_reason', 'no_source'));
  am_b := (r ->> 'message_id')::uuid;
  v := _ai_chat_begin(u_oth, a_pmp, null, 'learner', 'pmp q'); conv_pmp := (v ->> 'conversation_id')::uuid;
  -- record cannot attach to someone else's conversation
  begin
    perform _ai_chat_record(jsonb_build_object('conversation_id', conv, 'user_message_id', um, 'user_id', u_ex, 'answer', 'x', 'answer_status', 'answered'));
    out := out || E'\nFAIL record accepted a foreign user';
  exception when others then out := out || E'\nPASS record refuses a conversation of another user'; end;

  -- ---------- context isolation
  v := _ai_chat_context(a_capm, u_oth, conv_pmp, 'learner', 'published');
  out := out || E'\n' || case when v ->> 'code' = 'conversation_not_found' then 'PASS' else 'FAIL' end || ' context: conversation of another course/assistant refused';
  v := _ai_chat_context(a_capm, u_ex, conv, 'learner', 'published');
  out := out || E'\n' || case when v ->> 'code' = 'conversation_not_found' then 'PASS' else 'FAIL' end || ' context: conversation of another learner refused';
  v := _ai_chat_context(a_capm, u_full, conv, 'learner', 'published');
  out := out || E'\n' || case when v -> 'assistant' ->> 'course_id' = 'capm' and v -> 'course' ->> 'id' = 'capm' and jsonb_array_length(v -> 'history') = 2
       and v::text not like '%PMP instructions%' and v::text not like '%pmp q%' then 'PASS' else 'FAIL' end || ' context: only own course / own history (' || jsonb_array_length(v -> 'history') || ' turns)';
  v := _ai_chat_begin(u_ex, a_capm, conv, 'learner', 'hijack');
  out := out || E'\n' || case when v ->> 'code' = 'conversation_not_found' then 'PASS' else 'FAIL' end || ' begin: cannot post into another learner''s conversation';

  -- ---------- RLS + learner RPCs
  perform set_config('request.jwt.claims', json_build_object('sub', u_ex, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from ai_conversations where id = conv; select count(*) into n2 from ai_messages where conversation_id = conv;
  out := out || E'\n' || case when n = 0 and n2 = 0 then 'PASS' else 'FAIL' end || ' RLS: learner B cannot read learner A conversation/messages';
  select count(*) into n from ai_message_sources; select count(*) into n2 from ai_feedback;
  out := out || E'\n' || case when n = 0 and n2 = 0 then 'PASS' else 'FAIL' end || ' RLS: learner B sees no sources/feedback of others';
  select count(*) into n from ai_conversations;
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' RLS: learner B sees exactly own conversation';
  begin perform ai_conversation_messages(conv); out := out || E'\nFAIL ai_conversation_messages leaked another learner''s conversation';
  exception when others then out := out || E'\nPASS ai_conversation_messages refuses others (' || sqlerrm || ')'; end;
  begin perform ai_feedback_submit(am, 'up', null); out := out || E'\nFAIL feedback on another learner''s message accepted';
  exception when others then out := out || E'\nPASS feedback only on own messages (' || sqlerrm || ')'; end;
  v := ai_my_conversations('capm');
  out := out || E'\n' || case when jsonb_array_length(v) = 1 and v -> 0 ->> 'id' = conv_b::text then 'PASS' else 'FAIL' end || ' ai_my_conversations returns own only';
  perform ai_feedback_submit(am_b, 'down', 'not helpful');
  perform ai_feedback_submit(am_b, 'down', 'still not helpful');
  select count(*) into n from ai_feedback where message_id = am_b;
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' one feedback row per user+message (upsert)';
  for cl in select unnest(array['ai_instructions_get', 'ai_instructions_versions_list', 'ai_conversation_admin_get', 'ai_unanswered_summary', 'ai_conversations_admin_list', 'ai_instructions_save_draft']) loop
    begin
      if cl = 'ai_instructions_get' then perform ai_instructions_get(a_capm);
      elsif cl = 'ai_instructions_versions_list' then perform ai_instructions_versions_list(a_capm);
      elsif cl = 'ai_conversation_admin_get' then perform ai_conversation_admin_get(conv);
      elsif cl = 'ai_unanswered_summary' then perform ai_unanswered_summary(null);
      elsif cl = 'ai_conversations_admin_list' then perform ai_conversations_admin_list('{}');
      else perform ai_instructions_save_draft(a_capm, 'hack', null); end if;
      out := out || E'\nFAIL learner could call ' || cl;
    exception when insufficient_privilege then out := out || E'\nPASS learner forbidden: ' || cl; end;
  end loop;
  begin perform 1 from ai_instruction_versions limit 1; out := out || E'\nFAIL learner can select instruction versions';
  exception when insufficient_privilege then out := out || E'\nPASS learner cannot read ai_instruction_versions'; end;
  begin perform 1 from ai_unanswered_questions limit 1; out := out || E'\nFAIL learner can select unanswered';
  exception when insufficient_privilege then out := out || E'\nPASS learner cannot read ai_unanswered_questions'; end;
  begin perform _ai_chat_begin(u_ex, a_capm, null, 'learner', 'direct'); out := out || E'\nFAIL learner can call _ai_chat_begin';
  exception when insufficient_privilege then out := out || E'\nPASS learner cannot call service-role helper _ai_chat_begin'; end;
  begin insert into ai_messages (conversation_id, user_id, role, content) values (conv_b, u_ex, 'user', 'x'); out := out || E'\nFAIL learner direct insert';
  exception when insufficient_privilege then out := out || E'\nPASS learner cannot write ai_messages directly'; end;
  reset role;
  select count(*) into n from ai_unanswered_questions where course_id = 'capm' and reason = 'negative_feedback' and count = 1;
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' negative feedback recorded once as unanswered';
  select rating_down into n from ai_conversations where id = conv_b;
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' conversation rating_down = 1';

  -- ---------- admin views (audited)
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from audit_logs where action = 'ai_conversation_view';
  v := ai_conversation_admin_get(conv);
  select count(*) into n2 from audit_logs where action = 'ai_conversation_view' and entity_id = conv::text;
  out := out || E'\n' || case when n2 >= 1 and (v ->> 'audit_id') is not null and jsonb_array_length(v -> 'messages') = 2 then 'PASS' else 'FAIL' end || ' admin conversation view writes an audit row';
  v := ai_conversations_admin_list(jsonb_build_object('course', 'capm', 'limit', 1));
  r := ai_conversations_admin_list(jsonb_build_object('course', 'capm', 'limit', 1, 'before_at', v -> 'next' ->> 'before_at', 'before_id', v -> 'next' ->> 'before_id'));
  out := out || E'\n' || case when jsonb_array_length(v -> 'rows') = 1 and v -> 'next' is not null and jsonb_array_length(r -> 'rows') = 1 and (r -> 'rows' -> 0 ->> 'id') <> (v -> 'rows' -> 0 ->> 'id') then 'PASS' else 'FAIL' end || ' admin list keyset paging';
  v := ai_conversations_admin_list(jsonb_build_object('user_q', 'AI Test', 'answer_status', 'no_source'));
  out := out || E'\n' || case when jsonb_array_length(v -> 'rows') = 1 and v -> 'rows' -> 0 ->> 'id' = conv_b::text then 'PASS' else 'FAIL' end || ' admin list filters (learner search + answer_status)';
  v := ai_conversations_admin_list(jsonb_build_object('keyword', '100%_'));
  out := out || E'\n' || case when jsonb_array_length(v -> 'rows') = 0 then 'PASS' else 'FAIL' end || ' admin list keyword with LIKE wildcards escaped';
  v := ai_overview_stats(now() - interval '1 day', now() + interval '1 minute', 'UTC');
  out := out || E'\n' || case when (v ->> 'conversations')::int >= 3 and (v ->> 'questions')::int >= 3 and (v -> 'answers' ->> 'no_source')::int >= 1 and (v -> 'satisfaction' ->> 'down')::int >= 1 and v -> 'not_available' = '{}'::jsonb then 'PASS' else 'FAIL' end || ' overview has real chat numbers';
  v := ai_assistants_list();
  out := out || E'\n' || case when exists (select 1 from jsonb_array_elements(v) x where x ->> 'id' = a_capm::text and (x ->> 'conversations')::int >= 2) then 'PASS' else 'FAIL' end || ' assistants list has conversation counts';
  v := ai_unanswered_summary('capm');
  out := out || E'\n' || case when (v ->> 'total')::int >= 3 then 'PASS' else 'FAIL' end || ' unanswered summary (' || (v ->> 'total') || ')';
  reset role;

  -- ---------- answer policy (migration ai_answer_policy_defaults): which assistant turns feed the model's short history.
  -- (placed after the admin-list checks because the admin list filters on ANY message status of a conversation)
  -- H1 = a REAL answer produced although nothing was retrieved (stored no_source, model set, retrieved_count 0) -> kept;
  -- H2 = strict-mode canned reply (no model call) and H3 = NO_ANSWER marker reply (excerpts were retrieved) -> excluded; H4 = refusal -> excluded.
  v := _ai_chat_begin(u_none, a_capm, null, 'learner', 'H1 question answered without retrieval'); conv_h := (v ->> 'conversation_id')::uuid;
  perform _ai_chat_record(jsonb_build_object('conversation_id', conv_h, 'user_message_id', v ->> 'message_id', 'user_id', u_none, 'answer', 'H1 REAL answer from professional knowledge',
    'answer_status', 'no_source', 'model', 'gemini-3.5-flash-lite', 'input_tokens', 10, 'output_tokens', 10, 'retrieved_count', 0, 'provider_called', true, 'provider_ok', true, 'unanswered_reason', 'no_source'));
  v := _ai_chat_begin(u_none, a_capm, conv_h, 'learner', 'H2 strict question');
  perform _ai_chat_record(jsonb_build_object('conversation_id', conv_h, 'user_message_id', v ->> 'message_id', 'user_id', u_none, 'answer', 'H2 canned neutral reply',
    'answer_status', 'no_source', 'retrieved_count', 0, 'provider_called', false, 'unanswered_reason', 'no_source'));
  v := _ai_chat_begin(u_none, a_capm, conv_h, 'learner', 'H3 marker question');
  perform _ai_chat_record(jsonb_build_object('conversation_id', conv_h, 'user_message_id', v ->> 'message_id', 'user_id', u_none, 'answer', 'H3 canned marker reply',
    'answer_status', 'no_source', 'model', 'gemini-3.5-flash-lite', 'input_tokens', 10, 'output_tokens', 10, 'retrieved_count', 2, 'provider_called', true, 'provider_ok', true, 'unanswered_reason', 'no_source'));
  v := _ai_chat_begin(u_none, a_capm, conv_h, 'learner', 'H4 unrelated question');
  perform _ai_chat_record(jsonb_build_object('conversation_id', conv_h, 'user_message_id', v ->> 'message_id', 'user_id', u_none, 'answer', 'H4 refused politely',
    'answer_status', 'refused', 'model', 'gemini-3.5-flash-lite', 'input_tokens', 10, 'output_tokens', 10, 'retrieved_count', 0, 'provider_called', true, 'provider_ok', true, 'unanswered_reason', 'refused'));
  v := _ai_chat_context(a_capm, u_none, conv_h, 'learner', 'published');
  select string_agg(x ->> 'content', ' | ') into h_txt from jsonb_array_elements(v -> 'history') x;
  out := out || E'\n' || case when jsonb_array_length(v -> 'history') = 5 and h_txt like '%H1 REAL answer%' then 'PASS' else 'FAIL' end || ' history keeps a REAL no_source answer (model set, nothing retrieved): ' || jsonb_array_length(v -> 'history') || ' turns';
  out := out || E'\n' || case when h_txt not like '%H2 canned%' and h_txt not like '%H3 canned%' then 'PASS' else 'FAIL' end || ' history excludes canned neutral replies (no model call / NO_ANSWER marker with excerpts)';
  out := out || E'\n' || case when h_txt not like '%H4 refused%' then 'PASS' else 'FAIL' end || ' history still excludes refusals';
  select count(*) into n from ai_messages where conversation_id = conv_h and role = 'assistant' and answer_status = 'no_source' and model is not null and retrieved_count = 0 and content like 'H1 REAL%';
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' a no-retrieval answer is stored as no_source WITH the real answer text and its model';
  select count(*) into n from ai_unanswered_questions where course_id = 'capm' and reason = 'no_source' and question_text like 'H1 question%';
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' the no-retrieval question is still recorded for admins as unanswered (no_source)';

  -- ---------- limits
  update ai_assistants set max_messages_per_user_day = 3 where id = a_capm;   -- u_full already sent 1
  v := _ai_chat_begin(u_full, a_capm, conv, 'learner', 'q2');
  r := _ai_chat_begin(u_full, a_capm, conv, 'learner', 'q3');
  v := _ai_chat_begin(u_full, a_capm, conv, 'learner', 'q4');
  out := out || E'\n' || case when (r ->> 'ok')::boolean and v ->> 'code' = 'rate_limited' and v ->> 'scope' = 'day' then 'PASS' else 'FAIL' end || ' daily per-user limit enforced: ' || coalesce(v ->> 'code', 'ok');
  update ai_assistants set max_messages_per_user_day = null where id = a_capm;
  v := _ai_chat_begin(u_full, a_capm, conv, 'learner', 'q5'); v := _ai_chat_begin(u_full, a_capm, conv, 'learner', 'q6');
  v := _ai_chat_begin(u_full, a_capm, conv, 'learner', 'q7');
  v := _ai_chat_begin(u_full, a_capm, conv, 'learner', 'q8');
  out := out || E'\n' || case when v ->> 'code' = 'rate_limited' and v ->> 'scope' = 'minute' then 'PASS' else 'FAIL' end || ' per-minute limit (6) enforced: ' || coalesce(v ->> 'scope', 'ok');
  update ai_assistants set monthly_token_budget = 1000 where id = a_capm;
  insert into ai_usage_logs (assistant_id, course_id, provider, model, kind, ok, input_tokens, output_tokens) values (a_capm, 'capm', 'google', 'gemini-3.5-flash-lite', 'chat', true, 900, 200);
  v := _ai_chat_limits(u_ex, a_capm, 'learner');
  out := out || E'\n' || case when v ->> 'code' = 'budget_exceeded' then 'PASS' else 'FAIL' end || ' monthly token budget enforced';
  v := _ai_chat_begin(u_ex, a_capm, null, 'learner', repeat('x', 2001));
  out := out || E'\n' || case when v ->> 'code' = 'invalid_message' then 'PASS' else 'FAIL' end || ' message > 2000 chars refused in SQL too';

  -- ---------- sanitizer + grants
  out := out || E'\n' || case when _ai_redact('k=AIzaSyA1234567890abcdefghijklmnop sk-abcdefghijk Bearer abcdefghijkl ?key=zzz') !~ 'AIza|sk-abc|abcdefghijkl|zzz' then 'PASS' else 'FAIL' end || ' _ai_redact masks key-shaped strings';
  select count(*) into n from information_schema.role_table_grants
   where table_schema = 'public' and table_name in ('ai_instruction_versions', 'ai_conversations', 'ai_messages', 'ai_message_sources', 'ai_feedback', 'ai_unanswered_questions')
     and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC') and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE');
  out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' no write grants on chat tables (' || n || ')';
  select count(*) into n from information_schema.role_table_grants
   where table_schema = 'public' and table_name in ('ai_instruction_versions', 'ai_unanswered_questions') and grantee in ('anon', 'authenticated');
  out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' no read grant on instruction versions / unanswered';
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_ai_chat_access', '_ai_chat_context', '_ai_chat_begin', '_ai_chat_record', '_ai_chat_limits', '_ai_unanswered_add', '_ai_redact', '_ai_question_hash')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'));
  out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' internal helpers not executable by anon/authenticated (' || n || ')';
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_ai_chat_access', '_ai_chat_context', '_ai_chat_begin', '_ai_chat_record', '_ai_chat_limits')
     and has_function_privilege('service_role', p.oid, 'execute');
  out := out || E'\n' || case when n = 5 then 'PASS' else 'FAIL' end || ' service-role helpers executable by service_role';
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'ai\_%' or p.proname like '\_ai\_%')
     and has_function_privilege('anon', p.oid, 'execute');
  out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' no ai function executable by anon (' || n || ')';
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'ai\_%' or p.proname like '\_ai\_chat%')
     and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
  out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' all SECURITY DEFINER ai functions pin search_path (' || n || ')';

  raise exception 'RESULTS:%', out;
end $t$;
