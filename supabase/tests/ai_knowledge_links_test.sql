-- AI knowledge phase 2b live test: link sources, 50 MiB limits, knowledge settings, resumable job state machine.
-- Run the WHOLE file as ONE batch (Supabase SQL editor / MCP execute_sql) as postgres. Everything (helper functions
-- public._klt_*, fixtures, fake storage rows, sources, jobs, chunks, settings changes) is rolled back by the final RAISE;
-- the output is the error message "RESULTS:" followed by PASS/FAIL lines. Needs one admin and one learner profile and the
-- courses capm / pmp. Re-run ai_knowledge_isolation_test.sql as well (phase-2 isolation must still pass).
create or replace function public._klt_v(k int) returns text language sql as $$
  select '[' || string_agg(case when i = k then '1' else '0.001' end, ',' order by i) || ']' from generate_series(1, 768) i $$;
create or replace function public._klt_chunks(o int, k int, txt text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('ordinal', o, 'page', 1, 'content', txt, 'token_estimate', 10, 'embedding', public._klt_v(k)::jsonb)) $$;

do $t$
declare
  out text := ''; adm uuid; lrn uuid; a1 uuid; b1 uuid; v jsonb; c jsonb; n int; ok boolean; e text; u text;
  s_url uuid; s_txt uuid; s_b uuid; s_f uuid; tok uuid; tok2 uuid; lease uuid; lease2 uuid; seq int; jid uuid;
  adm_claims text; lrn_claims text; p50 text := 'capm/' || gen_random_uuid() || '/file.pdf'; p51 text := 'capm/' || gen_random_uuid() || '/file.pdf';
  snap1 text; snap2 text;
