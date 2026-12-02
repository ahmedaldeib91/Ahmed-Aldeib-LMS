-- AI knowledge base (phase 2) live isolation test. Run the WHOLE file as ONE statement batch (e.g. Supabase SQL editor / MCP
-- execute_sql) as postgres. Everything (helper functions public._kbt_*, fixtures, sources, chunks) is rolled back by the final
-- RAISE; the output is the error message "RESULTS:" followed by PASS/FAIL lines. Needs one admin and one learner profile and
-- the units capm-pm101 (course capm) / pm101 (course pmp) with lesson 0. Last run 2026-12-02: 74 PASS, 0 FAIL.
create or replace function public._kbt_v(k int) returns text language sql as $$
  select '[' || string_agg(case when i = k then '1' else '0.001' end, ',' order by i) || ']' from generate_series(1, 768) i $$;
create or replace function public._kbt_chunks(k int, txt text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('ordinal', 0, 'page', 1, 'content', txt, 'token_estimate', 10, 'embedding', public._kbt_v(k)::jsonb)) $$;

do $t$
declare
  out text := ''; adm uuid; lrn uuid; a1 uuid; a2 uuid; b1 uuid; v jsonb; c jsonb; n int; ok boolean; e text;
  s_acw uuid; s_a1 uuid; s_a2 uuid; s_a1u uuid; s_afail uuid; s_apend uuid; s_bcw uuid; s_b1 uuid; s_qa uuid; s_file uuid; s_lf uuid;
  tok uuid; tok2 uuid; ids uuid[]; courses text[]; lf uuid; fpath text := 'capm/' || gen_random_uuid() || '/file.pdf';
  adm_claims text; lrn_claims text;
  procedure_ok text;
