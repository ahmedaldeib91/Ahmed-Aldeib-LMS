-- Live snapshot file for migration 20261204100000_ai_unanswered_usage_admin.sql (AI phase 4).
-- STATUS: APPLIED to production on 2026-12-05 (apply_migration "ai_unanswered_usage_admin"). Afterwards supabase/tests/ai_phase4_test.sql
-- was run against production inside a rolled-back transaction: all checks PASS (permissions, filters, paging, totals, audit).

-- AI Assistant Management, phase 4 (database): review page for unanswered learner questions + detailed usage / cost report.
--
-- ADDITIVE ONLY. No table or column changes (one extra index). Phase 3 already records every unanswered question
-- (ai_unanswered_questions: normalized hash per course + reason, counter) and every provider call (ai_usage_logs:
-- tokens, latency, cost from the price table; never prompt/answer text). This migration adds the ADMIN read/review RPCs.
--
--   ai_unanswered_admin_list(p)        filters (course, assistant, reason, status, text, period), sort (recent | count | oldest),
--                                      offset paging, plus a summary for the same filters. Rows carry NO learner identity
--                                      (the table never stored one): only the normalized question text, reason and counters.
--   ai_unanswered_set_status(ids, s)   mark 1..200 rows 'reviewed' | 'new' (audited: ai_unanswered_status).
--   ai_unanswered_delete(ids)          delete 1..200 rows (audited: ai_unanswered_delete). A question that is asked again is
--                                      simply recorded again.
--   ai_usage_summary(p)                totals, a daily series and a grouped breakdown (day | course | assistant | model | kind |
--                                      provider | user | error) for a period (<= 400 days) with the same filters as the raw list.
--                                      Cost semantics are the overview's: cost = sum of priced requests; "unpriced" = requests
--                                      with tokens but no price row; token counts flagged tokens_estimated are counted separately.
--   ai_usage_logs_list(p)              raw usage rows, keyset paging on (created_at desc, id desc), same filters.
--   _ai_usage_filtered(p, from, to)    internal: validates the shared filter object and returns the matching ai_usage_logs rows.
--
-- Every function checks is_admin() itself (SECURITY DEFINER, EXECUTE: authenticated only). Search strings are LIKE-escaped.
-- Usage rows never contain question or answer text, so the usage pages need no per-view audit; the learner's name/e-mail shown
-- in the by-user grouping is cost attribution only.
--
-- Rollback:
--   drop function if exists public.ai_unanswered_admin_list(jsonb);
--   drop function if exists public.ai_unanswered_set_status(bigint[], text);
--   drop function if exists public.ai_unanswered_delete(bigint[]);
--   drop function if exists public.ai_usage_summary(jsonb);
--   drop function if exists public.ai_usage_logs_list(jsonb);
--   drop function if exists public._ai_usage_filtered(jsonb, timestamptz, timestamptz);
--   drop index if exists public.ai_unanswered_last_idx;

create index if not exists ai_unanswered_last_idx on public.ai_unanswered_questions (last_seen desc, id desc);

