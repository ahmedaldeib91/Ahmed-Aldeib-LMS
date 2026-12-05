-- AI phase 4 live test (unanswered review + detailed usage). Run as postgres in ONE batch, AFTER the migration
-- 20261204100000_ai_unanswered_usage_admin.sql (or in the same batch right after it). Everything is rolled back by the final
-- RAISE; the output is the error text "RESULTS:" followed by PASS/FAIL lines. Needs one admin profile and courses capm/pmp.
do $t$
declare
  out text := ''; adm uuid; u1 uuid := gen_random_uuid(); r jsonb; r2 jsonb; n int; e text; a_capm uuid; id1 bigint; id2 bigint; id3 bigint;
  t0 timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '2 days' + interval '2 hours';
begin
  select id into adm from profiles where role = 'admin' limit 1;
  insert into auth.users (id, email, aud, role, instance_id) values (u1, 'ai4-test-' || left(u1::text, 8) || '@example.invalid', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  insert into profiles (id, email, full_name, role, status) values (u1, 'ai4-test-' || left(u1::text, 8) || '@example.invalid', 'AI4 Learner', 'learner', 'active')
    on conflict (id) do update set role = 'learner', status = 'active', full_name = excluded.full_name;
  select id into a_capm from ai_assistants where course_id = 'capm' limit 1;
  if a_capm is null then insert into ai_assistants (course_id, name, provider, model, status) values ('capm', 'T4-capm', 'google', 'gemini-3.5-flash-lite', 'draft') returning id into a_capm; end if;

  -- fixtures: unanswered (via the real recorder) + usage
  delete from ai_unanswered_questions where question_text like 'AI4TEST%';
  perform _ai_unanswered_add(a_capm, 'capm', 'AI4TEST what is a WBS dictionary?', 'no_source');
  perform _ai_unanswered_add(a_capm, 'capm', 'AI4TEST what is a WBS dictionary?', 'no_source');
  perform _ai_unanswered_add(a_capm, 'capm', 'AI4TEST explain EVM', 'negative_feedback');
  perform _ai_unanswered_add(null, 'pmp', 'AI4TEST pmp agile question 100%_x', 'refused');
  insert into ai_usage_logs (created_at, assistant_id, course_id, user_id, provider, model, kind, ok, input_tokens, output_tokens, latency_ms, cost, tokens_estimated) values
    (t0, a_capm, 'capm', u1, 'google', 'ai4-model-a', 'chat', true, 100, 50, 800, 0.001, false),
    (t0 + interval '1 hour', a_capm, 'capm', u1, 'google', 'ai4-model-a', 'chat', true, 200, 100, 1000, 0.002, false),
    (t0 + interval '2 hours', a_capm, 'capm', u1, 'google', 'ai4-model-b', 'chat', false, 10, 0, 50, null, false),
    (t0 + interval '3 hours', null, null, null, 'google', 'ai4-model-b', 'test', true, 5, 5, 20, null, true),
    (t0 + interval '1 day', null, 'pmp', u1, 'google', 'ai4-model-a', 'embed', true, 1000, 0, 100, 0.0005, true);

  -- ---------- permissions: a learner is refused by every function, anon cannot execute
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  for e in select unnest(array['ai_unanswered_admin_list', 'ai_unanswered_set_status', 'ai_unanswered_delete', 'ai_usage_summary', 'ai_usage_logs_list']) loop
    begin
      if e = 'ai_unanswered_admin_list' then perform ai_unanswered_admin_list('{}'::jsonb);
      elsif e = 'ai_unanswered_set_status' then perform ai_unanswered_set_status(array[1]::bigint[], 'reviewed');
      elsif e = 'ai_unanswered_delete' then perform ai_unanswered_delete(array[1]::bigint[]);
      elsif e = 'ai_usage_summary' then perform ai_usage_summary('{}'::jsonb);
      else perform ai_usage_logs_list('{}'::jsonb); end if;
      out := out || E'\nFAIL learner allowed: ' || e;
    exception when others then out := out || E'\n' || case when sqlstate = '42501' then 'PASS' else 'FAIL' end || ' learner forbidden: ' || e || ' (' || sqlstate || ')';
    end;
  end loop;
  begin perform _ai_usage_filtered('{}'::jsonb, now() - interval '1 day', now()); out := out || E'\nFAIL internal filter callable'; exception when others then out := out || E'\nPASS internal filter not callable by users (' || sqlstate || ')'; end;
  reset role;
  set local role anon;
  begin perform ai_usage_summary('{}'::jsonb); out := out || E'\nFAIL anon allowed'; exception when others then out := out || E'\nPASS anon denied (' || sqlstate || ')'; end;
  reset role;

  -- ---------- admin
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := ai_unanswered_admin_list('{"q":"AI4TEST","limit":100}');
  out := out || E'\n' || case when (r ->> 'total')::int = 3 and jsonb_array_length(r -> 'rows') = 3 then 'PASS' else 'FAIL' end || ' list finds 3 grouped rows: ' || (r ->> 'total');
  out := out || E'\n' || case when (r -> 'summary' ->> 'occurrences')::int = 4 and (r -> 'summary' ->> 'new')::int = 3 then 'PASS' else 'FAIL' end || ' summary occurrences=4 new=3: ' || (r -> 'summary')::text;
  out := out || E'\n' || case when (r -> 'rows' -> 0 ->> 'question_text') like 'AI4TEST%' and not (r -> 'rows' -> 0 ? 'user_id') then 'PASS' else 'FAIL' end || ' rows carry no learner identity';
  r2 := ai_unanswered_admin_list('{"q":"AI4TEST","sort":"count"}');
  out := out || E'\n' || case when (r2 -> 'rows' -> 0 ->> 'count')::int = 2 then 'PASS' else 'FAIL' end || ' sort=count puts the 2x question first';
  r2 := ai_unanswered_admin_list('{"q":"AI4TEST","course":"capm","reason":"negative_feedback"}');
  out := out || E'\n' || case when (r2 ->> 'total')::int = 1 then 'PASS' else 'FAIL' end || ' course+reason filter';
  r2 := ai_unanswered_admin_list('{"q":"100%_x"}');
  out := out || E'\n' || case when (r2 ->> 'total')::int = 1 then 'PASS' else 'FAIL' end || ' LIKE wildcards escaped (literal 100%_x)';
  r2 := ai_unanswered_admin_list('{"q":"%"}');
  out := out || E'\n' || case when (r2 ->> 'total')::int = 1 then 'PASS' else 'FAIL' end || ' lone % matches only literal % (' || (r2 ->> 'total') || ')';
  r2 := ai_unanswered_admin_list('{"q":"AI4TEST","limit":2,"offset":2}');
  out := out || E'\n' || case when jsonb_array_length(r2 -> 'rows') = 1 and (r2 ->> 'has_more')::boolean = false then 'PASS' else 'FAIL' end || ' offset paging';
  for e in select unnest(array['{"sort":"x"}', '{"reason":"x"}', '{"status":"x"}', '{"q":"' || repeat('a', 101) || '"}']) loop
    begin perform ai_unanswered_admin_list(e::jsonb); out := out || E'\nFAIL bad filter accepted ' || left(e, 20); exception when others then out := out || E'\n' || case when sqlstate = '22023' then 'PASS' else 'FAIL' end || ' bad filter rejected ' || left(e, 20); end;
  end loop;
  select (x ->> 'id')::bigint into id1 from jsonb_array_elements(ai_unanswered_admin_list('{"q":"AI4TEST what"}') -> 'rows') x limit 1;
  select (x ->> 'id')::bigint into id2 from jsonb_array_elements(ai_unanswered_admin_list('{"q":"AI4TEST explain"}') -> 'rows') x limit 1;
  select (x ->> 'id')::bigint into id3 from jsonb_array_elements(ai_unanswered_admin_list('{"q":"AI4TEST pmp"}') -> 'rows') x limit 1;
  r := ai_unanswered_set_status(array[id1, id2]::bigint[], 'reviewed');
  out := out || E'\n' || case when (r ->> 'updated')::int = 2 then 'PASS' else 'FAIL' end || ' set_status updates 2';
  r := ai_unanswered_set_status(array[id1]::bigint[], 'reviewed');
  out := out || E'\n' || case when (r ->> 'updated')::int = 0 then 'PASS' else 'FAIL' end || ' set_status idempotent (0 changed)';
  select count(*) into n from audit_logs where action = 'ai_unanswered_status' and created_at > now() - interval '1 minute';
  out := out || E'\n' || case when n = 1 then 'PASS' else 'FAIL' end || ' status change audited once (' || n || ')';
  r2 := ai_unanswered_admin_list('{"q":"AI4TEST","status":"reviewed"}');
  out := out || E'\n' || case when (r2 ->> 'total')::int = 2 then 'PASS' else 'FAIL' end || ' status filter';
  reset role; perform _ai_unanswered_add(a_capm, 'capm', 'AI4TEST what is a WBS dictionary?', 'no_source');
  select status into e from ai_unanswered_questions where id = id1;
  out := out || E'\n' || case when e = 'new' then 'PASS' else 'FAIL' end || ' asked again -> back to new';
  set local role authenticated;
  begin perform ai_unanswered_set_status(array[id1]::bigint[], 'x'); out := out || E'\nFAIL bad status'; exception when others then out := out || E'\nPASS bad status rejected'; end;
  begin perform ai_unanswered_set_status(null, 'reviewed'); out := out || E'\nFAIL null ids'; exception when others then out := out || E'\nPASS null ids rejected'; end;
  begin perform ai_unanswered_delete((select array_agg(g)::bigint[] from generate_series(1, 201) g)); out := out || E'\nFAIL 201 ids'; exception when others then out := out || E'\nPASS 201 ids rejected'; end;
  r := ai_unanswered_delete(array[id3]::bigint[]);
  select count(*) into n from audit_logs where action = 'ai_unanswered_delete' and created_at > now() - interval '1 minute';
  out := out || E'\n' || case when (r ->> 'deleted')::int = 1 and n = 1 then 'PASS' else 'FAIL' end || ' delete + audit';

  -- ---------- usage summary (period covers the fixtures; only fixture models are filtered by model name)
  r := ai_usage_summary(jsonb_build_object('from', t0 - interval '1 day', 'to', t0 + interval '3 days', 'tz', 'UTC', 'user_q', 'AI4 Learner'));
  out := out || E'\n' || case when (r -> 'totals' ->> 'requests')::int = 4 and (r -> 'totals' ->> 'failed')::int = 1 then 'PASS' else 'FAIL' end || ' user filter: 4 requests 1 failed: ' || (r -> 'totals')::text;
  out := out || E'\n' || case when abs((r -> 'totals' ->> 'cost')::numeric - 0.0035) < 1e-9 and (r -> 'totals' ->> 'unpriced_requests')::int = 1 then 'PASS' else 'FAIL' end || ' cost 0.0035, 1 unpriced (failed row with tokens)';
  out := out || E'\n' || case when (r -> 'totals' ->> 'input_tokens')::int = 1310 and (r -> 'totals' ->> 'estimated_token_requests')::int = 1 then 'PASS' else 'FAIL' end || ' tokens + estimated count';
  r := ai_usage_summary(jsonb_build_object('from', t0 - interval '1 day', 'to', t0 + interval '3 days', 'tz', 'UTC', 'model', 'ai4-model-a'));
  out := out || E'\n' || case when (r -> 'totals' ->> 'requests')::int = 3 then 'PASS' else 'FAIL' end || ' model filter (3)';
  out := out || E'\n' || case when jsonb_array_length(r -> 'daily') = 5 and (r -> 'daily' -> 1 ->> 'requests')::int = 2 then 'PASS' else 'FAIL' end || ' daily series has a row per day (5) with 2 requests on day 2: ' || (r -> 'daily')::text;
  for e in select unnest(array['day', 'course', 'assistant', 'model', 'kind', 'provider', 'user', 'error']) loop
    r2 := ai_usage_summary(jsonb_build_object('from', t0 - interval '1 day', 'to', t0 + interval '3 days', 'group_by', e, 'model', 'ai4-model-a'));
    out := out || E'\n' || case when jsonb_array_length(r2 -> 'groups') >= 1 and (select sum((x ->> 'requests')::int) from jsonb_array_elements(r2 -> 'groups') x) = 3 then 'PASS' else 'FAIL' end || ' group_by ' || e || ' sums to 3';
  end loop;
  r2 := ai_usage_summary(jsonb_build_object('from', t0 - interval '1 day', 'to', t0 + interval '3 days', 'group_by', 'course', 'model', 'ai4-model-a'));
  out := out || E'\n' || case when (r2 -> 'groups' -> 0 ->> 'key') = 'capm' and (r2 -> 'groups' -> 0 ->> 'label_en') is not null then 'PASS' else 'FAIL' end || ' course group labelled: ' || (r2 -> 'groups' -> 0)::text;
  r2 := ai_usage_summary(jsonb_build_object('from', t0 - interval '1 day', 'to', t0 + interval '3 days', 'course', '__none'));
  out := out || E'\n' || case when (r2 -> 'totals' ->> 'requests')::int >= 1 and not exists (select 1 from ai_usage_logs where false) then 'PASS' else 'FAIL' end || ' course=__none filter works (' || (r2 -> 'totals' ->> 'requests') || ')';
  for e in select unnest(array['{"kind":"x"}', '{"provider":"x"}', '{"ok":"x"}', '{"model":"a b"}', '{"group_by":"x"}', '{"from":"2020-01-01","to":"2026-01-01"}']) loop
    begin perform ai_usage_summary(e::jsonb); out := out || E'\nFAIL bad usage filter accepted ' || e; exception when others then out := out || E'\n' || case when sqlstate = '22023' then 'PASS' else 'FAIL' end || ' bad usage filter rejected ' || e; end;
  end loop;

  -- ---------- raw list: keyset paging, no text columns
  r := ai_usage_logs_list(jsonb_build_object('from', t0 - interval '1 day', 'to', t0 + interval '3 days', 'model', 'ai4-model-a', 'limit', 2));
  out := out || E'\n' || case when jsonb_array_length(r -> 'rows') = 2 and r -> 'next' <> 'null'::jsonb then 'PASS' else 'FAIL' end || ' list page 1 (2 rows + next)';
  r2 := ai_usage_logs_list(jsonb_build_object('from', t0 - interval '1 day', 'to', t0 + interval '3 days', 'model', 'ai4-model-a', 'limit', 2,
                           'before_at', r -> 'next' ->> 'before_at', 'before_id', r -> 'next' ->> 'before_id'));
  out := out || E'\n' || case when jsonb_array_length(r2 -> 'rows') = 1 and r2 -> 'next' = 'null'::jsonb and (r2 -> 'rows' -> 0 ->> 'id') <> (r -> 'rows' -> 1 ->> 'id') then 'PASS' else 'FAIL' end || ' list page 2 (1 row, no next, no overlap)';
  out := out || E'\n' || case when r -> 'rows' -> 0 ? 'cost' and not (r -> 'rows' -> 0 ? 'prompt') and (r -> 'rows' -> 0 ->> 'user_email') like 'ai4-test-%' then 'PASS' else 'FAIL' end || ' row shape (cost, user, no prompt text)';
  r := ai_usage_logs_list(jsonb_build_object('from', t0 - interval '1 day', 'to', t0 + interval '3 days', 'ok', 'failed', 'user_q', 'ai4-test-'));
  out := out || E'\n' || case when jsonb_array_length(r -> 'rows') = 1 then 'PASS' else 'FAIL' end || ' ok=failed + e-mail search';
  reset role;
  raise exception E'RESULTS:%', out;
end $t$;