begin
  select id into adm from profiles where role = 'admin' limit 1;
  select id into lrn from profiles where role = 'learner' limit 1;
  adm_claims := json_build_object('sub', adm, 'role', 'authenticated')::text;
  lrn_claims := json_build_object('sub', lrn, 'role', 'authenticated')::text;
  insert into ai_assistants (course_id, name, provider, model) values ('capm', 'T-L-A1', 'google', 'gemini-3.5-flash-lite') returning id into a1;
  insert into ai_assistants (course_id, name, provider, model) values ('pmp', 'T-L-B1', 'google', 'gemini-3.5-flash-lite') returning id into b1;

  -- ===== bucket + size limits
  select file_size_limit into n from storage.buckets where id = 'ai-knowledge';
  out := out || E'\n' || case when n = 52428800 then 'PASS' else 'FAIL' end || ' bucket ai-knowledge file_size_limit = ' || n || ' (50 MiB)';
  insert into storage.objects (bucket_id, name, metadata) values ('ai-knowledge', p50, jsonb_build_object('size', 52428800, 'mimetype', 'application/pdf'));
  insert into storage.objects (bucket_id, name, metadata) values ('ai-knowledge', p51, jsonb_build_object('size', 52428801, 'mimetype', 'application/pdf'));
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  v := public.ai_source_register_file('capm', a1, null, null, 'Big 50 MiB', p50, 'big.pdf', 'application/pdf', 52428800);
  s_f := (v ->> 'id')::uuid;
  out := out || E'\n' || case when (v ->> 'size_bytes')::bigint = 52428800 then 'PASS' else 'FAIL' end || ' register_file accepts exactly 50 MiB';
  begin perform public.ai_source_register_file('capm', a1, null, null, 'Too big', p51, 'big2.pdf', 'application/pdf', 52428801); out := out || E'\nFAIL 50 MiB + 1 accepted';
  exception when others then out := out || E'\nPASS register_file rejects 50 MiB + 1 byte: ' || sqlerrm; end;
  begin perform public.ai_source_replace_file(s_f, p51, 'big2.pdf', 'application/pdf', 52428801); out := out || E'\nFAIL replace_file 50 MiB + 1 accepted';
  exception when others then out := out || E'\nPASS replace_file rejects 50 MiB + 1 byte'; end;
  reset role;
  begin update ai_knowledge_sources set size_bytes = 52428801 where id = s_f; out := out || E'\nFAIL size check allows 50 MiB + 1';
  exception when check_violation then out := out || E'\nPASS size_bytes CHECK caps at 50 MiB'; end;

  -- ===== link sources: validation
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  v := public.ai_source_create_url('capm', a1, null, null, null, '  https://www.pmi.org/learning/library/risk-management  ');
  s_url := (v ->> 'id')::uuid;
  out := out || E'\n' || case when v ->> 'kind' = 'url' and v ->> 'url' = 'https://www.pmi.org/learning/library/risk-management' and v ->> 'title' = 'www.pmi.org/learning/library/risk-management'
             and v ->> 'status' = 'pending' and v ->> 'storage_path' is null then 'PASS' else 'FAIL' end || ' url source created (trimmed, default title, pending)';
  foreach u in array array['ftp://pmi.org/x', 'javascript:alert(1)//x', 'file:///etc/passwd', 'data:text/html,hello', 'http://user:pw@pmi.org/', 'http://pmi.org@127.0.0.1/',
      'https://pmi.org/' || repeat('a', 2050), 'https://pmi.org/a b', 'http://127.0.0.1/admin', 'http://169.254.169.254/latest/meta-data', 'http://[::1]/', 'http://[fd00:ec2::254]/',
      'http://10.0.0.8/', 'http://100.64.1.1/', 'http://2130706433/', 'http://0x7f000001/', 'http://localhost/x', 'http://metadata.google.internal/x', 'http://pmi.org:8080/',
      'http://printer.local/', 'http://intranet/'] loop
    begin perform public.ai_source_create_url('capm', a1, null, null, null, u); out := out || E'\nFAIL accepted bad url ' || left(u, 50);
    exception when others then out := out || E'\nPASS rejected ' || left(u, 45) || ' (' || left(sqlerrm, 60) || ')'; end;
  end loop;
  begin perform public.ai_source_create_url('capm', a1, null, null, null, 'https://www.pmi.org/learning/library/risk-management'); out := out || E'\nFAIL duplicate link accepted';
  exception when unique_violation then out := out || E'\nPASS duplicate link for the same scope rejected'; end;
  v := public.ai_source_create_url('capm', null, null, null, 'Course-wide copy', 'https://www.pmi.org/learning/library/risk-management');
  out := out || E'\n' || case when v ->> 'assistant_id' is null then 'PASS' else 'FAIL' end || ' same link allowed in another scope (course-wide)';
  begin perform public.ai_source_create_url('capm', b1, null, null, null, 'https://pmi.org/x'); out := out || E'\nFAIL assistant of another course accepted';
  exception when others then out := out || E'\nPASS url with assistant of another course rejected'; end;
  -- domain allow-list
  c := public.ai_kb_settings_save('{"url_allowed_domains":["PMI.org", "*.example-docs.org", "pmi.org"]}');
  out := out || E'\n' || case when c -> 'url_allowed_domains' = '["pmi.org", "example-docs.org"]'::jsonb then 'PASS' else 'FAIL' end || ' allow-list normalized: ' || (c -> 'url_allowed_domains')::text;
  v := public.ai_source_create_url('capm', a1, null, null, null, 'https://learn.pmi.org/course');
  out := out || E'\n' || case when v ->> 'id' is not null then 'PASS' else 'FAIL' end || ' allow-listed subdomain accepted';
  begin perform public.ai_source_create_url('capm', a1, null, null, null, 'https://evilpmi.org/x'); out := out || E'\nFAIL non allow-listed site accepted';
  exception when others then out := out || E'\nPASS site outside the allow-list rejected: ' || left(sqlerrm, 70); end;
  begin perform public.ai_kb_settings_save('{"url_allowed_domains":["http://x.com"]}'); out := out || E'\nFAIL bad domain accepted';
  exception when others then out := out || E'\nPASS invalid allow-list entry rejected'; end;
  begin perform public.ai_kb_settings_save('{"max_chunks":6000}'); out := out || E'\nFAIL max_chunks 6000 accepted';
  exception when others then out := out || E'\nPASS max_chunks > 5000 rejected'; end;
  begin perform public.ai_kb_settings_save('{"evil":1}'); out := out || E'\nFAIL unknown setting accepted';
  exception when others then out := out || E'\nPASS unknown setting key rejected'; end;
  c := public.ai_kb_settings_save('{"url_allowed_domains":[], "daily_embed_tokens_per_admin": 500000}');
  v := public.ai_kb_settings_get();
  reset role;
  out := out || E'\n' || case when (v ->> 'daily_embed_tokens_per_admin')::int = 500000 and v -> 'url_allowed_domains' = '[]'::jsonb and (v -> 'hard_limits' ->> 'max_file_bytes')::bigint = 52428800
             then 'PASS' else 'FAIL' end || ' settings saved + read back';
  select count(*) into n from audit_logs where action = 'ai_kb_settings_save' and created_at > now() - interval '1 minute';
  out := out || E'\n' || case when n >= 2 then 'PASS' else 'FAIL' end || ' settings changes audited (2 successful saves; rejected ones roll back) (' || n || ')';
  select count(*) into n from audit_logs where action = 'ai_source_create' and entity_id = s_url::text and details ->> 'kind' = 'url';
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' url creation audited';
  select count(*) into n from ai_processing_jobs where source_id = s_url and action = 'process' and status = 'queued';
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' url creation queues a process job';
  begin insert into ai_knowledge_sources (course_id, kind, title) values ('capm', 'url', 'no url'); out := out || E'\nFAIL url source without url accepted';
  exception when check_violation then out := out || E'\nPASS shape CHECK: url source needs a url'; end;

  -- ===== learner / anon / service_role boundaries on the new functions
  foreach e in array array[
    'select public.ai_source_create_url(''capm'', null, null, null, null, ''https://pmi.org/a'')', 'select public.ai_kb_settings_get()',
    'select public.ai_kb_settings_save(''{}'')', 'select public.ai_source_cancel_processing(''' || s_url || ''')',
    'select public.ai_sources_list(p_usable_by => ''' || a1 || ''')', 'select public._ai_job_lease(''' || s_url || ''')',
    'select public._ai_job_advance(''' || s_url || ''', gen_random_uuid(), 0, ''{}'', ''{}'')', 'select public._ai_source_finish(''' || s_url || ''', gen_random_uuid(), 0, 1, null, null, null, null)',
    'select public._ai_source_set_fetch(''' || s_url || ''', gen_random_uuid(), ''{}'')', 'select public._ai_kb_runtime(null)', 'select * from ai_kb_settings'] loop
    begin
      perform set_config('request.jwt.claims', lrn_claims, true); set local role authenticated; execute e; reset role;
      out := out || E'\nFAIL learner allowed: ' || left(e, 60);
    exception when others then reset role; out := out || E'\nPASS learner blocked (' || sqlstate || '): ' || left(e, 50); end;
  end loop;
  begin set local role anon; perform public.ai_kb_settings_get(); reset role; out := out || E'\nFAIL anon allowed';
  exception when others then reset role; out := out || E'\nPASS anon blocked from ai_kb_settings_get'; end;
  begin set local role service_role; perform public.ai_source_create_url('capm', null, null, null, null, 'https://pmi.org/z'); reset role; out := out || E'\nFAIL service_role ran admin RPC';
  exception when others then reset role; out := out || E'\nPASS service_role cannot run admin RPC ai_source_create_url'; end;
  begin set local role service_role; perform public._ai_kb_swap(s_url, gen_random_uuid(), 1, null, repeat('a', 64), 'm', 1); reset role; out := out || E'\nFAIL _ai_kb_swap callable';
  exception when others then reset role; out := out || E'\nPASS internal _ai_kb_swap not executable by service_role'; end;

  -- ===== resumable job state machine (text source, service role = the worker)
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  s_txt := (public.ai_source_create_text('capm', a1, null, null, 'Batched text', 'Batched content that will be indexed in three batches for the state machine test.') ->> 'id')::uuid;
  s_b := (public.ai_source_create_text('pmp', b1, null, null, 'Course B text', 'Course B content SECRET-B-LINKTEST for isolation.') ->> 'id')::uuid;
  reset role;
  set local role service_role;
  v := public._ai_source_claim(s_txt, adm); tok := (v ->> 'claim_token')::uuid;
  c := public._ai_source_claim(s_txt, adm);
  out := out || E'\n' || case when (v ->> 'ok')::boolean and not (v ->> 'resumed')::boolean and c ->> 'error_code' = 'already_processing' then 'PASS' else 'FAIL' end || ' claim ok, double-claim refused';
  v := public._ai_job_lease(s_txt, 420); lease := (v ->> 'lease')::uuid; seq := (v ->> 'seq')::int;
  c := public._ai_job_lease(s_txt, 420);
  out := out || E'\n' || case when (v ->> 'ok')::boolean and (v ->> 'claim_token')::uuid = tok and c ->> 'code' = 'busy' then 'PASS' else 'FAIL' end || ' lease granted once, second lease busy';
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(0, 11, 'batch one chunk zero'));
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(0, 11, 'batch one chunk zero'));   -- idempotent re-stage
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(1, 12, 'batch one chunk one'));
  begin perform public._ai_job_advance(s_txt, lease, seq + 5, '{"next_ordinal":2}', '{}'); out := out || E'\nFAIL advance with wrong seq accepted';
  exception when others then out := out || E'\nPASS advance with wrong seq refused (CAS)'; end;
  begin perform public._ai_job_advance(s_txt, gen_random_uuid(), seq, '{"next_ordinal":2}', '{}'); out := out || E'\nFAIL advance without the lease accepted';
  exception when others then out := out || E'\nPASS advance without the lease refused'; end;
  v := public._ai_job_advance(s_txt, lease, seq, '{"v":1,"mode":"flat","next_ordinal":2,"model":"gemini-embedding-001"}', '{"chunks_done":2,"phase":"embed","tokens":20}');
  out := out || E'\n' || case when (v ->> 'seq')::int = seq + 1 then 'PASS' else 'FAIL' end || ' advance moves seq and releases the lease';
  begin perform public._ai_job_advance(s_txt, lease, seq, '{"next_ordinal":3}', '{}'); out := out || E'\nFAIL replayed advance accepted';
  exception when others then out := out || E'\nPASS replayed advance (old lease/seq) refused'; end;
  -- partial batches are never retrievable
  reset role;
  select count(*) into n from ai_knowledge_chunks where source_id = s_txt;
  out := out || E'\n' || case when n = 0 then 'PASS' else 'FAIL' end || ' staged batches are not in ai_knowledge_chunks (' || n || ')';
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated;
  begin perform public.ai_source_set_approved(s_txt, true, null); out := out || E'\nFAIL approved a processing source';
  exception when others then out := out || E'\nPASS processing source cannot be approved'; end;
  v := public.ai_sources_list(p_usable_by => a1);
  reset role;
  select x -> 'last_job' into c from jsonb_array_elements(v -> 'rows') x where (x ->> 'id')::uuid = s_txt;
  out := out || E'\n' || case when (c ->> 'chunks_done')::int = 2 and c ->> 'phase' = 'embed' and (c ->> 'batches')::int = 1 and not (c ->> 'lease_active')::boolean
             and (c ->> 'tokens_used')::int = 20 and not (c ? 'cursor') and not (c ? 'lease_id') then 'PASS' else 'FAIL' end || ' list shows progress, no cursor/lease ids: ' || c::text;
  select count(*) into n from jsonb_array_elements(v -> 'rows') x where (x ->> 'course_id') <> 'capm' or ((x ->> 'assistant_id') is not null and (x ->> 'assistant_id')::uuid <> a1);
  out := out || E'\n' || case when n = 0 and jsonb_array_length(v -> 'rows') >= 3 then 'PASS' else 'FAIL' end || ' p_usable_by = own + course-wide of the assistant''s course only (' || jsonb_array_length(v -> 'rows') || ' rows)';
  -- batch 2 leases, stages ordinal 2 + a stray ordinal 3, then fails with a TRANSIENT code -> cursor + staging kept
  set local role service_role;
  v := public._ai_job_lease(s_txt, 420); lease := (v ->> 'lease')::uuid; seq := (v ->> 'seq')::int;
  out := out || E'\n' || case when (v -> 'cursor' ->> 'next_ordinal')::int = 2 then 'PASS' else 'FAIL' end || ' next lease returns the saved cursor';
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(2, 13, 'batch two chunk two'));
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(3, 14, 'stray partial chunk'));
  ok := public._ai_source_fail(s_txt, tok, 'rate_limited', 'provider 429');
  reset role;
  select count(*) into n from ai_knowledge_chunk_staging where source_id = s_txt;
  select (cursor ->> 'next_ordinal')::int into seq from ai_processing_jobs where source_id = s_txt order by created_at desc limit 1;
  out := out || E'\n' || case when ok and n = 4 and seq = 2 then 'PASS' else 'FAIL' end || ' transient failure keeps cursor (next=' || seq || ') and staged rows (' || n || ')';
  perform set_config('request.jwt.claims', adm_claims, true); set local role authenticated; v := public.ai_source_get(s_txt); reset role;
  out := out || E'\n' || case when v ->> 'status' = 'failed' and v ->> 'error_code' = 'rate_limited' and (v -> 'last_job' ->> 'resumable')::boolean then 'PASS' else 'FAIL' end || ' source failed with reason, job resumable';
  -- retry resumes from the cursor: stray ordinal >= next dropped, rest re-keyed to the new token
  set local role service_role;
  v := public._ai_source_claim(s_txt, adm); tok2 := (v ->> 'claim_token')::uuid;
  reset role;
  select count(*) into n from ai_knowledge_chunk_staging where source_id = s_txt and claim_token = tok2;
  out := out || E'\n' || case when (v ->> 'resumed')::boolean and n = 2 and not exists (select 1 from ai_knowledge_chunk_staging where source_id = s_txt and claim_token = tok)
             then 'PASS' else 'FAIL' end || ' retry RESUMES: 2 staged rows re-keyed, partial rows beyond the cursor dropped';
  set local role service_role;
  begin perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(2, 13, 'old token')); out := out || E'\nFAIL old claim token could stage';
  exception when others then out := out || E'\nPASS old claim token cannot stage after resume'; end;
  v := public._ai_job_lease(s_txt, 420); lease := (v ->> 'lease')::uuid; seq := (v ->> 'seq')::int;
  perform public._ai_source_stage_chunks(s_txt, tok2, public._klt_chunks(2, 13, 'batch two chunk two'));
  begin perform public._ai_source_finish(s_txt, lease, seq, 4, null, repeat('1', 64), 'gemini-embedding-001', 100); out := out || E'\nFAIL finish with a gap accepted';
  exception when others then out := out || E'\nPASS finish refuses incomplete staging: ' || left(sqlerrm, 50); end;
  -- stale reclaim: lease expires, heartbeat older than 10 min -> a new claim resumes the same cursor
  reset role;
  update ai_processing_jobs set lease_until = now() - interval '1 minute' where source_id = s_txt and status = 'running';
  update ai_knowledge_sources set processing_started_at = now() - interval '11 minutes' where id = s_txt;
  set local role service_role;
  v := public._ai_source_claim(s_txt, adm); tok := (v ->> 'claim_token')::uuid;
  out := out || E'\n' || case when (v ->> 'ok')::boolean and (v ->> 'resumed')::boolean and tok <> tok2 then 'PASS' else 'FAIL' end || ' stale run reclaimed and resumed';
  begin perform public._ai_source_finish(s_txt, lease, seq, 3, null, repeat('1', 64), 'gemini-embedding-001', 100); out := out || E'\nFAIL stale lease could finish';
  exception when others then out := out || E'\nPASS stale lease cannot finish'; end;
  reset role;
  select count(*) into n from ai_knowledge_chunk_staging where source_id = s_txt;
  out := out || E'\n' || case when n = 2 then 'PASS' else 'FAIL' end || ' resume drops the un-advanced batch (ordinal 2), keeps 0..1 (' || n || ')';
  set local role service_role;
  v := public._ai_job_lease(s_txt, 420); lease := (v ->> 'lease')::uuid; seq := (v ->> 'seq')::int;
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(2, 13, 'batch two chunk two'));
  v := public._ai_source_finish(s_txt, lease, seq, 3, null, repeat('1', 64), 'gemini-embedding-001', 100);
  reset role;
  select count(*) into n from ai_knowledge_chunks where source_id = s_txt;
  out := out || E'\n' || case when (v ->> 'chunk_count')::int = 3 and n = 3 and not exists (select 1 from ai_knowledge_chunk_staging where source_id = s_txt)
             and (select status from ai_knowledge_sources where id = s_txt) = 'indexed'
             and (select status || '/' || coalesce(cursor::text, 'null') from ai_processing_jobs where source_id = s_txt order by created_at desc limit 1) = 'done/null'
             then 'PASS' else 'FAIL' end || ' final batch swaps atomically: 3 chunks, staging empty, job done, cursor cleared';

  -- approval reset only on hash change (same rule for link refresh)
  perform set_config('request.jwt.claims', adm_claims, true);
  set local role authenticated; perform public.ai_source_set_approved(s_txt, true, 'reviewed'); perform public.ai_source_request_reindex(s_txt); reset role;
  set local role service_role;
  tok := (public._ai_source_claim(s_txt, adm) ->> 'claim_token')::uuid;
  v := public._ai_job_lease(s_txt, 420); lease := (v ->> 'lease')::uuid; seq := (v ->> 'seq')::int;
  out := out || E'\n' || case when v -> 'cursor' = 'null'::jsonb or v -> 'cursor' is null then 'PASS' else 'FAIL' end || ' reindex starts from a fresh cursor';
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(0, 11, 'same content'));
  v := public._ai_retrieve(a1, public._klt_v(11)::extensions.vector, 'Batched', 20, 'gemini-embedding-001');
  out := out || E'\n' || case when position('same content' in (v -> 'results')::text) = 0 and not exists (select 1 from jsonb_array_elements(v -> 'results') x where (x ->> 'source_id')::uuid = s_txt)
             then 'PASS' else 'FAIL' end || ' during re-index neither old nor staged chunks are retrievable';
  v := public._ai_source_finish(s_txt, lease, seq, 1, null, repeat('1', 64), 'gemini-embedding-001', 100);
  reset role;
  out := out || E'\n' || case when not (v ->> 'hash_changed')::boolean and (select approved from ai_knowledge_sources where id = s_txt) then 'PASS' else 'FAIL' end || ' same hash: approval kept';
  perform set_config('request.jwt.claims', adm_claims, true); set local role authenticated; perform public.ai_source_request_reindex(s_txt); reset role;
  set local role service_role;
  tok := (public._ai_source_claim(s_txt, adm) ->> 'claim_token')::uuid;
  v := public._ai_job_lease(s_txt, 420); lease := (v ->> 'lease')::uuid; seq := (v ->> 'seq')::int;
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(0, 15, 'changed content'));
  v := public._ai_source_finish(s_txt, lease, seq, 1, null, repeat('2', 64), 'gemini-embedding-001', 100);
  reset role;
  out := out || E'\n' || case when (v ->> 'approval_reset')::boolean and not (select approved from ai_knowledge_sources where id = s_txt) then 'PASS' else 'FAIL' end || ' changed hash: approval reset';

  -- non-transient failure resets the cursor and staging; cancel clears everything; >6 leases without progress fail the run
  perform set_config('request.jwt.claims', adm_claims, true); set local role authenticated; perform public.ai_source_request_reindex(s_txt); reset role;
  set local role service_role;
  tok := (public._ai_source_claim(s_txt, adm) ->> 'claim_token')::uuid;
  v := public._ai_job_lease(s_txt, 420); lease := (v ->> 'lease')::uuid; seq := (v ->> 'seq')::int;
  perform public._ai_source_stage_chunks(s_txt, tok, public._klt_chunks(0, 16, 'x'));
  perform public._ai_job_advance(s_txt, lease, seq, '{"next_ordinal":1}', '{}');
  perform public._ai_source_fail(s_txt, tok, 'content_changed', 'file changed');
  reset role;
  out := out || E'\n' || case when not exists (select 1 from ai_knowledge_chunk_staging where source_id = s_txt)
             and (select cursor from ai_processing_jobs where source_id = s_txt order by created_at desc limit 1) is null then 'PASS' else 'FAIL' end || ' non-transient failure resets cursor + staging';
  set local role service_role;
  v := public._ai_source_claim(s_txt, adm);
  reset role;
  out := out || E'\n' || case when not (v ->> 'resumed')::boolean then 'PASS' else 'FAIL' end || ' retry after non-transient failure starts fresh';
  perform set_config('request.jwt.claims', adm_claims, true); set local role authenticated; v := public.ai_source_cancel_processing(s_txt); reset role;
  out := out || E'\n' || case when v ->> 'status' = 'failed' and v ->> 'error_code' = 'cancelled'
             and (select status || '/' || coalesce(cursor::text, 'null') from ai_processing_jobs where source_id = s_txt order by created_at desc limit 1) = 'failed/null'
             and exists (select 1 from audit_logs where action = 'ai_source_cancel' and entity_id = s_txt::text) then 'PASS' else 'FAIL' end || ' cancel: failed/cancelled, job closed, audited';
  set local role service_role;
  v := public._ai_job_lease(s_txt, 420);
  out := out || E'\n' || case when v ->> 'code' = 'not_processing' then 'PASS' else 'FAIL' end || ' cancelled run cannot be leased';
  v := public._ai_source_claim(s_txt, adm);
  n := 0;
  loop
    v := public._ai_job_lease(s_txt, 30); n := n + 1;
    exit when not (v ->> 'ok')::boolean or n > 10;
    perform public._ai_job_release(s_txt, (v ->> 'lease')::uuid, 'rate_limited: retrying');
  end loop;
  reset role;
  out := out || E'\n' || case when v ->> 'code' = 'retries_exhausted' and n = 7 and (select error_code from ai_knowledge_sources where id = s_txt) = 'batch_retries_exhausted'
             then 'PASS' else 'FAIL' end || ' 7th lease without progress fails the run (resumable)';

  -- ===== link fetch bookkeeping: snapshot path, meta, previous snapshot queued for deletion
  snap1 := 'capm/' || s_url || '/url-0a1b2c3d.txt'; snap2 := 'capm/' || s_url || '/url-0a1b2c3e.pdf';
  insert into storage.objects (bucket_id, name, metadata) values ('ai-knowledge', snap1, '{"size": 1234, "mimetype": "text/plain"}'), ('ai-knowledge', snap2, '{"size": 4321, "mimetype": "application/pdf"}');
  set local role service_role;
  tok := (public._ai_source_claim(s_url, adm) ->> 'claim_token')::uuid;
  v := public._ai_job_lease(s_url, 420); lease := (v ->> 'lease')::uuid;
  begin perform public._ai_source_set_fetch(s_url, lease, jsonb_build_object('path', 'pmp/' || s_url || '/url-0a1b2c3d.txt', 'mime', 'text/plain', 'final_url', 'https://www.pmi.org/x', 'http_status', 200));
    out := out || E'\nFAIL snapshot of another course accepted';
  exception when others then out := out || E'\nPASS snapshot path must be <course>/<source>/url-xxxxxxxx'; end;
  begin perform public._ai_source_set_fetch(s_url, lease, jsonb_build_object('path', snap1, 'mime', 'text/plain', 'final_url', 'http://169.254.169.254/', 'http_status', 200));
    out := out || E'\nFAIL private final_url accepted';
  exception when others then out := out || E'\nPASS private final_url rejected'; end;
  begin perform public._ai_source_set_fetch(s_url, gen_random_uuid(), jsonb_build_object('path', snap1, 'mime', 'text/plain', 'final_url', 'https://www.pmi.org/x', 'http_status', 200));
    out := out || E'\nFAIL set_fetch without lease accepted';
  exception when others then out := out || E'\nPASS set_fetch needs the lease'; end;
  perform public._ai_source_set_fetch(s_url, lease, jsonb_build_object('path', snap1, 'mime', 'text/plain', 'final_url', 'https://www.pmi.org/learning/x', 'http_status', 200, 'page_title', 'Risk <b>page</b>'));
  perform public._ai_source_set_fetch(s_url, lease, jsonb_build_object('path', snap2, 'mime', 'application/pdf', 'final_url', 'https://www.pmi.org/learning/x.pdf', 'http_status', 200));
  perform public._ai_job_advance(s_url, lease, 0, '{"v":1,"mode":"fetched","next_ordinal":0}', '{"phase":"fetch"}');
  v := public._ai_job_lease(s_url, 420); lease := (v ->> 'lease')::uuid; seq := (v ->> 'seq')::int;
  perform public._ai_source_stage_chunks(s_url, tok, public._klt_chunks(0, 21, 'Risk page chunk from a link'));
  perform public._ai_source_finish(s_url, lease, seq, 1, 1, repeat('3', 64), 'gemini-embedding-001', 27);
  reset role;
  select row_to_json(s)::jsonb into v from ai_knowledge_sources s where id = s_url;
  out := out || E'\n' || case when v ->> 'storage_path' = snap2 and v ->> 'mime' = 'application/pdf' and (v ->> 'size_bytes')::int = 4321 and v ->> 'final_url' = 'https://www.pmi.org/learning/x.pdf'
             and (v ->> 'http_status')::int = 200 and v ->> 'fetched_at' is not null and v ->> 'status' = 'indexed' then 'PASS' else 'FAIL' end || ' link indexed with url meta + snapshot';
  select count(*) into n from ai_processing_jobs where source_id = s_url and action = 'delete' and storage_path = snap1 and status = 'queued';
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' previous snapshot queued for storage cleanup';
  -- isolation for link chunks: A1 sees it after approval, course B never
  perform set_config('request.jwt.claims', adm_claims, true); set local role authenticated; perform public.ai_source_set_approved(s_url, true, null); reset role;
  set local role service_role;
  v := public._ai_retrieve(a1, public._klt_v(21)::extensions.vector, 'Risk page', 20, 'gemini-embedding-001');
  c := public._ai_retrieve(b1, public._klt_v(21)::extensions.vector, 'Risk page', 20, 'gemini-embedding-001');
  reset role;
  out := out || E'\n' || case when exists (select 1 from jsonb_array_elements(v -> 'results') x where (x ->> 'source_id')::uuid = s_url and x ->> 'kind' = 'url')
             and not exists (select 1 from jsonb_array_elements(c -> 'results') x where (x ->> 'source_id')::uuid = s_url) then 'PASS' else 'FAIL' end
             || ' approved link retrievable by its course assistant only (course B never sees it)';
  perform set_config('request.jwt.claims', adm_claims, true); set local role authenticated; v := public.ai_source_delete(s_url); reset role;
  out := out || E'\n' || case when (v ->> 'cleanup_job') is not null and exists (select 1 from ai_processing_jobs where id = (v ->> 'cleanup_job')::uuid and storage_path = snap2) then 'PASS' else 'FAIL' end
             || ' deleting a link queues its snapshot for cleanup';

  -- ===== runtime exposes budgets
  set local role service_role; v := public._ai_kb_runtime(adm); reset role;
  out := out || E'\n' || case when (v -> 'cfg' ->> 'daily_embed_tokens_per_admin')::int = 500000 and jsonb_typeof(v -> 'embed_tokens_24h') = 'number' then 'PASS' else 'FAIL' end || ' runtime has budget settings + 24h usage';

  raise exception 'RESULTS:%', out;
end $t$;