-- ============================================================ 1. unanswered questions
-- p: {course?, assistant?, reason? no_source|low_confidence|negative_feedback|refused, status? new|reviewed, q? (text, <= 100),
--     from?, to? (matched on last_seen), sort? recent (default) | count | oldest, limit? 1..100 (50), offset? 0..10000}
-- Returns {summary:{total,new,reviewed,occurrences,by_reason}, rows:[…], total, has_more}; the summary covers ALL rows that
-- match the filters (not just the page).
create or replace function public.ai_unanswered_admin_list(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int; off int; v_q text; v_sort text; r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p := coalesce(p, '{}'::jsonb);
  lim := least(greatest(coalesce(nullif(p ->> 'limit', '')::int, 50), 1), 100);
  off := least(greatest(coalesce(nullif(p ->> 'offset', '')::int, 0), 0), 10000);
  v_sort := coalesce(nullif(p ->> 'sort', ''), 'recent');
  if v_sort not in ('recent', 'count', 'oldest') then raise exception 'invalid input: sort' using errcode = '22023'; end if;
  if nullif(p ->> 'reason', '') is not null and (p ->> 'reason') not in ('no_source', 'low_confidence', 'negative_feedback', 'refused') then
    raise exception 'invalid input: reason' using errcode = '22023';
  end if;
  if nullif(p ->> 'status', '') is not null and (p ->> 'status') not in ('new', 'reviewed') then
    raise exception 'invalid input: status' using errcode = '22023';
  end if;
  v_q := nullif(btrim(coalesce(p ->> 'q', '')), '');
  if length(coalesce(v_q, '')) > 100 then raise exception 'invalid input: search <= 100 characters' using errcode = '22023'; end if;
  v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  with f as (
    select q.* from public.ai_unanswered_questions q
     where (nullif(p ->> 'course', '') is null or q.course_id = p ->> 'course')
       and (nullif(p ->> 'assistant', '') is null or q.assistant_id::text = p ->> 'assistant')
       and (nullif(p ->> 'reason', '') is null or q.reason = p ->> 'reason')
       and (nullif(p ->> 'status', '') is null or q.status = p ->> 'status')
       and (nullif(p ->> 'from', '') is null or q.last_seen >= (p ->> 'from')::timestamptz)
       and (nullif(p ->> 'to', '') is null or q.last_seen < (p ->> 'to')::timestamptz)
       and (v_q is null or q.question_text ilike '%' || v_q || '%')),
  s as (
    select count(*) total, count(*) filter (where status = 'new') n_new, count(*) filter (where status = 'reviewed') n_reviewed,
           coalesce(sum(count), 0) occurrences,
           count(*) filter (where reason = 'no_source') r_no_source, count(*) filter (where reason = 'low_confidence') r_low,
           count(*) filter (where reason = 'negative_feedback') r_neg, count(*) filter (where reason = 'refused') r_refused
      from f),
  pg as (
    select f.*, row_number() over (order by (case when v_sort = 'count' then f.count end) desc nulls last,
                                            (case when v_sort = 'oldest' then f.last_seen end) asc nulls last,
                                            f.last_seen desc, f.id desc) rn
      from f order by rn limit lim offset off)
  select jsonb_build_object(
           'summary', (select jsonb_build_object('total', s.total, 'new', s.n_new, 'reviewed', s.n_reviewed, 'occurrences', s.occurrences,
                         'by_reason', jsonb_build_object('no_source', s.r_no_source, 'low_confidence', s.r_low,
                                                         'negative_feedback', s.r_neg, 'refused', s.r_refused)) from s),
           'total', (select s.total from s),
           'has_more', (select s.total from s) > off + lim,
           'rows', coalesce((select jsonb_agg(jsonb_build_object('id', pg.id, 'course_id', pg.course_id,
                       'course_title_ar', co.title_ar, 'course_title_en', co.title_en,
                       'assistant_id', pg.assistant_id, 'assistant_name', a.name,
                       'question_text', pg.question_text, 'reason', pg.reason, 'count', pg.count,
                       'first_seen', pg.first_seen, 'last_seen', pg.last_seen, 'status', pg.status) order by pg.rn)
                     from pg left join public.courses co on co.id = pg.course_id
                             left join public.ai_assistants a on a.id = pg.assistant_id), '[]'::jsonb))
    into r;
  return r;
end $$;
revoke execute on function public.ai_unanswered_admin_list(jsonb) from public, anon, service_role;
grant execute on function public.ai_unanswered_admin_list(jsonb) to authenticated;

create or replace function public.ai_unanswered_set_status(p_ids bigint[], p_status text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('new', 'reviewed') then raise exception 'invalid input: status' using errcode = '22023'; end if;
  if p_ids is null or cardinality(p_ids) not between 1 and 200 then raise exception 'invalid input: 1 to 200 ids' using errcode = '22023'; end if;
  update public.ai_unanswered_questions set status = p_status where id = any (p_ids) and status is distinct from p_status;
  get diagnostics n = row_count;
  if n > 0 then
    perform public._audit('ai_unanswered_status', 'system', 'ai_unanswered', null, p_status,
      jsonb_build_object('status', p_status, 'changed', n, 'requested', cardinality(p_ids), 'ids', to_jsonb(p_ids)));
  end if;
  return jsonb_build_object('updated', n);
end $$;
revoke execute on function public.ai_unanswered_set_status(bigint[], text) from public, anon, service_role;
grant execute on function public.ai_unanswered_set_status(bigint[], text) to authenticated;

create or replace function public.ai_unanswered_delete(p_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) not between 1 and 200 then raise exception 'invalid input: 1 to 200 ids' using errcode = '22023'; end if;
  delete from public.ai_unanswered_questions where id = any (p_ids);
  get diagnostics n = row_count;
  if n > 0 then
    perform public._audit('ai_unanswered_delete', 'system', 'ai_unanswered', null, null,
      jsonb_build_object('deleted', n, 'requested', cardinality(p_ids), 'ids', to_jsonb(p_ids)));
  end if;
  return jsonb_build_object('deleted', n);
end $$;
revoke execute on function public.ai_unanswered_delete(bigint[]) from public, anon, service_role;
grant execute on function public.ai_unanswered_delete(bigint[]) to authenticated;

-- ============================================================ 2. detailed usage
-- Shared filter. p: {course? (course id, or '__none' = requests not linked to a course), assistant?, provider?, model?,
--   kind? test|chat|embed|admin, ok? ok|failed, user_q? (learner/admin name or e-mail, <= 100)}.
create or replace function public._ai_usage_filtered(p jsonb, p_from timestamptz, p_to timestamptz)
returns setof public.ai_usage_logs language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uq text; v_model text;
begin
  p := coalesce(p, '{}'::jsonb);
  if nullif(p ->> 'kind', '') is not null and (p ->> 'kind') not in ('test', 'chat', 'embed', 'admin') then raise exception 'invalid input: kind' using errcode = '22023'; end if;
  if nullif(p ->> 'provider', '') is not null and (p ->> 'provider') not in ('google', 'openai', 'anthropic') then raise exception 'invalid input: provider' using errcode = '22023'; end if;
  if nullif(p ->> 'ok', '') is not null and (p ->> 'ok') not in ('ok', 'failed') then raise exception 'invalid input: ok' using errcode = '22023'; end if;
  v_model := nullif(btrim(coalesce(p ->> 'model', '')), '');
  if v_model is not null and v_model !~ '^[A-Za-z0-9._:-]{1,80}$' then raise exception 'invalid input: model' using errcode = '22023'; end if;
  v_uq := nullif(btrim(coalesce(p ->> 'user_q', '')), '');
  if length(coalesce(v_uq, '')) > 100 then raise exception 'invalid input: search <= 100 characters' using errcode = '22023'; end if;
  v_uq := replace(replace(replace(v_uq, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select u.* from public.ai_usage_logs u
     where u.created_at >= p_from and u.created_at < p_to
       and (nullif(p ->> 'course', '') is null or (p ->> 'course' = '__none' and u.course_id is null) or u.course_id = p ->> 'course')
       and (nullif(p ->> 'assistant', '') is null or u.assistant_id::text = p ->> 'assistant')
       and (nullif(p ->> 'provider', '') is null or u.provider = p ->> 'provider')
       and (nullif(p ->> 'kind', '') is null or u.kind = p ->> 'kind')
       and (v_model is null or u.model = v_model)
       and (nullif(p ->> 'ok', '') is null or (p ->> 'ok' = 'ok' and u.ok) or (p ->> 'ok' = 'failed' and not u.ok))
       and (v_uq is null or exists (select 1 from public.profiles pr where pr.id = u.user_id
                                      and (pr.full_name ilike '%' || v_uq || '%' or pr.email ilike '%' || v_uq || '%')));
end $$;
revoke execute on function public._ai_usage_filtered(jsonb, timestamptz, timestamptz) from public, anon, authenticated, service_role;

-- p: shared filter + {from?, to? (default: last 30 days; at most 400 days), tz?, group_by? day (default) | course | assistant |
--   model | kind | provider | user | error}.
-- Returns {range, totals, daily:[{day,requests,ok,failed,input_tokens,output_tokens,cost,unpriced}], group_by, groups:[…], truncated}.
-- groups: {key, label_ar, label_en, sub, requests, ok, failed, input_tokens, output_tokens, cost, unpriced, avg_latency_ms, estimated}
--   (key '' = the row had no value, e.g. no course). At most 400 groups, ordered by day asc, otherwise cost desc then requests desc.
create or replace function public.ai_usage_summary(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_to timestamptz; v_from timestamptz; v_tz text := 'UTC'; v_by text; r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p := coalesce(p, '{}'::jsonb);
  v_to := coalesce(nullif(p ->> 'to', '')::timestamptz, now());
  v_from := coalesce(nullif(p ->> 'from', '')::timestamptz, v_to - interval '30 days');
  if v_from >= v_to then raise exception 'invalid range: from must be before to' using errcode = '22023'; end if;
  if v_to - v_from > interval '400 days' then raise exception 'invalid range: at most 400 days' using errcode = '22023'; end if;
  if nullif(p ->> 'tz', '') is not null and exists (select 1 from pg_timezone_names where name = p ->> 'tz') then v_tz := p ->> 'tz'; end if;
  v_by := coalesce(nullif(p ->> 'group_by', ''), 'day');
  if v_by not in ('day', 'course', 'assistant', 'model', 'kind', 'provider', 'user', 'error') then raise exception 'invalid input: group_by' using errcode = '22023'; end if;
  with f as (select * from public._ai_usage_filtered(p, v_from, v_to)),
  t as (
    select count(*) requests, count(*) filter (where ok) ok, count(*) filter (where not ok) failed,
           coalesce(sum(input_tokens), 0) tin, coalesce(sum(output_tokens), 0) tout, coalesce(sum(cost), 0) cost,
           count(*) filter (where cost is not null) priced,
           count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0) unpriced,
           coalesce(sum(coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) filter (where cost is null), 0) unpriced_tokens,
           round(avg(latency_ms) filter (where ok)) lat, count(*) filter (where tokens_estimated) est
      from f),
  g as (
    select case v_by when 'day' then (f.created_at at time zone v_tz)::date::text
                     when 'course' then coalesce(f.course_id, '')
                     when 'assistant' then coalesce(f.assistant_id::text, '')
                     when 'model' then coalesce(f.provider || '/' || f.model, f.provider)
                     when 'kind' then f.kind
                     when 'provider' then f.provider
                     when 'user' then coalesce(f.user_id::text, '')
                     else coalesce(f.error_code, '') end as k,
           count(*) requests, count(*) filter (where f.ok) ok, count(*) filter (where not f.ok) failed,
           coalesce(sum(f.input_tokens), 0) tin, coalesce(sum(f.output_tokens), 0) tout, coalesce(sum(f.cost), 0) cost,
           count(*) filter (where f.cost is null and (coalesce(f.input_tokens, 0) + coalesce(f.output_tokens, 0)) > 0) unpriced,
           round(avg(f.latency_ms) filter (where f.ok)) lat, count(*) filter (where f.tokens_estimated) est
      from f group by 1),
  gl as (
    select g.*, row_number() over (order by (case when v_by = 'day' then g.k end) asc nulls last, g.cost desc, g.requests desc, g.k) rn
      from g),
  gp as (select * from gl where rn <= 400)
  select jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to, 'tz', v_tz),
    'totals', (select jsonb_build_object('requests', t.requests, 'ok', t.ok, 'failed', t.failed, 'input_tokens', t.tin, 'output_tokens', t.tout,
                  'cost', t.cost, 'currency', 'USD', 'priced_requests', t.priced, 'unpriced_requests', t.unpriced, 'unpriced_tokens', t.unpriced_tokens,
                  'avg_latency_ms', t.lat, 'estimated_token_requests', t.est) from t),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day::date, 'requests', coalesce(x.requests, 0), 'ok', coalesce(x.ok, 0),
                'failed', coalesce(x.failed, 0), 'input_tokens', coalesce(x.tin, 0), 'output_tokens', coalesce(x.tout, 0),
                'cost', coalesce(x.cost, 0), 'unpriced', coalesce(x.unpriced, 0)) order by d.day), '[]'::jsonb)
              from generate_series((v_from at time zone v_tz)::date, ((v_to - interval '1 microsecond') at time zone v_tz)::date, interval '1 day') d(day)
              left join (select (created_at at time zone v_tz)::date as day, count(*) requests, count(*) filter (where ok) ok,
                                count(*) filter (where not ok) failed, sum(input_tokens) tin, sum(output_tokens) tout, sum(cost) cost,
                                count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0) unpriced
                           from f group by 1) x on x.day = d.day::date),
    'group_by', v_by,
    'groups', coalesce((select jsonb_agg(jsonb_build_object('key', gp.k,
                  'label_ar', case v_by when 'course' then co.title_ar when 'assistant' then a.name when 'user' then pr.full_name end,
                  'label_en', case v_by when 'course' then co.title_en when 'assistant' then a.name when 'user' then pr.full_name end,
                  'sub', case v_by when 'assistant' then a.course_id when 'user' then pr.email end,
                  'requests', gp.requests, 'ok', gp.ok, 'failed', gp.failed, 'input_tokens', gp.tin, 'output_tokens', gp.tout,
                  'cost', gp.cost, 'unpriced', gp.unpriced, 'avg_latency_ms', gp.lat, 'estimated', gp.est) order by gp.rn)
                from gp left join public.courses co on v_by = 'course' and co.id = gp.k
                        left join public.ai_assistants a on v_by = 'assistant' and a.id::text = gp.k
                        left join public.profiles pr on v_by = 'user' and pr.id::text = gp.k), '[]'::jsonb),
    'truncated', (select count(*) > 400 from gl),
    'generated_at', now())
    into r;
  return r;
