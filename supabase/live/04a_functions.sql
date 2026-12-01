-- LIVE SNAPSHOT 2026-12-01: public function definitions (pg_get_functiondef), part 1 of 2
-- (alphabetical: _apply_course_fields .. admin_reactivate_subscription). Part 2: 04b_functions.sql.
-- EXECUTE grants are in 03_grants.sql. No secrets: _email_dispatch reads its hook secret from Vault.

CREATE OR REPLACE FUNCTION public._apply_course_fields(p_id text, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c public.courses;
  t text;
begin
  select * into c from public.courses where id = p_id;
  if not found then raise exception 'course not found'; end if;
  if p ? 'category' and (p ->> 'category') not in ('core', 'risk', 'agile', 'construction', 'pmo') then raise exception 'invalid category'; end if;
  if p ? 'level' and (p ->> 'level') not in ('entry', 'pro', 'spec') then raise exception 'invalid level'; end if;
  if p ? 'course_type' and (p ->> 'course_type') not in ('self_paced', 'live', 'blended') then raise exception 'invalid course type'; end if;
  if p ? 'language' and (p ->> 'language') not in ('ar', 'en', 'both') then raise exception 'invalid language'; end if;
  if p ? 'hours' and (coalesce((p ->> 'hours')::numeric, 0) < 0 or coalesce((p ->> 'hours')::numeric, 0) > 5000) then raise exception 'invalid hours'; end if;
  if p ? 'price' and nullif(p ->> 'price', '') is not null and (p ->> 'price')::numeric < 0 then raise exception 'invalid price'; end if;
  if p ? 'max_students' and nullif(p ->> 'max_students', '') is not null and (p ->> 'max_students')::int < 1 then raise exception 'invalid max students'; end if;
  if p ? 'access_days' and nullif(p ->> 'access_days', '') is not null and (p ->> 'access_days')::int < 1 then raise exception 'invalid access days'; end if;
  if p ? 'cover_url' and nullif(p ->> 'cover_url', '') is not null and (p ->> 'cover_url') !~ '^(https://|assets/)' then raise exception 'invalid cover url'; end if;
  if p ? 'badge' and nullif(p ->> 'badge', '') is not null and (p ->> 'badge') !~ '^(https://|assets/)' then raise exception 'invalid badge url'; end if;
  if p ? 'meta' and jsonb_typeof(p -> 'meta') <> 'object' then raise exception 'invalid meta'; end if;
  update public.courses set
    code = case when p ? 'code' then left(coalesce(p ->> 'code', ''), 40) else code end,
    title_ar = case when p ? 'title_ar' then left(btrim(coalesce(p ->> 'title_ar', '')), 200) else title_ar end,
    title_en = case when p ? 'title_en' then left(btrim(coalesce(p ->> 'title_en', '')), 200) else title_en end,
    short_ar = case when p ? 'short_ar' then left(coalesce(p ->> 'short_ar', ''), 600) else short_ar end,
    short_en = case when p ? 'short_en' then left(coalesce(p ->> 'short_en', ''), 600) else short_en end,
    long_ar = case when p ? 'long_ar' then left(coalesce(p ->> 'long_ar', ''), 20000) else long_ar end,
    long_en = case when p ? 'long_en' then left(coalesce(p ->> 'long_en', ''), 20000) else long_en end,
    cover_url = case when p ? 'cover_url' then nullif(btrim(coalesce(p ->> 'cover_url', '')), '') else cover_url end,
    badge = case when p ? 'badge' then nullif(btrim(coalesce(p ->> 'badge', '')), '') else badge end,
    category = case when p ? 'category' then p ->> 'category' else category end,
    level = case when p ? 'level' then p ->> 'level' else level end,
    language = case when p ? 'language' then p ->> 'language' else language end,
    instructor = case when p ? 'instructor' then left(coalesce(p ->> 'instructor', ''), 200) else instructor end,
    hours = case when p ? 'hours' then coalesce((p ->> 'hours')::numeric, 0) else hours end,
    duration_text = case when p ? 'duration_text' then left(coalesce(p ->> 'duration_text', ''), 100) else duration_text end,
    course_type = case when p ? 'course_type' then p ->> 'course_type' else course_type end,
    coming_soon = case when p ? 'coming_soon' then coalesce((p ->> 'coming_soon')::boolean, false) else coming_soon end,
    reg_open = case when p ? 'reg_open' then coalesce((p ->> 'reg_open')::boolean, true) else reg_open end,
    starts_at = case when p ? 'starts_at' then nullif(p ->> 'starts_at', '')::timestamptz else starts_at end,
    ends_at = case when p ? 'ends_at' then nullif(p ->> 'ends_at', '')::timestamptz else ends_at end,
    access_days = case when p ? 'access_days' then nullif(p ->> 'access_days', '')::int else access_days end,
    max_students = case when p ? 'max_students' then nullif(p ->> 'max_students', '')::int else max_students end,
    allow_late = case when p ? 'allow_late' then coalesce((p ->> 'allow_late')::boolean, true) else allow_late end,
    is_free = case when p ? 'is_free' then coalesce((p ->> 'is_free')::boolean, false) else is_free end,
    price = case when p ? 'price' then nullif(p ->> 'price', '')::numeric else price end,
    currency = case when p ? 'currency' then upper(left(coalesce(nullif(p ->> 'currency', ''), 'USD'), 3)) else currency end,
    certificate_enabled = case when p ? 'certificate_enabled' then coalesce((p ->> 'certificate_enabled')::boolean, true) else certificate_enabled end,
    meta = case when p ? 'meta' then meta || (p -> 'meta') else meta end,
    updated_at = now()
  where id = p_id;
  select * into c from public.courses where id = p_id;
  if c.ends_at is not null and c.starts_at is not null and c.ends_at <= c.starts_at then raise exception 'end must be after start'; end if;
  update public.course_access set requires_subscription = not c.is_free, available = (c.status = 'published' and not c.coming_soon), updated_at = now() where program_id = p_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public._attempt_payload(a exam_attempts)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('attempt_id', a.id, 'started_at', a.started_at, 'deadline', a.deadline, 'server_now', now(), 'settings', a.settings, 'answers', a.answers,
    'questions', coalesce((select jsonb_agg(q - 'correct' - 'explanation' - 'explanation_en' order by ord) from jsonb_array_elements(a.questions) with ordinality as t(q, ord)), '[]'::jsonb));
$function$
;

CREATE OR REPLACE FUNCTION public._attempt_result(a exam_attempts)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('attempt_id', a.id, 'status', a.status, 'submitted_at', a.submitted_at,
    'show_score', coalesce((a.settings ->> 'show_score')::boolean, true), 'can_review', coalesce((a.settings ->> 'show_answers')::boolean, false) or coalesce((a.settings ->> 'show_explanations')::boolean, false))
    || case when coalesce((a.settings ->> 'show_score')::boolean, true) then jsonb_build_object('score', a.score, 'max_score', a.max_score, 'pct', a.pct, 'passed', a.passed, 'domain_scores', a.domain_scores) else jsonb_build_object('passed', a.passed) end;
$function$
;

CREATE OR REPLACE FUNCTION public._cert_complete(p_user uuid, p_prog text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.program_courses pc join public.lesson_outline lo on lo.course_id = pc.course_id where pc.program_id = p_prog and lo.status = 'published' and coalesce(lo.hidden, false) = false and coalesce(lo.required, true))
  and not exists (select 1 from public.program_courses pc join public.lesson_outline lo on lo.course_id = pc.course_id
    where pc.program_id = p_prog and lo.status = 'published' and coalesce(lo.hidden, false) = false and coalesce(lo.required, true)
      and not exists (select 1 from public.lesson_progress lp where lp.user_id = p_user and lp.course_id = lo.course_id and lp.lesson_idx = lo.lesson_idx));
$function$
;

CREATE OR REPLACE FUNCTION public._cert_domain_exams_ok(p_user uuid, p_prog text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select not exists (select 1 from public.exams dx where dx.course_id = p_prog and dx.kind = 'domain' and dx.status = 'published'
    and not exists (select 1 from public.exam_attempts ax where ax.exam_id = dx.id and ax.user_id = p_user and ax.status in ('submitted', 'expired') and ax.passed));
$function$
;

CREATE OR REPLACE FUNCTION public._cert_exams_ok(p_user uuid, p_prog text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.exams x where x.course_id = p_prog and x.kind in ('domain','full') and x.status = 'published')
  and not exists (select 1 from public.exams x where x.course_id = p_prog and x.kind in ('domain','full') and x.status = 'published'
    and not exists (select 1 from public.exam_attempts a where a.exam_id = x.id and a.user_id = p_user and a.status in ('submitted','expired') and a.passed));
$function$
;

CREATE OR REPLACE FUNCTION public._cert_set_no()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare code text;
begin
  perform pg_advisory_xact_lock(hashtext('cert:' || new.course_id));
  if new.cert_no is null then new.cert_no := coalesce((select max(cert_no) from public.certificates where course_id = new.course_id), 0) + 1; end if;
  if new.serial is null or new.serial = '' then
    select upper(regexp_replace(coalesce(nullif(btrim(co.code), ''), new.course_id), '[®™[:space:]]', '', 'g')) into code from (select 1) x left join public.courses co on co.id = new.course_id;
    new.serial := 'AD-' || coalesce(code, upper(new.course_id)) || '-' || lpad(new.cert_no::text, 3, '0');
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public._courses_mistakes_exam()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ begin perform public._ensure_mistakes_exam(new.id); return new; end $function$
;

CREATE OR REPLACE FUNCTION public._email_dispatch(p_log_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_secret text;
  v_url constant text := 'https://nniixkrejckzifrxyupm.supabase.co/functions/v1/send-email';
begin
  select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = 'email_hook_secret' limit 1;
  if v_secret is null then
    raise warning 'email: hook secret missing, log % not dispatched', p_log_id;
    return;
  end if;

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('log_id', p_log_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', v_secret),
    timeout_milliseconds := 15000
  );

  update public.email_log
     set attempts = attempts + 1, dispatched_at = now(), updated_at = now()
   where id = p_log_id;
exception when others then
  raise warning 'email: dispatch failed for log %: %', p_log_id, sqlerrm;
end $function$
;

CREATE OR REPLACE FUNCTION public._email_enqueue(p_kind text, p_ref uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_id bigint;
begin
  insert into public.email_log (kind, ref_id, user_id)
  values (p_kind, p_ref, p_user)
  on conflict (kind, ref_id) do nothing
  returning id into v_id;

  if v_id is not null then
    perform public._email_dispatch(v_id);
  end if;
exception when others then
  raise warning 'email: enqueue % % failed: %', p_kind, p_ref, sqlerrm;
end $function$
;

CREATE OR REPLACE FUNCTION public._email_on_certificate_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  begin
    if new.status = 'valid' then
      perform public._email_enqueue('certificate_issued', new.id, new.user_id);
    end if;
  exception when others then
    raise warning 'email: certificate trigger failed: %', sqlerrm;
  end;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public._email_on_profile_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  begin
    if new.email is not null and btrim(new.email) <> '' then
      perform public._email_enqueue('welcome', new.id, new.id);
    end if;
  exception when others then
    raise warning 'email: welcome trigger failed: %', sqlerrm;
  end;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public._ensure_mistakes_exam(p_course text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from public.exams where course_id = p_course and kind = 'mistakes') then
    insert into public.exams (course_id, kind, title, description, instructions, mode, pass_pct, shuffle_questions, shuffle_options, scoring, show_score, show_answers, show_explanations, status, tools)
    values (p_course, 'mistakes', 'اختبر أخطاءك', 'اختبار يُنشأ تلقائيًا من كل الأسئلة التي أخطأت فيها في اختبارات هذه الدورة، لتعيد الإجابة عنها وتركّز عليها. كل سؤال تجيب عنه صحيحًا يخرج من القائمة.', 'يضم الاختبار الأسئلة التي أخطأت فيها أو تركتها دون إجابة. أعد المحاولة حتى تُصحّحها كلها.', 'practice', 70, true, true, 'all_or_nothing', true, true, true, 'published', '{"calculator":"basic","whiteboard":true,"translate":true}'::jsonb);
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public._finish_attempt(p_id uuid, p_answers jsonb, p_events jsonb, p_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a public.exam_attempts; q jsonb; frac numeric; pts numeric; earned numeric := 0; maxs numeric := 0; per jsonb := '[]'::jsonb; dom jsonb := '{}'::jsonb; d text; pass int; pc numeric; ok boolean; res jsonb;
begin
  select * into a from public.exam_attempts where id = p_id for update;
  if not found then raise exception 'attempt not found'; end if;
  if a.status <> 'in_progress' then return public._attempt_result(a); end if;
  pass := coalesce((a.settings ->> 'pass_pct')::int, 70);
  for q in select * from jsonb_array_elements(a.questions) loop
    pts := 1; frac := public._grade_q(q, p_answers -> (q ->> 'id'), a.scoring);
    earned := earned + frac * pts; maxs := maxs + pts; d := coalesce(nullif(q ->> 'domain', ''), '—');
    per := per || jsonb_build_array(jsonb_build_object('id', q ->> 'id', 'got', round(frac * pts, 4), 'max', pts, 'domain', q ->> 'domain', 'difficulty', q ->> 'difficulty', 'ok', frac >= 1));
    dom := jsonb_set(dom, array[d], jsonb_build_object('got', coalesce((dom -> d ->> 'got')::numeric, 0) + frac * pts, 'max', coalesce((dom -> d ->> 'max')::numeric, 0) + pts));
  end loop;
  pc := case when maxs > 0 then round(earned / maxs * 100, 2) else 0 end; ok := pc >= pass;
  update public.exam_attempts set answers = coalesce(p_answers, '{}'::jsonb), events = (case when jsonb_array_length(events) < 200 then events || coalesce(p_events, '[]'::jsonb) else events end),
    submitted_at = now(), status = p_status, score = round(earned, 4), max_score = maxs, pct = pc, passed = ok, per_q = per, domain_scores = dom where id = p_id returning * into a;
  return public._attempt_result(a);
end
$function$
;

CREATE OR REPLACE FUNCTION public._grade_q(q jsonb, ans jsonb, scoring text)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare t text := q ->> 'qtype'; cor int[]; sel int[]; total int; p jsonb; ok int := 0; r jsonb; px numeric; py numeric;
begin
  if ans is null or ans = 'null'::jsonb then return 0; end if;
  if t = 'matching' then
    total := jsonb_array_length(q -> 'correct'); if total = 0 then return 0; end if;
    for p in select * from jsonb_array_elements(case when jsonb_typeof(ans) = 'array' then ans else '[]'::jsonb end) loop
      if (q -> 'correct') @> jsonb_build_array(p) then ok := ok + 1; end if;
    end loop;
    return case when ok = total and jsonb_array_length(ans) = total then 1 else 0 end;
  elsif t = 'hotspot' then
    if jsonb_typeof(ans) <> 'object' or not (ans ? 'x' and ans ? 'y') then return 0; end if;
    px := (ans ->> 'x')::numeric; py := (ans ->> 'y')::numeric;
    for r in select * from jsonb_array_elements(q -> 'correct') loop if public._in_region(px, py, r) then return 1; end if; end loop;
    return 0;
  else
    cor := public._ints(q -> 'correct'); sel := public._ints(case when jsonb_typeof(ans) = 'array' then ans else '[]'::jsonb end);
    if coalesce(array_length(sel, 1), 0) = 0 then return 0; end if;
    return case when sel = cor then 1 else 0 end;
  end if;
end
$function$
;

CREATE OR REPLACE FUNCTION public._group_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare cap int; n int;
begin
  select capacity into cap from public.course_groups where id = new.group_id;
  if cap is not null then select count(*) into n from public.group_members where group_id = new.group_id; if n >= cap then raise exception 'group full'; end if; end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public._group_code()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare n int; c text;
begin
  if nullif(btrim(coalesce(new.code, '')), '') is not null then new.code := upper(btrim(new.code)); return new; end if;
  select count(*) into n from public.course_groups where course_id = new.course_id;
  loop
    n := n + 1; c := upper(new.course_id) || '-G' || lpad(n::text, 2, '0');
    exit when not exists (select 1 from public.course_groups where course_id = new.course_id and code = c);
  end loop;
  new.code := c; return new;
end $function$
;

CREATE OR REPLACE FUNCTION public._group_one_per_course()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if exists (select 1 from public.group_members m join public.course_groups g on g.id = m.group_id
             where m.user_id = new.user_id and g.course_id = (select course_id from public.course_groups where id = new.group_id) and m.group_id <> new.group_id) then
    raise exception 'already in another group';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public._group_touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$ begin new.updated_at := now(); return new; end $function$
;

CREATE OR REPLACE FUNCTION public._has_exams_sub(p_user uuid, p_prog text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.subscriptions s where s.user_id = p_user and s.program_id = p_prog and s.status = 'active' and s.scope = 'exams'
    and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now()));
$function$
;

CREATE OR REPLACE FUNCTION public._in_region(px numeric, py numeric, r jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare t text := r ->> 'type'; n int; i int; j int; xi numeric; yi numeric; xj numeric; yj numeric; inside boolean := false;
begin
  if t = 'rect' then return px >= (r ->> 'x')::numeric and px <= (r ->> 'x')::numeric + (r ->> 'w')::numeric and py >= (r ->> 'y')::numeric and py <= (r ->> 'y')::numeric + (r ->> 'h')::numeric; end if;
  if t = 'circle' then return power(px - (r ->> 'x')::numeric, 2) + power(py - (r ->> 'y')::numeric, 2) <= power((r ->> 'r')::numeric, 2); end if;
  if t = 'poly' then
    n := jsonb_array_length(r -> 'pts'); j := n - 1;
    for i in 0..n - 1 loop
      xi := (r -> 'pts' -> i ->> 0)::numeric; yi := (r -> 'pts' -> i ->> 1)::numeric; xj := (r -> 'pts' -> j ->> 0)::numeric; yj := (r -> 'pts' -> j ->> 1)::numeric;
      if ((yi > py) <> (yj > py)) and (px < (xj - xi) * (py - yi) / nullif(yj - yi, 0) + xi) then inside := not inside; end if;
      j := i;
    end loop;
    return inside;
  end if;
  return false;
end
$function$
;

CREATE OR REPLACE FUNCTION public._ints(j jsonb)
 RETURNS integer[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(array(select (v)::int from jsonb_array_elements_text(coalesce(j, '[]'::jsonb)) v order by 1), '{}');
$function$
;

-- added by migration 20261202100000: minimum dwell before lesson_complete accepts a lesson
CREATE OR REPLACE FUNCTION public._lesson_min_dwell()
 RETURNS interval
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$ select interval '20 seconds' $function$
;

CREATE OR REPLACE FUNCTION public._mistake_ids(p_user uuid, p_course text)
 RETURNS uuid[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cfg jsonb; srcs text[]; inc boolean; mx int; res uuid[];
begin
  select coalesce(config, '{}'::jsonb) into cfg from public.exams where course_id = p_course and kind = 'mistakes' limit 1;
  cfg := coalesce(cfg, '{}'::jsonb);
  if jsonb_typeof(cfg -> 'sources') = 'array' then srcs := array(select jsonb_array_elements_text(cfg -> 'sources')); else srcs := array['domain', 'full']; end if;
  inc := coalesce((cfg ->> 'include_unanswered')::boolean, true);
  mx := nullif(cfg ->> 'max_questions', '')::int;
  select array_agg(z.qid) into res from (
    select t.qid, max(t.submitted_at) lw
    from (
      select (pq ->> 'id')::uuid as qid, coalesce((pq ->> 'ok')::boolean, false) as ok,
             ((a.answers -> (pq ->> 'id')) is not null and (a.answers ->> (pq ->> 'id')) not in ('[]', 'null')) as ans, a.submitted_at
      from public.exam_attempts a cross join lateral jsonb_array_elements(a.per_q) pq
      where a.user_id = p_user and a.course_id = p_course and a.status in ('submitted', 'expired') and a.per_q is not null and (a.kind = any (srcs) or a.kind = 'mistakes')
    ) t join public.qb_questions q on q.id = t.qid and q.status = 'active' and q.course_id = p_course
    where not t.ok and (inc or t.ans)
    group by t.qid order by max(t.submitted_at) desc limit coalesce(mx, 100000)
  ) z;
  return coalesce(res, '{}'::uuid[]);
end $function$
;

CREATE OR REPLACE FUNCTION public._seb_check(e exams, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.seb_settings; k text; url text := coalesce(p ->> 'url', ''); ok boolean := false; ch text := lower(coalesce(p ->> 'config', '')); bh text := lower(coalesce(p ->> 'bek', ''));
begin
  if not public._seb_required(e) then return; end if;
  if public.is_admin() then return; end if;
  select * into s from public.seb_settings where id = 1;
  if coalesce(array_length(s.config_keys, 1), 0) + coalesce(array_length(s.exam_keys, 1), 0) > 0 then
    foreach k in array coalesce(s.config_keys, '{}') loop
      if ch <> '' and ch = encode(extensions.digest(url || lower(btrim(k)), 'sha256'), 'hex') then ok := true; end if;
    end loop;
    foreach k in array coalesce(s.exam_keys, '{}') loop
      if bh <> '' and bh = encode(extensions.digest(url || lower(btrim(k)), 'sha256'), 'hex') then ok := true; end if;
    end loop;
    if not ok then raise exception 'seb invalid'; end if;
  else
    if not (coalesce(p ->> 'ua', '') ~* 'SEB[/_ ]' or coalesce(p ->> 'api', '') = 'true') then raise exception 'seb required'; end if;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public._seb_required(e exams)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when e.seb_mode = 'on' then true when e.seb_mode = 'off' then false else coalesce((select enabled from public.seb_settings where id = 1), false) end and e.kind is not null;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_add_subscription(p_user uuid, p_program text, p_plan text, p_starts timestamp with time zone, p_expires timestamp with time zone, p_status text, p_notes text, p_scope text DEFAULT 'full'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid; v_start timestamptz := coalesce(p_starts, now()); v_scope text := coalesce(nullif(btrim(p_scope), ''), 'full');
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if v_scope not in ('full', 'exams') then raise exception 'invalid scope'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'user not found'; end if;
  if not exists (select 1 from public.course_access where program_id = p_program) then raise exception 'program not found'; end if;
  if coalesce(p_status, 'active') not in ('active', 'pending') then raise exception 'invalid status'; end if;
  if p_expires is not null and p_expires <= v_start then raise exception 'expiry must be after start'; end if;
  if exists (select 1 from public.subscriptions where user_id = p_user and program_id = p_program and status <> 'cancelled') then raise exception 'duplicate subscription'; end if;
  insert into public.subscriptions (user_id, program_id, plan, status, starts_at, expires_at, notes, created_by, scope)
  values (p_user, p_program, coalesce(nullif(btrim(p_plan), ''), 'manual'), coalesce(p_status, 'active'), v_start, p_expires, nullif(btrim(p_notes), ''), auth.uid(), v_scope) returning id into v_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (v_id, auth.uid(), 'created', jsonb_build_object('program', p_program, 'starts_at', v_start, 'expires_at', p_expires, 'status', coalesce(p_status, 'active'), 'scope', v_scope));
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_cancel_subscription(p_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.subscriptions;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.status = 'cancelled' then raise exception 'already cancelled'; end if;
  update public.subscriptions set status = 'cancelled', updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), 'cancelled', jsonb_build_object('reason', nullif(btrim(p_reason), ''), 'from', s.status));
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_certificate_candidates(p_course text)
 RETURNS TABLE(user_id uuid, email text, full_name text, completed boolean, domain_ok boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  return query select s.user_id, p.email, p.full_name, public._cert_complete(s.user_id, p_course), public._cert_domain_exams_ok(s.user_id, p_course)
    from (select distinct sb.user_id from public.subscriptions sb where sb.program_id = p_course and sb.status = 'active' and coalesce(sb.scope, 'full') = 'full' and (sb.expires_at is null or sb.expires_at > now())) s
    join public.profiles p on p.id = s.user_id
    where not exists (select 1 from public.certificates c where c.user_id = s.user_id and c.course_id = p_course);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_create_course(p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id text := 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 8);
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if nullif(btrim(coalesce(p ->> 'title_ar', '')), '') is null then raise exception 'title required'; end if;
  insert into public.course_access (program_id, requires_subscription, available) values (v_id, not coalesce((p ->> 'is_free')::boolean, false), false);
  insert into public.courses (id, created_by, art) values (v_id, auth.uid(), 'roadmap');
  perform public._apply_course_fields(v_id, p);
  return v_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_delete_course(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare units text[];
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.courses where id = p_id) then raise exception 'course not found'; end if;
  if exists (select 1 from public.subscriptions where program_id = p_id) then raise exception 'has subscriptions'; end if;
  select coalesce(array_agg(pc.course_id), '{}') into units from public.program_courses pc where pc.program_id = p_id
    and not exists (select 1 from public.program_courses o where o.course_id = pc.course_id and o.program_id <> p_id);
  if exists (select 1 from public.lesson_progress where course_id = any (units)) or exists (select 1 from public.quiz_results where course_id = any (units)) then raise exception 'has learner data'; end if;
  delete from public.quiz_content where course_id = any (units);
  delete from public.lesson_content where course_id = any (units);
  delete from public.lesson_outline where course_id = any (units);
  delete from public.course_units where course_id = any (units);
  delete from public.course_access where program_id = p_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_delete_user(target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if target = auth.uid() then raise exception 'cannot delete yourself'; end if;
  if exists (select 1 from public.profiles where id = target and role = 'admin') then raise exception 'demote the admin first'; end if;
  delete from auth.users where id = target;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_duplicate_course(p_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id text := 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 8); u record; nu text; n int := 0; src public.course_access;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into src from public.course_access where program_id = p_id;
  if not found then raise exception 'course not found'; end if;
  insert into public.course_access (program_id, requires_subscription, available) values (v_id, src.requires_subscription, false);
  insert into public.courses (id, code, title_ar, title_en, short_ar, short_en, long_ar, long_en, cover_url, badge, art, category, level, language, instructor, hours, duration_text, course_type,
      status, coming_soon, reg_open, starts_at, ends_at, access_days, max_students, allow_late, is_free, price, currency, certificate_enabled, meta, created_by)
    select v_id, code, left(title_ar || ' (نسخة)', 200), title_en, short_ar, short_en, long_ar, long_en, cover_url, badge, art, category, level, language, instructor, hours, duration_text, course_type,
      'draft', false, reg_open, starts_at, ends_at, access_days, max_students, allow_late, is_free, price, currency, certificate_enabled, meta, auth.uid()
    from public.courses where id = p_id;
  for u in select pc.course_id, pc.sort from public.program_courses pc where pc.program_id = p_id order by pc.sort loop
    n := n + 1; nu := 'u' || substr(md5(random()::text || clock_timestamp()::text || n::text), 1, 8);
    insert into public.course_units (course_id, title, level, hours, color, summary, outcomes, sort, hidden, available_from, pass_score, shuffle)
      select nu, title, level, hours, color, summary, outcomes, (select coalesce(max(sort), 0) + 1 from public.course_units), hidden, available_from, pass_score, shuffle from public.course_units where course_id = u.course_id;
    insert into public.program_courses (program_id, course_id, sort) values (v_id, nu, n);
    insert into public.lesson_outline (course_id, lesson_idx, title, mins, sort, lesson_type, status, hidden, required, available_from, description, objectives, lvl, pages)
      select nu, lesson_idx, title, mins, sort, lesson_type, status, hidden, required, available_from, description, objectives, lvl, pages from public.lesson_outline where course_id = u.course_id;
    insert into public.lesson_content (course_id, lesson_idx, title, mins, html, video_url, link_url, notes)
      select nu, lesson_idx, title, mins, html, video_url, link_url, notes from public.lesson_content where course_id = u.course_id;
    insert into public.quiz_content (course_id, q_idx, q, options, answer, why)
      select nu, q_idx, q, options, answer, why from public.quiz_content where course_id = u.course_id;
  end loop;
  return v_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_exam_results(p_exam uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  return jsonb_build_object(
    'attempts', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'user_id', a.user_id, 'name', p.full_name, 'email', p.email, 'status', a.status, 'started_at', a.started_at, 'submitted_at', a.submitted_at,
        'pct', a.pct, 'score', a.score, 'max', a.max_score, 'passed', a.passed, 'events', (select count(*) from jsonb_array_elements(a.events) ev where ev ->> 't' in ('copy', 'hidden', 'blur')), 'ev', coalesce((select jsonb_object_agg(x.t, x.c) from (select ev ->> 't' as t, count(*) as c from jsonb_array_elements(a.events) ev group by 1) x), '{}'::jsonb)) order by a.started_at desc)
      from public.exam_attempts a left join public.profiles p on p.id = a.user_id where a.exam_id = p_exam), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(jsonb_build_object('id', t.qid, 'stem', qq.stem, 'domain', t.dom, 'difficulty', t.diff, 'n', t.n, 'correct_pct', t.pct) order by t.pct)
      from (select pq ->> 'id' qid, max(pq ->> 'domain') dom, max(pq ->> 'difficulty') diff, count(*) n, round(avg(case when (pq ->> 'ok')::boolean then 100 else 0 end), 1) pct
            from public.exam_attempts a, jsonb_array_elements(a.per_q) pq where a.exam_id = p_exam and a.status in ('submitted', 'expired') group by 1) t
      left join public.qb_questions qq on qq.id::text = t.qid), '[]'::jsonb),
    'domains', coalesce((select jsonb_agg(jsonb_build_object('domain', t.k, 'pct', t.pct)) from (select k, round(sum((v ->> 'got')::numeric) / nullif(sum((v ->> 'max')::numeric), 0) * 100, 1) pct from public.exam_attempts a, jsonb_each(a.domain_scores) as x(k, v) where a.exam_id = p_exam and a.status in ('submitted', 'expired') group by k) t), '[]'::jsonb));
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_extend_subscription(p_id uuid, p_new_expires timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.subscriptions; v_renew boolean;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.status = 'cancelled' then raise exception 'subscription is cancelled'; end if;
  if p_new_expires is null then raise exception 'expiry required'; end if;
  v_renew := s.expires_at is not null and s.expires_at <= now();
  if p_new_expires <= now() or (s.expires_at is not null and p_new_expires <= s.expires_at and not v_renew) then
    raise exception 'new expiry must be later';
  end if;
  update public.subscriptions set expires_at = p_new_expires, status = case when s.status = 'pending' then 'pending' else 'active' end,
    updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), case when v_renew then 'renewed' else 'extended' end,
          jsonb_build_object('from', s.expires_at, 'to', p_new_expires));
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_learner_exam_results(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'course_id', a.course_id, 'exam_id', a.exam_id, 'exam_title', a.exam_title, 'kind', a.kind, 'status', a.status,
      'started_at', a.started_at, 'submitted_at', a.submitted_at, 'pct', a.pct, 'score', a.score, 'max', a.max_score, 'passed', a.passed,
      'events', (select count(*) from jsonb_array_elements(a.events) ev where ev ->> 't' in ('copy', 'hidden', 'blur')),
      'ev', coalesce((select jsonb_object_agg(x.t, x.c) from (select ev ->> 't' as t, count(*) as c from jsonb_array_elements(a.events) ev group by 1) x), '{}'::jsonb)) order by a.started_at desc)
    from public.exam_attempts a where a.user_id = p_user), '[]'::jsonb);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_reactivate_subscription(p_id uuid, p_expires timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.subscriptions; v_exp timestamptz;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.status <> 'cancelled' then raise exception 'not cancelled'; end if;
  if exists (select 1 from public.subscriptions where user_id = s.user_id and program_id = s.program_id and status <> 'cancelled' and id <> p_id) then
    raise exception 'duplicate subscription';
  end if;
  v_exp := coalesce(p_expires, s.expires_at);
  if v_exp is not null and v_exp <= now() then raise exception 'new expiry must be later'; end if;
  update public.subscriptions set status = 'active', expires_at = v_exp, updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), 'reactivated', jsonb_build_object('expires_at', v_exp));
end
$function$
;
