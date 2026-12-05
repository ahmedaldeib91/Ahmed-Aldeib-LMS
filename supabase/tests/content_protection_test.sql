-- Live test (rolls back everything): run in one batch; the result is in the RAISE EXCEPTION message.
do $$
declare l uuid; a uuid; r jsonb; res text := ''; n int; ok boolean;
begin
  select id into l from profiles where role = 'learner' limit 1;
  select id into a from profiles where role = 'admin' limit 1;
  -- learner
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || 'cfg=' || ((content_protection_config() ->> 'enabled')) || ';';
  r := log_security_event('copy_attempt', 'capm-pm101', 1, '{"surface":"lesson","text":"SECRET COPIED"}'::jsonb, '#/lesson/capm-pm101/1?x=1');
  res := res || 'log1=' || (r ->> 'logged') || ';';
  r := log_security_event('copy_attempt', 'capm-pm101', 1); res := res || 'dup=' || (r ->> 'reason') || ';';
  begin perform log_security_event('hack'); res := res || 'badtype=ALLOWED;'; exception when others then res := res || 'badtype=' || sqlstate || ';'; end;
  begin perform count(*) from security_events; res := res || 'select=ALLOWED;'; exception when others then res := res || 'select=' || sqlstate || ';'; end;
  begin insert into security_events (user_id, event_type) values (l, 'copy_attempt'); res := res || 'insert=ALLOWED;'; exception when others then res := res || 'insert=' || sqlstate || ';'; end;
  begin delete from security_events; res := res || 'delete=ALLOWED;'; exception when others then res := res || 'delete=' || sqlstate || ';'; end;
  begin perform admin_security_summary('{}'); res := res || 'sum=ALLOWED;'; exception when others then res := res || 'sum=' || sqlstate || ';'; end;
  begin perform admin_security_events('{}'); res := res || 'ev=ALLOWED;'; exception when others then res := res || 'ev=' || sqlstate || ';'; end;
  begin perform admin_content_protection_save('{"enabled":false}'); res := res || 'save=ALLOWED;'; exception when others then res := res || 'save=' || sqlstate || ';'; end;
  -- distinct events to trigger repeated_violation (different lessons avoid dedup)
  for n in 2..6 loop perform log_security_event('select_attempt', 'capm-pm101', n); end loop;
  reset role;
  select count(*) into n from security_events where user_id = l and event_type = 'repeated_violation'; res := res || 'repeated=' || n || ';';
  select count(*) into n from security_events where user_id = l and meta ? 'text'; res := res || 'textleak=' || n || ';';
  -- rate limit: 20/min
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  set local role authenticated;
  for n in 10..40 loop r := log_security_event('print_attempt', 'capm-pm101', n); end loop;
  res := res || 'ratelimit=' || (r ->> 'reason') || ';';
  reset role;
  -- admin
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := admin_security_summary('{}'); res := res || 'admin_total=' || (r ->> 'total') || ';types=' || jsonb_array_length(r -> 'by_type') || ';';
  r := admin_security_events('{"q":"@","limit":3}'); res := res || 'admin_rows=' || jsonb_array_length(r -> 'rows') || ';next=' || coalesce(r ->> 'next', 'null') || ';';
  r := admin_content_protection_save('{"warn_seconds":9,"log_events":{"print":false}}'); res := res || 'save_warn=' || (r ->> 'warn_seconds') || ';';
  begin perform admin_content_protection_save('{"warn_seconds":1}'); res := res || 'badwarn=ALLOWED;'; exception when others then res := res || 'badwarn=' || sqlstate || ';'; end;
  r := log_security_event('print_attempt'); res := res || 'admin_log=' || coalesce(r ->> 'reason', 'x') || ';';
  raise exception 'RESULTS:%', res;
end $$;