end $$;
revoke execute on function public.ai_usage_summary(jsonb) from public, anon, service_role;
grant execute on function public.ai_usage_summary(jsonb) to authenticated;

-- Raw rows. p: shared filter + {from?, to? (same defaults/limits as the summary), before_at?, before_id?, limit? 1..100 (50)}.
-- Returns {rows, next:{before_at, before_id}|null}.
create or replace function public.ai_usage_logs_list(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_to timestamptz; v_from timestamptz; lim int; v_rows jsonb; n int; v_last jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p := coalesce(p, '{}'::jsonb);
  v_to := coalesce(nullif(p ->> 'to', '')::timestamptz, now());
  v_from := coalesce(nullif(p ->> 'from', '')::timestamptz, v_to - interval '30 days');
  if v_from >= v_to then raise exception 'invalid range: from must be before to' using errcode = '22023'; end if;
  if v_to - v_from > interval '400 days' then raise exception 'invalid range: at most 400 days' using errcode = '22023'; end if;
  lim := least(greatest(coalesce(nullif(p ->> 'limit', '')::int, 50), 1), 100);
  with f as (
    select u.* from public._ai_usage_filtered(p, v_from, v_to) u
     where nullif(p ->> 'before_at', '') is null
        or (u.created_at, u.id) < ((p ->> 'before_at')::timestamptz, coalesce(nullif(p ->> 'before_id', '')::bigint, 9223372036854775807))
     order by u.created_at desc, u.id desc
     limit lim + 1)
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'created_at', f.created_at, 'kind', f.kind, 'provider', f.provider, 'model', f.model,
           'ok', f.ok, 'input_tokens', f.input_tokens, 'output_tokens', f.output_tokens, 'latency_ms', f.latency_ms, 'error_code', f.error_code,
           'cost', f.cost, 'tokens_estimated', f.tokens_estimated, 'course_id', f.course_id,
           'course_title_ar', co.title_ar, 'course_title_en', co.title_en, 'assistant_id', f.assistant_id, 'assistant_name', a.name,
           'user_name', pr.full_name, 'user_email', pr.email) order by f.created_at desc, f.id desc), '[]'::jsonb), count(*)
    into v_rows, n
    from f left join public.courses co on co.id = f.course_id
           left join public.ai_assistants a on a.id = f.assistant_id
           left join public.profiles pr on pr.id = f.user_id;
  if n > lim then
    v_rows := (select jsonb_agg(x.value order by x.ordinality) from jsonb_array_elements(v_rows) with ordinality x where x.ordinality <= lim);
    v_last := v_rows -> (lim - 1);
    return jsonb_build_object('rows', v_rows, 'next', jsonb_build_object('before_at', v_last ->> 'created_at', 'before_id', v_last ->> 'id'));
  end if;
  return jsonb_build_object('rows', v_rows, 'next', null);
end $$;
revoke execute on function public.ai_usage_logs_list(jsonb) from public, anon, service_role;
grant execute on function public.ai_usage_logs_list(jsonb) to authenticated;