begin
  select id into adm from profiles where role = 'admin' limit 1;
  select id into lrn from profiles where role = 'learner' limit 1;
  adm_claims := json_build_object('sub', adm, 'role', 'authenticated')::text;
  lrn_claims := json_build_object('sub', lrn, 'role', 'authenticated')::text;

  -- fixtures (postgres, rolled back at the end)
  insert into ai_assistants (course_id, name, provider, model) values ('capm', 'T-A1', 'google', 'gemini-3.5-flash-lite') returning id into a1;
  insert into ai_assistants (course_id, name, provider, model) values ('capm', 'T-A2', 'google', 'gemini-3.5-flash-lite') returning id into a2;
  insert into ai_assistants (course_id, name, provider, model) values ('pmp', 'T-B1', 'google', 'gemini-3.5-flash-lite') returning id into b1;

  -- ===== admin creates sources (as role authenticated with an admin JWT)
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  s_acw  := (public.ai_source_create_text('capm', null, null, null, 'A course-wide', 'Course A course-wide content about scope management.') ->> 'id')::uuid;
  s_a1   := (public.ai_source_create_text('capm', a1, null, null, 'A1 own', 'Assistant A1 specific content about risk registers.') ->> 'id')::uuid;
  s_a2   := (public.ai_source_create_text('capm', a2, null, null, 'A2 own', 'Assistant A2 specific content, must never reach A1.') ->> 'id')::uuid;
  s_a1u  := (public.ai_source_create_text('capm', a1, null, null, 'A1 unapproved', 'Indexed but never approved content for A1 tests.') ->> 'id')::uuid;
  s_afail:= (public.ai_source_create_text('capm', a1, null, null, 'A1 failing', 'This source will fail during processing in tests.') ->> 'id')::uuid;
  s_apend:= (public.ai_source_create_text('capm', null, null, null, 'A pending', 'Pending source never processed, course wide in A.') ->> 'id')::uuid;
  s_qa   := (public.ai_source_create_qa('capm', a1, null, null, 'What is a WBS?', 'A hierarchical decomposition of the scope.') ->> 'id')::uuid;
  s_bcw  := (public.ai_source_create_text('pmp', null, null, null, 'B course-wide', 'Course B course-wide content: SECRET-B-COURSEWIDE.') ->> 'id')::uuid;
  s_b1   := (public.ai_source_create_text('pmp', b1, null, null, 'B1 own', 'Course B assistant content: SECRET-B1-OWN.') ->> 'id')::uuid;
  reset role;
  select count(*) into n from ai_processing_jobs where source_id in (s_acw, s_a1, s_a2, s_bcw, s_b1, s_qa) and action = 'process' and status = 'queued';
  out := out || E'\n' || case when n = 6 then 'PASS' else 'FAIL' end || ' create_* queue one process job each (' || n || ')';
  select count(*) into n from audit_logs where action = 'ai_source_create' and entity_id in (s_acw::text, s_bcw::text);
  out := out || E'\n' || case when n = 2 then 'PASS' else 'FAIL' end || ' creates are audited (' || n || ')';

  -- assistant of another course is rejected
  begin
    perform public.ai_source_create_text('capm', b1, null, null, 'bad', 'Assistant of course B used on course A content.');
    out := out || E'\nFAIL cross-course assistant accepted';
  exception when others then out := out || E'\nPASS cross-course assistant rejected: ' || sqlerrm; end;
  -- composite FK also blocks a direct write (bypassing the RPC)
  begin
    insert into ai_knowledge_sources (course_id, assistant_id, kind, title, body) values ('capm', b1, 'text', 'x', 'yyyyyyyyyyyyyyyyyyyyyyyy');
    out := out || E'\nFAIL FK allowed assistant of another course';
  exception when foreign_key_violation then out := out || E'\nPASS composite FK (assistant_id, course_id) rejects mismatch'; end;

  -- ===== learner / anon
  perform set_config('request.jwt.claims', lrn_claims, true);
  set local role authenticated;
  select count(*) into n from ai_knowledge_sources; out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' learner sees ' || n || ' sources';
  select count(*) into n from ai_processing_jobs; out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' learner sees ' || n || ' jobs';
  reset role;
  foreach e in array array[
    'select public.ai_sources_list()', 'select public.ai_source_get(''' || s_acw || ''')', 'select public.ai_sources_stats()',
    'select public.ai_source_create_text(''capm'', null, null, null, ''x'', ''learner content attempt 123456'')',
    'select public.ai_source_set_approved(''' || s_acw || ''', true, null)', 'select public.ai_source_delete(''' || s_acw || ''')',
    'select public.ai_source_request_reindex(''' || s_acw || ''')', 'select public.ai_source_update_meta(''' || s_acw || ''', ''{}'')',
    'select public.ai_kb_course_material(''capm'')',
    'select public._ai_retrieve(''' || a1 || ''', ''' || public._kbt_v(1) || '''::extensions.vector, ''x'')',
    'select public._ai_source_claim(''' || s_acw || ''')', 'select public._ai_kb_runtime(null)',
    'insert into ai_knowledge_sources (course_id, kind, title, body) values (''capm'', ''text'', ''x'', ''yyyyyyyyyyyyyyyyyyyy'')',
    'update ai_knowledge_sources set approved = true', 'delete from ai_knowledge_chunks',
    'select count(*) from ai_knowledge_chunk_staging'] loop
    begin
      perform set_config('request.jwt.claims', lrn_claims, true);
      set local role authenticated;
      execute e;
      reset role;
      out := out || E'\nFAIL learner allowed: ' || left(e, 60);
    exception when others then reset role; out := out || E'\nPASS learner blocked (' || sqlstate || '): ' || left(e, 50); end;
  end loop;
  -- learner count on chunks must be 0 rows (RLS), anon must get permission denied
  begin
    perform set_config('request.jwt.claims', lrn_claims, true);
    set local role authenticated; select count(*) into n from ai_knowledge_chunks; reset role;
    out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' learner sees ' || n || ' chunks (RLS)';
  exception when others then reset role; out := out || E'\nPASS learner chunk select denied'; end;
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    set local role anon; select count(*) into n from ai_knowledge_chunks; reset role;
    out := out || E'\nFAIL anon could select chunks';
  exception when insufficient_privilege then reset role; out := out || E'\nPASS anon chunk select: permission denied'; end;
  begin
    set local role anon; perform public.ai_sources_list(); reset role; out := out || E'\nFAIL anon could call ai_sources_list';
  exception when insufficient_privilege then reset role; out := out || E'\nPASS anon cannot execute ai_sources_list'; end;
  -- service_role has NO direct write on the tables (only the definer RPCs)
  begin
    set local role service_role; insert into ai_knowledge_chunks (source_id, course_id, ordinal, content, embedding, embedding_model)
      values (s_acw, 'capm', 0, 'x', public._kbt_v(1)::extensions.vector, 'm'); reset role;
    out := out || E'\nFAIL service_role could insert chunks directly';
  exception when insufficient_privilege then reset role; out := out || E'\nPASS service_role has no direct insert on chunks'; end;
  begin
    set local role service_role; perform public.ai_sources_list(); reset role; out := out || E'\nFAIL service_role could call admin RPC';
  exception when insufficient_privilege then reset role; out := out || E'\nPASS service_role cannot execute admin RPC ai_sources_list'; end;

  -- ===== processing as service_role (the Edge Function path)
  set local role service_role;
  -- double-claim prevention
  v := public._ai_source_claim(s_acw, adm); tok := (v ->> 'claim_token')::uuid;
  c := public._ai_source_claim(s_acw, adm);
  out := out || E'\n' || case when (v ->> 'ok')::boolean and not (c ->> 'ok')::boolean and c ->> 'error_code' = 'already_processing' then 'PASS' else 'FAIL' end
             || ' double claim refused (' || (c ->> 'error_code') || ')';
  perform public._ai_source_replace_chunks(s_acw, tok, public._kbt_chunks(1, 'OLD course-wide A chunk'), null, repeat('a', 64), 'gemini-embedding-001', 30);
  -- other sources: each gets a distinct one-hot embedding; B's embeddings deliberately equal to the probe vector 7
  tok := (public._ai_source_claim(s_a1, adm) ->> 'claim_token')::uuid;  perform public._ai_source_replace_chunks(s_a1, tok, public._kbt_chunks(2, 'A1 own chunk'), null, repeat('b', 64), 'gemini-embedding-001');
  tok := (public._ai_source_claim(s_a2, adm) ->> 'claim_token')::uuid;  perform public._ai_source_replace_chunks(s_a2, tok, public._kbt_chunks(7, 'A2 own chunk'), null, repeat('c', 64), 'gemini-embedding-001');
  tok := (public._ai_source_claim(s_a1u, adm) ->> 'claim_token')::uuid; perform public._ai_source_replace_chunks(s_a1u, tok, public._kbt_chunks(7, 'A1 unapproved chunk'), null, repeat('d', 64), 'gemini-embedding-001');
  tok := (public._ai_source_claim(s_qa, adm) ->> 'claim_token')::uuid;  perform public._ai_source_replace_chunks(s_qa, tok, public._kbt_chunks(3, 'WBS answer chunk'), null, repeat('e', 64), 'gemini-embedding-001');
  tok := (public._ai_source_claim(s_bcw, adm) ->> 'claim_token')::uuid; perform public._ai_source_replace_chunks(s_bcw, tok, public._kbt_chunks(7, 'SECRET-B-COURSEWIDE chunk'), null, repeat('f', 64), 'gemini-embedding-001');
  tok := (public._ai_source_claim(s_b1, adm) ->> 'claim_token')::uuid;  perform public._ai_source_replace_chunks(s_b1, tok, public._kbt_chunks(7, 'SECRET-B1-OWN chunk'), null, repeat('0', 64), 'gemini-embedding-001');
  -- failure path with a secret-looking string in the message
  tok := (public._ai_source_claim(s_afail, adm) ->> 'claim_token')::uuid;
  perform public._ai_source_stage_chunks(s_afail, tok, public._kbt_chunks(7, 'staged then failed'));
  ok := public._ai_source_fail(s_afail, tok, 'no_text_extracted', 'upstream said key=' || 'AI' || 'zaSyA1234567890abcdefghijklmnop' || ' invalid; Bearer abcdefghijklmnop');
  reset role;
  select error_code || ' | ' || error_message into e from ai_knowledge_sources where id = s_afail;
  out := out || E'\n' || case when ok and e like 'no_text_extracted | %' and e not like '%AIza%' and e not like '%abcdefghijklmnop%' then 'PASS' else 'FAIL' end
             || ' failure stored sanitized: ' || e;
  select count(*) into n from ai_knowledge_chunk_staging where source_id = s_afail;
  out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' failed run leaves no staged chunks (' || n || ')';
  select status into e from ai_processing_jobs where source_id = s_afail order by created_at desc limit 1;
  out := out || E'\n' || case when e = 'failed' then 'PASS' else 'FAIL' end || ' job marked failed';

  -- stale token after reclaim cannot write
  set local role service_role;
  tok := (public._ai_source_claim(s_apend, adm) ->> 'claim_token')::uuid;
  reset role;
  update ai_knowledge_sources set processing_started_at = now() - interval '11 minutes' where id = s_apend;
  set local role service_role;
  tok2 := (public._ai_source_claim(s_apend, adm) ->> 'claim_token')::uuid;
  out := out || E'\n' || case when tok2 is not null and tok2 <> tok then 'PASS' else 'FAIL' end || ' processing older than 10 min can be re-claimed';
  begin
    perform public._ai_source_replace_chunks(s_apend, tok, public._kbt_chunks(7, 'stale'), null, repeat('9', 64), 'gemini-embedding-001');
    out := out || E'\nFAIL stale worker could write';
  exception when others then out := out || E'\nPASS stale claim token refused: ' || sqlerrm; end;
  ok := public._ai_source_fail(s_apend, tok, 'x_code', 'stale');
  out := out || E'\n' || case when not ok then 'PASS' else 'FAIL' end || ' stale token cannot mark failed';
  reset role;
  update ai_knowledge_sources set status = 'pending', claim_token = null, processing_started_at = null where id = s_apend;  -- leave A-pending pending

  -- trigger overwrites a wrong course on a chunk (direct write as postgres)
  insert into ai_knowledge_chunks (source_id, course_id, ordinal, content, embedding, embedding_model)
    values (s_a2, 'capm', 5, 'probe', public._kbt_v(9)::extensions.vector, 'gemini-embedding-001');
  begin
    insert into ai_knowledge_chunks (source_id, course_id, assistant_id, ordinal, content, embedding, embedding_model)
      values (s_a2, 'pmp', b1, 6, 'probe2', public._kbt_v(9)::extensions.vector, 'gemini-embedding-001');
    select course_id || '/' || coalesce(assistant_id::text, 'null') into e from ai_knowledge_chunks where source_id = s_a2 and ordinal = 6;
    out := out || E'\n' || case when e = 'capm/' || a2 then 'PASS' else 'FAIL' end || ' chunk course/assistant forced from source (' || e || ')';
  exception when others then out := out || E'\nPASS mismatching chunk rejected: ' || sqlerrm; end;
  delete from ai_knowledge_chunks where source_id = s_a2 and ordinal in (5, 6);

  -- ===== approvals (admin)
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  perform public.ai_source_set_approved(s_acw, true, 'ok');
  perform public.ai_source_set_approved(s_a1, true, null);
  perform public.ai_source_set_approved(s_a2, true, null);
  perform public.ai_source_set_approved(s_qa, true, null);
  perform public.ai_source_set_approved(s_bcw, true, null);
  perform public.ai_source_set_approved(s_b1, true, null);
  begin perform public.ai_source_set_approved(s_afail, true, null); out := out || E'\nFAIL approved a failed source';
  exception when others then out := out || E'\nPASS cannot approve failed source: ' || sqlerrm; end;
  begin perform public.ai_source_set_approved(s_apend, true, null); out := out || E'\nFAIL approved a pending source';
  exception when others then out := out || E'\nPASS cannot approve pending source'; end;
  reset role;

  -- ===== ISOLATED retrieval (service_role). Probe = vector 7 = exact match of B, A2 and A1-unapproved chunks.
  set local role service_role;
  v := public._ai_retrieve(a1, public._kbt_v(7)::extensions.vector, 'SECRET-B-COURSEWIDE SECRET-B1-OWN A2 own chunk unapproved', 20, 'gemini-embedding-001');
  reset role;
  select array_agg((x ->> 'source_id')::uuid), array_agg(distinct (select course_id from ai_knowledge_sources where id = (x ->> 'source_id')::uuid))
    into ids, courses from jsonb_array_elements(v -> 'results') x;
  out := out || E'\n' || case when ids <@ array[s_acw, s_a1, s_qa] and not (ids && array[s_bcw, s_b1, s_a2, s_a1u, s_afail, s_apend]) and courses = array['capm']
             and (v ->> 'course_id') = 'capm' then 'PASS' else 'FAIL' end
             || ' A1 retrieval returns only A course-wide + A1 approved+indexed (' || coalesce(array_length(ids, 1), 0) || ' rows, eligible ' || (v ->> 'eligible_chunks') || ')';
  out := out || E'\n' || case when position('SECRET-B' in (v -> 'results')::text) = 0 then 'PASS' else 'FAIL' end || ' no course-B text in A1 results';
  set local role service_role;
  v := public._ai_retrieve(b1, public._kbt_v(2)::extensions.vector, 'A1 own chunk risk registers scope', 20, 'gemini-embedding-001');
  reset role;
  select array_agg((x ->> 'source_id')::uuid) into ids from jsonb_array_elements(v -> 'results') x;
  out := out || E'\n' || case when ids <@ array[s_bcw, s_b1] and array_length(ids, 1) = 2 then 'PASS' else 'FAIL' end || ' B1 retrieval returns only B sources (' || array_length(ids, 1) || ')';
  -- caller-supplied course that disagrees is rejected
  begin
    set local role service_role; perform public._ai_retrieve(a1, public._kbt_v(7)::extensions.vector, 'x', 5, null, 'pmp'); reset role;
    out := out || E'\nFAIL assistant/course mismatch accepted';
  exception when others then reset role; out := out || E'\nPASS assistant/course mismatch rejected: ' || sqlerrm; end;
  begin
    set local role service_role; perform public._ai_retrieve(gen_random_uuid(), public._kbt_v(7)::extensions.vector, 'x'); reset role;
    out := out || E'\nFAIL unknown assistant accepted';
  exception when others then reset role; out := out || E'\nPASS unknown assistant rejected'; end;
  -- other embedding model is excluded
  set local role service_role; v := public._ai_retrieve(a1, public._kbt_v(1)::extensions.vector, 'scope', 20, 'some-other-model'); reset role;
  out := out || E'\n' || case when jsonb_array_length(v -> 'results') = 0 and (v ->> 'other_model_chunks')::int > 0 then 'PASS' else 'FAIL' end
             || ' chunks of another embedding model excluded (other=' || (v ->> 'other_model_chunks') || ')';
  -- lexical leg: Arabic normalization (alef/taa marbuta variants) matches
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  s_file := (public.ai_source_create_text('capm', null, null, null, 'Arabic', 'إدارة المخاطر في المشروع تتطلب سجل مخاطر واضح ومحدث') ->> 'id')::uuid;
  reset role;
  set local role service_role;
  tok := (public._ai_source_claim(s_file, adm) ->> 'claim_token')::uuid;
  perform public._ai_source_replace_chunks(s_file, tok, public._kbt_chunks(400, 'إدارة المخاطر في المشروع تتطلب سجل مخاطر واضح ومحدث'), null, repeat('1', 64), 'gemini-embedding-001');
  reset role;
  update ai_knowledge_sources set approved = true where id = s_file;
  set local role service_role; v := public._ai_retrieve(a1, public._kbt_v(500)::extensions.vector, 'ادارة المخاطر', 20, 'gemini-embedding-001'); reset role;
  select x ->> 'lexical_rank' into e from jsonb_array_elements(v -> 'results') x where (x ->> 'source_id')::uuid = s_file;
  out := out || E'\n' || case when e = '1' then 'PASS' else 'FAIL' end || ' lexical rank 1 for normalized Arabic query (أ/ا, ة/ه)';

  -- ===== reindex replace: no stale chunks, hash change resets approval
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated; perform public.ai_source_request_reindex(s_acw); reset role;
  set local role service_role; v := public._ai_retrieve(a1, public._kbt_v(1)::extensions.vector, 'OLD course-wide', 20, 'gemini-embedding-001'); reset role;
  out := out || E'\n' || case when position(s_acw::text in (v -> 'results')::text) = 0 then 'PASS' else 'FAIL' end || ' source in reindex (updating) is not retrieved';
  set local role service_role;
  tok := (public._ai_source_claim(s_acw, adm) ->> 'claim_token')::uuid;
  c := public._ai_source_replace_chunks(s_acw, tok, public._kbt_chunks(1, 'NEW course-wide A chunk') || jsonb_build_array(jsonb_build_object('ordinal', 1, 'page', 2, 'content', 'NEW second', 'embedding', public._kbt_v(1)::jsonb)),
                                        3, repeat('7', 64), 'gemini-embedding-001');
  reset role;
  select count(*) into n from ai_knowledge_chunks where source_id = s_acw and content like 'OLD%';
  out := out || E'\n' || case when n = 0 and (c ->> 'chunk_count')::int = 2 then 'PASS' else 'FAIL' end || ' reindex replaced chunks atomically (old left: ' || n || ', new: ' || (c ->> 'chunk_count') || ')';
  select approved into ok from ai_knowledge_sources where id = s_acw;
  out := out || E'\n' || case when not ok and (c ->> 'approval_reset')::boolean then 'PASS' else 'FAIL' end || ' content hash change reset approval';
  set local role service_role; v := public._ai_retrieve(a1, public._kbt_v(1)::extensions.vector, 'course-wide', 20, 'gemini-embedding-001'); reset role;
  out := out || E'\n' || case when position(s_acw::text in (v -> 'results')::text) = 0 then 'PASS' else 'FAIL' end || ' unapproved (after reset) source not retrieved';
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated; perform public.ai_source_set_approved(s_acw, true, 're-approved'); reset role;
  set local role service_role; v := public._ai_retrieve(a1, public._kbt_v(1)::extensions.vector, 'course-wide', 20, 'gemini-embedding-001'); reset role;
  out := out || E'\n' || case when position('NEW course-wide' in (v -> 'results')::text) > 0 and position('OLD course-wide' in (v -> 'results')::text) = 0 then 'PASS' else 'FAIL' end
             || ' after re-approval only NEW content is retrieved';
  -- same hash keeps approval
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated; perform public.ai_source_request_reindex(s_bcw); reset role;
  set local role service_role;
  tok := (public._ai_source_claim(s_bcw, adm) ->> 'claim_token')::uuid;
  c := public._ai_source_replace_chunks(s_bcw, tok, public._kbt_chunks(7, 'SECRET-B-COURSEWIDE chunk'), null, repeat('f', 64), 'gemini-embedding-001');
  reset role;
  select approved into ok from ai_knowledge_sources where id = s_bcw;
  out := out || E'\n' || case when ok and not (c ->> 'approval_reset')::boolean then 'PASS' else 'FAIL' end || ' same content hash keeps approval';

  -- ===== delete removes chunks at once
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated; c := public.ai_source_delete(s_a1); reset role;
  select count(*) into n from ai_knowledge_chunks where source_id = s_a1;
  set local role service_role; v := public._ai_retrieve(a1, public._kbt_v(2)::extensions.vector, 'A1 own chunk', 20, 'gemini-embedding-001'); reset role;
  out := out || E'\n' || case when n = 0 and position(s_a1::text in (v -> 'results')::text) = 0 and (c ->> 'cleanup_job') is null then 'PASS' else 'FAIL' end
             || ' delete: chunks gone (' || n || '), not retrieved, no storage job for a text source';

  -- ===== uploaded file: register (fake storage object, rolled back) / validation / delete -> cleanup job
  insert into storage.objects (bucket_id, name, metadata) values ('ai-knowledge', fpath, jsonb_build_object('size', 2048, 'mimetype', 'application/pdf'));
  insert into storage.objects (bucket_id, name, metadata) values ('ai-knowledge', replace(fpath, 'capm/', 'pmp/'), jsonb_build_object('size', 2048, 'mimetype', 'application/pdf'));
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  s_file := (public.ai_source_register_file('capm', a2, null, null, 'PDF', fpath, 'ملف المحاضرة.pdf', 'application/pdf', 2048) ->> 'id')::uuid;
  out := out || E'\nPASS register_file accepted a valid upload';
  begin perform public.ai_source_register_file('capm', null, null, null, 'x', replace(fpath, 'capm/', 'pmp/'), 'a.pdf', 'application/pdf', 2048); out := out || E'\nFAIL path of another course accepted';
  exception when others then out := out || E'\nPASS path prefix of another course rejected: ' || sqlerrm; end;
  begin perform public.ai_source_register_file('capm', null, null, null, 'x', fpath, 'a.pdf', 'application/pdf', 2048); out := out || E'\nFAIL duplicate path accepted';
  exception when others then out := out || E'\nPASS duplicate path rejected'; end;
  begin perform public.ai_source_register_file('capm', null, null, null, 'x', 'capm/' || gen_random_uuid() || '/file.pdf', 'a.pdf', 'application/pdf', 1); out := out || E'\nFAIL missing object accepted';
  exception when others then out := out || E'\nPASS object not in storage rejected'; end;
  begin perform public.ai_source_register_file('capm', null, null, null, 'x', replace(fpath, '.pdf', '.exe'), 'a.exe', 'application/x-msdownload', 1); out := out || E'\nFAIL exe accepted';
  exception when others then out := out || E'\nPASS non-allowed type rejected'; end;
  c := public.ai_source_delete(s_file);
  reset role;
  out := out || E'\n' || case when (c ->> 'cleanup_job') is not null then 'PASS' else 'FAIL' end || ' deleting an uploaded file queues storage cleanup';
  set local role service_role; v := public._ai_cleanup_claim(10); reset role;
  out := out || E'\n' || case when position(fpath in v::text) > 0 then 'PASS' else 'FAIL' end || ' cleanup claim returns the path';
  set local role service_role; c := public._ai_cleanup_claim(10); reset role;
  out := out || E'\n' || case when position(fpath in c::text) = 0 then 'PASS' else 'FAIL' end || ' second cleanup claim does not return the same job';

  -- ===== lesson file import
  insert into lesson_files (unit, lesson_idx, storage_path, file_name, mime_type, size_bytes) values ('capm-pm101', 0, 'capm-pm101/x/slides.pptx', 'slides.pptx',
     'application/vnd.openxmlformats-officedocument.presentationml.presentation', 1000) returning id into lf;
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  begin perform public.ai_source_import_lesson_file(lf, 'capm', null, null); out := out || E'\nFAIL pptx imported';
  exception when others then out := out || E'\nPASS unsupported lesson file type rejected'; end;
  reset role;
  insert into lesson_files (unit, lesson_idx, storage_path, file_name, mime_type, size_bytes) values ('capm-pm101', 0, 'capm-pm101/x/notes.pdf', 'notes.pdf', 'application/pdf', 1000) returning id into lf;
  set local role authenticated;
  v := public.ai_kb_course_material('capm');
  out := out || E'\n' || case when position(lf::text in (v -> 'files')::text) > 0 and jsonb_array_length(v -> 'units') = 2 and jsonb_array_length(v -> 'lectures') > 0 then 'PASS' else 'FAIL' end
             || ' ai_kb_course_material lists units/lectures/files of the course (units ' || jsonb_array_length(v -> 'units') || ', lectures ' || jsonb_array_length(v -> 'lectures') || ')';
  v := public.ai_kb_course_material('pmp');
  out := out || E'\n' || case when position(lf::text in (v -> 'files')::text) = 0 then 'PASS' else 'FAIL' end || ' course B material does not list course A lesson files';
  v := public.ai_source_import_lesson_file(lf, 'capm', a1, null);
  begin perform public.ai_source_import_lesson_file(lf, 'capm', b1, null); out := out || E'\nFAIL lesson file imported into another course assistant';
  exception when others then out := out || E'\nPASS lesson file cannot be attached to an assistant of another course'; end;
  begin perform public.ai_source_import_lesson_file(lf, 'pmp', null, null); out := out || E'\nFAIL course-A unit file imported into course B';
  exception when others then out := out || E'\nPASS lesson file of a course-A unit cannot be imported into course B: ' || sqlerrm; end;
  c := public.ai_source_delete((v ->> 'id')::uuid);
  out := out || E'\n' || case when v ->> 'kind' = 'lesson_file' and v ->> 'storage_bucket' = 'lesson-files' and v ->> 'unit_id' = 'capm-pm101' and (v ->> 'lesson_idx') = '0'
             and (c ->> 'cleanup_job') is null then 'PASS' else 'FAIL' end
             || ' lesson_file import references lesson-files with its lecture; delete queues NO storage deletion';
  -- lecture link validation
  v := public.ai_source_create_text('capm', null, 'capm-pm101', 0, 'Lecture-linked', 'Text linked to the first lecture of unit capm-pm101.');
  out := out || E'\n' || case when v ->> 'unit_id' = 'capm-pm101' then 'PASS' else 'FAIL' end || ' text source linked to a lecture of the course';
  begin perform public.ai_source_create_text('capm', null, 'pm101', 0, 'x', 'Unit pm101 belongs to course pmp, not capm.'); out := out || E'\nFAIL unit of another course accepted';
  exception when others then out := out || E'\nPASS unit of another course rejected: ' || sqlerrm; end;
  begin perform public.ai_source_create_text('capm', null, 'capm-pm101', 9999, 'x', 'Lecture index that does not exist in the unit.'); out := out || E'\nFAIL missing lecture accepted';
  exception when others then out := out || E'\nPASS missing lecture rejected'; end;
  begin perform public.ai_source_update_meta((v ->> 'id')::uuid, '{"unit_id":"capm-pm101"}'); out := out || E'\nFAIL half lecture accepted';
  exception when others then out := out || E'\nPASS unit without lesson rejected'; end;
  c := public.ai_source_update_meta((v ->> 'id')::uuid, jsonb_build_object('unit_id', null, 'lesson_idx', null, 'assistant_id', a2));
  reset role;
  out := out || E'\n' || case when c ->> 'unit_id' is null and (c ->> 'assistant_id')::uuid = a2 then 'PASS' else 'FAIL' end || ' update_meta clears lecture and sets assistant';

  -- ===== stats / overview / assistants list / usage log
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  v := public.ai_overview_stats(null, null, 'UTC'); c := public.ai_sources_stats(null);
  reset role;
  out := out || E'\n' || case when jsonb_typeof(v -> 'knowledge_sources') = 'number' and (v -> 'knowledge' ->> 'failed')::int >= 1 and (v -> 'knowledge' ->> 'indexed')::int >= 1
             and not (v -> 'not_available' ? 'knowledge_sources') then 'PASS' else 'FAIL' end
             || ' overview knowledge numbers real: ' || (v -> 'knowledge')::text;
  out := out || E'\nINFO sources_stats: ' || c::text;
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated; v := public.ai_assistants_list(); reset role;
  select (x ->> 'knowledge_sources') || '/' || (x ->> 'knowledge_ready') into e from jsonb_array_elements(v) x where (x ->> 'id')::uuid = a2;
  out := out || E'\nINFO A2 knowledge_sources/ready: ' || coalesce(e, 'null');
  set local role service_role;
  v := public._ai_log_usage(jsonb_build_object('provider', 'google', 'model', 'gemini-embedding-001', 'kind', 'embed', 'ok', true, 'input_tokens', 123, 'tokens_estimated', true, 'assistant_id', a1));
  reset role;
  select tokens_estimated::text into e from ai_usage_logs where id = (v ->> 'id')::bigint;
  out := out || E'\n' || case when e = 'true' then 'PASS' else 'FAIL' end || ' usage log stores tokens_estimated';
  select count(*) into n from ai_system_logs where source = 'ai-knowledge' and event in ('source_processing', 'source_indexed', 'source_failed') and created_at > now() - interval '1 minute';
  out := out || E'\nINFO ai-knowledge system log rows in this tx: ' || n;

  raise exception 'RESULTS:%', out;
end $t$;
