-- LIVE SNAPSHOT 2026-12-01: public function definitions (pg_get_functiondef), part 2 of 2
-- (alphabetical: admin_save_curriculum .. verify_certificate).

CREATE OR REPLACE FUNCTION public.admin_save_curriculum(p_course text, p_modules jsonb, p_removed text[] DEFAULT NULL::text[], p_ver integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m jsonb; l jsonb; mi int := 0; li int; uid text; old_u text; old_i int; new_idx int; keep_units text[] := '{}'; out jsonb := '[]'::jsonb; mod_out jsonb; les_out jsonb;
  r record;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.courses where id = p_course) then raise exception 'course not found'; end if;
  if p_removed is not null and p_ver is not null and (select cur_ver from public.courses where id = p_course) <> p_ver then raise exception 'conflict'; end if;
  if p_modules is null or jsonb_typeof(p_modules) <> 'array' or jsonb_array_length(p_modules) > 60 then raise exception 'invalid modules'; end if;
  create temp table if not exists _cur (unit text, idx int, old_unit text, old_idx int, mpos int, lpos int, l jsonb) on commit drop; truncate _cur;
  -- 1) modules
  for m in select * from jsonb_array_elements(p_modules) loop
    mi := mi + 1;
    uid := nullif(btrim(coalesce(m ->> 'id', '')), '');
    if nullif(btrim(coalesce(m ->> 'title', '')), '') is null then raise exception 'module title required'; end if;
    if uid is not null then
      if not exists (select 1 from public.program_courses where program_id = p_course and course_id = uid) then raise exception 'module not in course'; end if;
      update public.course_units set title = left(btrim(m ->> 'title'), 200), summary = left(coalesce(m ->> 'description', summary), 600),
        hidden = coalesce((m ->> 'hidden')::boolean, false), available_from = nullif(m ->> 'available_from', '')::timestamptz,
        pass_score = case when m ? 'pass_score' then nullif(m ->> 'pass_score', '')::int else pass_score end, shuffle = case when m ? 'shuffle' then coalesce((m ->> 'shuffle')::boolean, false) else shuffle end where course_id = uid;
    else
      uid := 'u' || substr(md5(random()::text || clock_timestamp()::text || mi::text), 1, 8);
      insert into public.course_units (course_id, title, summary, hidden, sort, level, hours, color)
      values (uid, left(btrim(m ->> 'title'), 200), left(coalesce(m ->> 'description', ''), 600), coalesce((m ->> 'hidden')::boolean, false),
              (select coalesce(max(sort), 0) + 1 from public.course_units), 'مبتدئ', 0, '#1d4ed8');
    end if;
    if uid = any (keep_units) then raise exception 'duplicate module'; end if;
    keep_units := keep_units || uid;
    insert into public.program_courses (program_id, course_id, sort) values (p_course, uid, mi)
      on conflict (program_id, course_id) do update set sort = excluded.sort;
    if jsonb_typeof(m -> 'lessons') <> 'array' or jsonb_array_length(m -> 'lessons') > 300 then raise exception 'invalid lessons'; end if;
    li := 0;
    for l in select * from jsonb_array_elements(m -> 'lessons') loop
      li := li + 1;
      if nullif(btrim(coalesce(l ->> 'title', '')), '') is null or length(l ->> 'title') > 200 then raise exception 'lesson title invalid'; end if;
      if coalesce((l ->> 'mins')::int, 0) not between 1 and 600 then raise exception 'invalid minutes'; end if;
      if coalesce(l ->> 'type', 'text') not in ('text', 'video', 'file', 'link', 'mixed') then raise exception 'invalid lesson type'; end if;
      if coalesce(l ->> 'status', 'published') not in ('draft', 'published') then raise exception 'invalid lesson status'; end if;
      if length(coalesce(l ->> 'html', '')) > 300000 then raise exception 'lesson too large'; end if;
      if coalesce(l ->> 'video_url', '') <> '' and (l ->> 'video_url') !~ '^https?://' then raise exception 'invalid video url'; end if;
      if coalesce(l ->> 'link_url', '') <> '' and (l ->> 'link_url') !~ '^https?://' then raise exception 'invalid link url'; end if;
      old_u := nullif(l -> 'ref' ->> 'u', ''); old_i := (l -> 'ref' ->> 'i')::int;
      if old_u is not null then
        if not exists (select 1 from public.lesson_outline o join public.program_courses pc on pc.course_id = o.course_id and pc.program_id = p_course where o.course_id = old_u and o.lesson_idx = old_i) then raise exception 'lesson reference invalid'; end if;
      end if;
      if old_u is not null and old_u = uid then new_idx := old_i;
      else
        select greatest(coalesce((select max(lesson_idx) from public.lesson_outline where course_id = uid), -1),
                        coalesce((select max(lesson_idx) from public.lesson_content where course_id = uid), -1),
                        coalesce((select max(lesson_idx) from public.lesson_progress where course_id = uid), -1),
                        coalesce((select max(idx) from _cur where unit = uid), -1)) + 1 into new_idx;
      end if;
      if exists (select 1 from _cur where unit = uid and idx = new_idx) then raise exception 'duplicate lesson reference'; end if;
      insert into _cur values (uid, new_idx, old_u, old_i, mi, li, l);
    end loop;
  end loop;
  -- 2) lessons removed from the request (only inside modules present in the request)
  delete from public.lesson_content lc where lc.course_id = any (keep_units)
    and not exists (select 1 from _cur c where c.old_unit = lc.course_id and c.old_idx = lc.lesson_idx);
  delete from public.lesson_outline lo where lo.course_id = any (keep_units)
    and not exists (select 1 from _cur c where c.old_unit = lo.course_id and c.old_idx = lo.lesson_idx);
  -- 3) moves between modules: carry content and learner progress to the new key
  for r in select * from _cur where old_unit is not null and (old_unit <> unit) loop
    update public.lesson_content set course_id = r.unit, lesson_idx = r.idx where course_id = r.old_unit and lesson_idx = r.old_idx;
    update public.lesson_progress set course_id = r.unit, lesson_idx = r.idx where course_id = r.old_unit and lesson_idx = r.old_idx;
    delete from public.lesson_outline where course_id = r.old_unit and lesson_idx = r.old_idx;
  end loop;
  -- 4) upsert
  for r in select * from _cur order by mpos, lpos loop
    insert into public.lesson_outline (course_id, lesson_idx, title, mins, sort, lesson_type, status, hidden, required, available_from, description, objectives, lvl, pages)
    values (r.unit, r.idx, btrim(r.l ->> 'title'), (r.l ->> 'mins')::int, r.lpos, coalesce(r.l ->> 'type', 'text'), coalesce(r.l ->> 'status', 'published'),
            coalesce((r.l ->> 'hidden')::boolean, false), coalesce((r.l ->> 'required')::boolean, true), nullif(r.l ->> 'available_from', '')::timestamptz,
            left(coalesce(r.l ->> 'description', ''), 1000), left(coalesce(r.l ->> 'objectives', ''), 2000), least(1, greatest(0, coalesce((r.l ->> 'lvl')::int, 0))), nullif(r.l ->> 'pages', '')::int)
    on conflict (course_id, lesson_idx) do update set title = excluded.title, mins = excluded.mins, sort = excluded.sort, lesson_type = excluded.lesson_type,
      status = excluded.status, hidden = excluded.hidden, required = excluded.required, available_from = excluded.available_from,
      description = excluded.description, objectives = excluded.objectives, lvl = excluded.lvl, pages = excluded.pages;
    insert into public.lesson_content (course_id, lesson_idx, title, mins, html, video_url, link_url, notes)
    values (r.unit, r.idx, btrim(r.l ->> 'title'), (r.l ->> 'mins')::int, coalesce(r.l ->> 'html', ''), coalesce(r.l ->> 'video_url', ''), coalesce(r.l ->> 'link_url', ''), left(coalesce(r.l ->> 'notes', ''), 5000))
    on conflict (course_id, lesson_idx) do update set title = excluded.title, mins = excluded.mins,
      html = case when r.l ? 'html' then excluded.html else public.lesson_content.html end,
      video_url = excluded.video_url, link_url = excluded.link_url, notes = excluded.notes;
  end loop;
  update public.lesson_outline lo set lvl = 0 from _cur c where lo.course_id = c.unit and lo.lesson_idx = c.idx and c.lpos = 1;
  -- 5) modules no longer in the request are only unlinked (their data and learner progress are kept)
  if p_removed is null then delete from public.program_courses where program_id = p_course and course_id <> all (keep_units); else delete from public.program_courses where program_id = p_course and course_id = any (p_removed) and course_id <> all (keep_units); end if;
  update public.courses set updated_at = now(), cur_ver = cur_ver + 1 where id = p_course;
  -- result: stable references for the client
  for mi in 1..coalesce(array_length(keep_units, 1), 0) loop
    select coalesce(jsonb_agg(jsonb_build_object('u', unit, 'i', idx) order by lpos), '[]'::jsonb) into les_out from _cur where mpos = mi;
    out := out || jsonb_build_array(jsonb_build_object('id', keep_units[mi], 'lessons', les_out));
  end loop;
  if p_removed is null then return out; end if;
  return jsonb_build_object('ver', (select cur_ver from public.courses where id = p_course), 'modules', out);
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_save_lessons(p_course text, p_lessons jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e jsonb; i int := 0;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.course_units where course_id = p_course) then raise exception 'unit not found'; end if;
  if p_lessons is null or jsonb_typeof(p_lessons) <> 'array' or jsonb_array_length(p_lessons) > 100 then raise exception 'invalid lessons'; end if;
  for e in select * from jsonb_array_elements(p_lessons) loop
    if nullif(btrim(coalesce(e ->> 'title', '')), '') is null or length(e ->> 'title') > 200 then raise exception 'lesson title invalid'; end if;
    if length(coalesce(e ->> 'html', '')) > 200000 then raise exception 'lesson too large'; end if;
    if coalesce((e ->> 'mins')::int, 0) not between 1 and 600 then raise exception 'invalid minutes'; end if;
  end loop;
  delete from public.lesson_outline where course_id = p_course;
  delete from public.lesson_content where course_id = p_course;
  for e in select * from jsonb_array_elements(p_lessons) loop
    insert into public.lesson_outline (course_id, lesson_idx, title, mins) values (p_course, i, btrim(e ->> 'title'), (e ->> 'mins')::int);
    insert into public.lesson_content (course_id, lesson_idx, title, mins, html) values (p_course, i, btrim(e ->> 'title'), (e ->> 'mins')::int, coalesce(e ->> 'html', ''));
    i := i + 1;
  end loop;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_save_quiz(p_course text, p_quiz jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e jsonb; i int := 0; n int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.course_units where course_id = p_course) then raise exception 'unit not found'; end if;
  if p_quiz is null or jsonb_typeof(p_quiz) <> 'array' or jsonb_array_length(p_quiz) > 100 then raise exception 'invalid quiz'; end if;
  for e in select * from jsonb_array_elements(p_quiz) loop
    if nullif(btrim(coalesce(e ->> 'q', '')), '') is null then raise exception 'question text required'; end if;
    if jsonb_typeof(e -> 'options') <> 'array' then raise exception 'options required'; end if;
    n := jsonb_array_length(e -> 'options');
    if n < 2 or n > 6 then raise exception 'options must be 2-6'; end if;
    if coalesce((e ->> 'answer')::int, -1) not between 0 and n - 1 then raise exception 'invalid answer'; end if;
  end loop;
  delete from public.quiz_content where course_id = p_course;
  for e in select * from jsonb_array_elements(p_quiz) loop
    insert into public.quiz_content (course_id, q_idx, q, options, answer, why)
    values (p_course, i, btrim(e ->> 'q'), e -> 'options', (e ->> 'answer')::int, coalesce(e ->> 'why', ''));
    i := i + 1;
  end loop;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_save_unit(p_id text, p_title text, p_level text, p_hours numeric, p_color text, p_summary text, p_outcomes jsonb, p_program text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id text := nullif(btrim(coalesce(p_id, '')), ''); v_sort int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if nullif(btrim(coalesce(p_title, '')), '') is null then raise exception 'title required'; end if;
  if p_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid color'; end if;
  if p_outcomes is null or jsonb_typeof(p_outcomes) <> 'array' then raise exception 'outcomes must be an array'; end if;
  if p_hours < 0 or p_hours > 500 then raise exception 'invalid hours'; end if;
  if v_id is null then v_id := 'u' || substr(md5(random()::text || clock_timestamp()::text), 1, 8); end if;
  if v_id !~ '^[a-z0-9]{3,20}$' then raise exception 'invalid id'; end if;
  insert into public.course_units (course_id, title, level, hours, color, summary, outcomes, sort)
  values (v_id, btrim(p_title), coalesce(nullif(btrim(p_level), ''), 'مبتدئ'), p_hours, p_color, coalesce(p_summary, ''), p_outcomes,
          (select coalesce(max(sort), 0) + 1 from public.course_units))
  on conflict (course_id) do update set title = excluded.title, level = excluded.level, hours = excluded.hours, color = excluded.color,
    summary = excluded.summary, outcomes = excluded.outcomes;
  if p_program is not null then
    if not exists (select 1 from public.course_access where program_id = p_program) then raise exception 'program not found'; end if;
    insert into public.program_courses (program_id, course_id, sort)
    values (p_program, v_id, (select coalesce(max(sort), 0) + 1 from public.program_courses where program_id = p_program))
    on conflict do nothing;
  end if;
  return v_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_set_course_status(p_id text, p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare issues text[]; c public.courses;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if p_status not in ('draft', 'published', 'archived') then raise exception 'invalid status'; end if;
  select * into c from public.courses where id = p_id;
  if not found then raise exception 'course not found'; end if;
  if p_status = 'published' then
    issues := public.course_publish_issues(p_id);
    if array_length(issues, 1) > 0 then raise exception 'publish blocked: %', array_to_string(issues, ','); end if;
  end if;
  update public.courses set status = p_status, archived_at = case when p_status = 'archived' then now() else null end, updated_at = now() where id = p_id;
  update public.course_access set available = (p_status = 'published' and not c.coming_soon), updated_at = now() where program_id = p_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_set_location(target uuid, new_country text, new_city text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.profiles set country = left(nullif(btrim(new_country), ''), 60), city = left(nullif(btrim(new_city), ''), 60) where id = target;
  if not found then raise exception 'user not found'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_set_phone(target uuid, new_phone text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.profiles set phone = nullif(btrim(new_phone), '') where id = target;
  if not found then raise exception 'user not found'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_set_program_access(p_program text, p_required boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.course_access set requires_subscription = p_required, updated_at = now() where program_id = p_program;
  if not found then raise exception 'program not found'; end if;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_set_program_available(p_program text, p_available boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.course_access set available = p_available, updated_at = now() where program_id = p_program;
  if not found then raise exception 'program not found'; end if;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_set_quiz_settings(p_unit text, p_pass integer, p_shuffle boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if p_pass is not null and (p_pass < 1 or p_pass > 100) then raise exception 'invalid pass mark'; end if;
  update public.course_units set pass_score = p_pass, shuffle = coalesce(p_shuffle, false) where course_id = p_unit;
  if not found then raise exception 'unit not found'; end if;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_set_registration_date(target uuid, new_date timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if new_date is null or new_date > now() + interval '1 day' then raise exception 'invalid registration date'; end if;
  update public.profiles set created_at = new_date where id = target;
  if not found then raise exception 'user not found'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_set_role(target uuid, new_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if new_role not in ('learner', 'admin') then raise exception 'invalid role'; end if;
  if target = auth.uid() and new_role <> 'admin' then raise exception 'cannot demote yourself'; end if;
  update public.profiles set role = new_role where id = target;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_set_status(target uuid, new_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if new_status not in ('active', 'suspended') then raise exception 'invalid status'; end if;
  if target = auth.uid() then raise exception 'cannot change your own status'; end if;
  update public.profiles set status = new_status where id = target;
end
$function$
;

-- admin_set_user_password: body unchanged except the final `perform public._audit(...)` line (migration 20261202120000)
CREATE OR REPLACE FUNCTION public.admin_set_user_password(target uuid, new_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'extensions'
AS $function$
declare r text;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if new_password is null or char_length(new_password) < 8 or char_length(new_password) > 72 then raise exception 'password must be 8-72 characters'; end if;
  select role into r from public.profiles where id = target;
  if r is null then raise exception 'user not found'; end if;
  if r = 'admin' and target <> auth.uid() then raise exception 'cannot change another admin password'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')), updated_at = now() where id = target;
  if not found then raise exception 'user not found'; end if;
  /* إنهاء جلسات المستخدم القديمة ليلزمه الدخول بالكلمة الجديدة */
  delete from auth.refresh_tokens where user_id = target::text;
  perform public._audit('password_reset', 'users', 'user', target::text, null, jsonb_build_object('by', 'admin', 'sessions_revoked', true));
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_unlink_unit(p_program text, p_course text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  delete from public.program_courses where program_id = p_program and course_id = p_course;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_update_course(p_id text, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  perform public._apply_course_fields(p_id, p);
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_update_profile(target uuid, new_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.profiles set full_name = nullif(btrim(new_name), '') where id = target;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_update_subscription(p_id uuid, p_plan text, p_starts timestamp with time zone, p_expires timestamp with time zone, p_status text, p_notes text, p_scope text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.subscriptions; v_scope text;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.status = 'cancelled' then raise exception 'subscription is cancelled'; end if;
  if p_status not in ('active', 'pending') then raise exception 'invalid status'; end if;
  if p_starts is null then raise exception 'start required'; end if;
  if p_expires is not null and p_expires <= p_starts then raise exception 'expiry must be after start'; end if;
  v_scope := coalesce(nullif(btrim(p_scope), ''), s.scope);
  if v_scope not in ('full', 'exams') then raise exception 'invalid scope'; end if;
  update public.subscriptions set plan = coalesce(nullif(btrim(p_plan), ''), plan), starts_at = p_starts, expires_at = p_expires, status = p_status, notes = nullif(btrim(p_notes), ''), scope = v_scope, updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), 'updated', jsonb_build_object('from', jsonb_build_object('starts_at', s.starts_at, 'expires_at', s.expires_at, 'status', s.status, 'scope', s.scope), 'to', jsonb_build_object('starts_at', p_starts, 'expires_at', p_expires, 'status', p_status, 'scope', v_scope)));
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_certificate(p_course text, p_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); st public.certificate_settings; c public.certificates; nm text := nullif(btrim(coalesce(p_name, '')), ''); hrs numeric; exo boolean;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into c from public.certificates where user_id = uid and course_id = p_course;
  if found then return to_jsonb(c); end if;
  select * into st from public.certificate_settings where course_id = p_course;
  if found and not st.enabled then raise exception 'certificates disabled'; end if;
  if found and not st.auto_issue then raise exception 'certificate requires manual issue'; end if;
  exo := not public.has_course_access(p_course) and public._has_exams_sub(uid, p_course);
  if not (public.has_course_access(p_course) or exo) then raise exception 'no active subscription'; end if;
  if exo then
    if not public._cert_exams_ok(uid, p_course) then raise exception 'exams not passed'; end if;
  else
    if not public._cert_complete(uid, p_course) then raise exception 'course not completed'; end if;
    if coalesce(st.require_domain_exams, false) and not public._cert_domain_exams_ok(uid, p_course) then raise exception 'domain exams not passed'; end if;
  end if;
  select coalesce(nm, nullif(btrim(full_name), ''), email) into nm from public.profiles where id = uid;
  select coalesce(co.hours, (select sum(u.hours) from public.program_courses pc join public.course_units u on u.course_id = pc.course_id where pc.program_id = p_course)) into hrs from public.courses co where co.id = p_course;
  insert into public.certificates (user_id, course_id, holder_name, hours, source) values (uid, p_course, coalesce(nm, 'Learner'), hrs, 'auto') on conflict (user_id, course_id) do nothing;
  select * into c from public.certificates where user_id = uid and course_id = p_course;
  return to_jsonb(c);
end $function$
;

CREATE OR REPLACE FUNCTION public.course_access_status()
 RETURNS TABLE(course_id text, requires_subscription boolean, allowed boolean, expires_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select c.course_id, public.course_gated(c.course_id), public.has_course_access(c.course_id),
    (select max(s.expires_at) from public.subscriptions s join public.program_courses pc on pc.program_id = s.program_id
       where s.user_id = auth.uid() and pc.course_id = c.course_id and s.status = 'active')
  from (select distinct course_id from public.program_courses) c order by c.course_id;
$function$
;

CREATE OR REPLACE FUNCTION public.course_gated(p_course text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.program_courses where course_id = p_course)
    and not exists (
      select 1 from public.program_courses pc join public.course_access ca on ca.program_id = pc.program_id
      where pc.course_id = p_course and not ca.requires_subscription);
$function$
;

CREATE OR REPLACE FUNCTION public.course_publish_issues(p_id text)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c public.courses; r text[] := '{}'::text[];
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into c from public.courses where id = p_id;
  if not found then raise exception 'course not found'; end if;
  if btrim(c.title_ar) = '' then r := array_append(r, 'title'); end if;
  if btrim(c.short_ar) = '' then r := array_append(r, 'short_description'); end if;
  if not c.coming_soon then
    if not exists (select 1 from public.program_courses pc join public.lesson_outline o on o.course_id = pc.course_id
        where pc.program_id = p_id and o.status = 'published' and not o.hidden) then r := array_append(r, 'no_lessons'); end if;
    if exists (select 1 from public.program_courses pc join public.lesson_outline o on o.course_id = pc.course_id
        left join public.lesson_content lc on lc.course_id = o.course_id and lc.lesson_idx = o.lesson_idx
        where pc.program_id = p_id and o.status = 'published' and not o.hidden and o.required
          and btrim(coalesce(lc.html, '')) = '' and btrim(coalesce(lc.video_url, '')) = '' and btrim(coalesce(lc.link_url, '')) = '') then r := array_append(r, 'empty_lesson_content'); end if;
  end if;
  if not c.is_free and coalesce(c.price, 0) <= 0 and c.reg_open then r := array_append(r, 'price_missing'); end if;
  return r;
end
$function$
;

CREATE OR REPLACE FUNCTION public.email_claim(p_log_id bigint, p_dry boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  l public.email_log;
  d jsonb;
  v_skip text;
  r record;
begin
  if p_dry then
    select * into l from public.email_log where id = p_log_id;
  else
    update public.email_log
       set status = 'sending', updated_at = now()
     where id = p_log_id and status = 'queued'
     returning * into l;
  end if;
  if l.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_claimable');
  end if;

  if l.kind = 'welcome' then
    select p.email, p.full_name into r from public.profiles p where p.id = l.ref_id;
    if r.email is null then v_skip := 'profile missing or no email';
    else d := jsonb_build_object('email', r.email, 'name', r.full_name);
    end if;

  elsif l.kind = 'expiry_reminder' then
    select s.status, s.expires_at, p.email, p.full_name, p.status as pstatus,
           coalesce(nullif(btrim(co.title_ar), ''), nullif(btrim(co.title_en), ''), co.code, s.program_id) as course_title
      into r
      from public.subscriptions s
      join public.profiles p on p.id = s.user_id
      left join public.courses co on co.id = s.program_id
     where s.id = l.ref_id;
    if r.email is null then v_skip := 'subscription or email missing';
    elsif r.status <> 'active' or r.pstatus <> 'active' then v_skip := 'subscription or user not active';
    elsif r.expires_at is null or r.expires_at <= now() then v_skip := 'already expired or no expiry';
    else d := jsonb_build_object('email', r.email, 'name', r.full_name,
                                 'course_title', r.course_title, 'expires_at', r.expires_at);
    end if;

  elsif l.kind = 'certificate_issued' then
    select c.serial, c.holder_name, c.status, p.email, p.full_name,
           coalesce(nullif(btrim(co.title_ar), ''), nullif(btrim(co.title_en), ''), co.code, c.course_id) as course_title
      into r
      from public.certificates c
      join public.profiles p on p.id = c.user_id
      left join public.courses co on co.id = c.course_id
     where c.id = l.ref_id;
    if r.email is null then v_skip := 'certificate or email missing';
    elsif r.status <> 'valid' then v_skip := 'certificate not valid';
    else d := jsonb_build_object('email', r.email, 'name', coalesce(nullif(btrim(r.holder_name), ''), r.full_name),
                                 'course_title', r.course_title, 'serial', r.serial);
    end if;
  else
    v_skip := 'unknown kind';
  end if;

  if v_skip is not null then
    if not p_dry then
      update public.email_log set status = 'skipped', last_error = v_skip, updated_at = now() where id = l.id;
    end if;
    return jsonb_build_object('ok', false, 'reason', 'skipped', 'detail', v_skip);
  end if;

  return jsonb_build_object('ok', true, 'id', l.id, 'kind', l.kind, 'status', l.status, 'data', d);
end $function$
;

CREATE OR REPLACE FUNCTION public.email_mark(p_log_id bigint, p_status text, p_error text DEFAULT NULL::text, p_msg_id text DEFAULT NULL::text, p_to text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if p_status not in ('sent', 'failed', 'queued') then
    raise exception 'invalid status';
  end if;
  update public.email_log
     set status = p_status,
         last_error = case when p_status = 'sent' then null else left(p_error, 500) end,
         provider_message_id = coalesce(left(p_msg_id, 200), provider_message_id),
         to_email = coalesce(left(p_to, 320), to_email),
         sent_at = case when p_status = 'sent' then now() else sent_at end,
         updated_at = now()
   where id = p_log_id and status = 'sending';
  return found;
end $function$
;

CREATE OR REPLACE FUNCTION public.email_queue_expiry_reminders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare r record; n integer := 0;
begin
  for r in
    select s.id, s.user_id
      from public.subscriptions s
      join public.profiles p on p.id = s.user_id
     where s.status = 'active'
       and p.status = 'active'
       and s.expires_at is not null
       and s.expires_at > now()
       and s.expires_at <= now() + interval '3 days'
       and not exists (select 1 from public.email_log l
                        where l.kind = 'expiry_reminder' and l.ref_id = s.id)
  loop
    perform public._email_enqueue('expiry_reminder', r.id, r.user_id);
    n := n + 1;
  end loop;

  for r in
    select l.id
      from public.email_log l
     where l.status = 'queued'
       and l.attempts < 5
       and l.created_at > now() - interval '3 days'
       and (l.dispatched_at is null or l.dispatched_at < now() - interval '1 hour')
  loop
    perform public._email_dispatch(r.id);
  end loop;

  return n;
exception when others then
  raise warning 'email: expiry job failed: %', sqlerrm;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.exam_review(p_attempt uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a public.exam_attempts; sa boolean; se boolean;
begin
  select * into a from public.exam_attempts where id = p_attempt and user_id = auth.uid();
  if not found or a.status = 'in_progress' then raise exception 'attempt not available'; end if;
  sa := coalesce((a.settings ->> 'show_answers')::boolean, false); se := coalesce((a.settings ->> 'show_explanations')::boolean, false);
  if not sa and not se then raise exception 'review disabled'; end if;
  return (select jsonb_agg(jsonb_build_object('id', q ->> 'id', 'qtype', q ->> 'qtype', 'stem', q ->> 'stem', 'options', q -> 'options', 'stem_en', q ->> 'stem_en', 'options_en', q -> 'options_en', 'image_url', q ->> 'image_url', 'scenario', q -> 'scenario',
      'user_answer', a.answers -> (q ->> 'id'), 'points', q -> 'points',
      'got', (select pq -> 'got' from jsonb_array_elements(a.per_q) pq where pq ->> 'id' = q ->> 'id' limit 1))
      || case when sa then jsonb_build_object('correct', q -> 'correct') else '{}'::jsonb end
      || case when se then jsonb_build_object('explanation', q ->> 'explanation', 'explanation_en', q ->> 'explanation_en') else '{}'::jsonb end order by ord)
    from jsonb_array_elements(a.questions) with ordinality as t(q, ord));
end
$function$
;

CREATE OR REPLACE FUNCTION public.exam_save(p_attempt uuid, p_answers jsonb, p_events jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a public.exam_attempts;
begin
  select * into a from public.exam_attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'attempt not found'; end if;
  if a.status <> 'in_progress' then return jsonb_build_object('closed', true); end if;
  if a.deadline is not null and now() > a.deadline + interval '30 seconds' then return jsonb_build_object('closed', true, 'result', public._finish_attempt(a.id, a.answers, p_events, 'expired')); end if;
  update public.exam_attempts set answers = coalesce(p_answers, answers), events = case when jsonb_array_length(events) < 200 then events || coalesce(p_events, '[]'::jsonb) else events end where id = p_attempt;
  return jsonb_build_object('closed', false, 'server_now', now(), 'deadline', a.deadline);
end
$function$
;

CREATE OR REPLACE FUNCTION public.exam_start(p_exam uuid, p_seb jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e public.exams; a public.exam_attempts; uid uuid := auth.uid(); used int; ids uuid[] := '{}'; dd jsonb; ptsmap jsonb := '{}'::jsonb; objs jsonb[] := '{}'; qid uuid; qr public.qb_questions; sc public.qb_scenarios;
  opts jsonb; opts_en jsonb; cor jsonb; perm int[]; n int; bpos int := 0; seed text := gen_random_uuid()::text; snapshot jsonb; settings jsonb; r record;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into e from public.exams where id = p_exam and status = 'published';
  if not found then raise exception 'exam not available'; end if;
  if not public.is_active() then raise exception 'account suspended'; end if;
  if not public.has_program_access(e.course_id) then raise exception 'no access'; end if;
  perform public._seb_check(e, p_seb);
  if e.kind = 'full' and exists (select 1 from public.exams dx where dx.course_id = e.course_id and dx.kind = 'domain' and dx.status = 'published' and not exists (select 1 from public.exam_attempts ax where ax.exam_id = dx.id and ax.user_id = uid and ax.status in ('submitted', 'expired') and ax.passed)) then raise exception 'complete domain exams first'; end if;
  if e.available_from is not null and now() < e.available_from then raise exception 'not open yet'; end if;
  if e.available_to is not null and now() > e.available_to then raise exception 'closed'; end if;
  select * into a from public.exam_attempts where exam_id = p_exam and user_id = uid and status = 'in_progress' order by started_at desc limit 1;
  if found then
    if a.deadline is not null and now() > a.deadline then perform public._finish_attempt(a.id, a.answers, '[]'::jsonb, 'expired'); else return public._attempt_payload(a); end if;
  end if;
  select count(*) into used from public.exam_attempts where exam_id = p_exam and user_id = uid and status in ('submitted', 'expired');
  if e.max_attempts is not null and used >= e.max_attempts then raise exception 'no attempts left'; end if;
  if e.kind = 'mistakes' then ids := public._mistake_ids(uid, e.course_id); elsif e.kind = 'full' and jsonb_array_length(e.distribution) > 0 then
    for dd in select * from jsonb_array_elements(e.distribution) loop
      ids := ids || array(select id from public.qb_questions where course_id = e.course_id and status = 'active' and domain = (dd ->> 'domain') order by random() limit coalesce((dd ->> 'count')::int, 0));
    end loop;
  else
    for r in select eq.question_id, eq.points from public.exam_questions eq join public.qb_questions q on q.id = eq.question_id where eq.exam_id = p_exam and q.status = 'active' order by eq.pos loop
      ids := ids || r.question_id; if r.points is not null then ptsmap := ptsmap || jsonb_build_object(r.question_id::text, r.points); end if;
    end loop;
    if e.pick_count is not null and e.pick_count < coalesce(array_length(ids, 1), 0) then ids := array(select x from unnest(ids) x order by random() limit e.pick_count); end if;
  end if;
  if coalesce(array_length(ids, 1), 0) = 0 then raise exception 'exam has no questions'; end if;
  foreach qid in array ids loop
    select * into qr from public.qb_questions where id = qid; bpos := bpos + 1; opts := qr.options; opts_en := qr.options_en; cor := qr.correct;
    if e.shuffle_options and qr.qtype in ('mcq_single', 'mcq_multi', 'graphic') then
      n := jsonb_array_length(qr.options); select array_agg(i order by random()) into perm from generate_series(0, n - 1) i;
      opts := (select jsonb_agg(qr.options -> perm[k] order by k) from generate_series(1, n) k); if jsonb_typeof(qr.options_en) = 'array' and jsonb_array_length(qr.options_en) = n then opts_en := (select jsonb_agg(qr.options_en -> perm[k] order by k) from generate_series(1, n) k); end if;
      cor := coalesce((select jsonb_agg(k - 1 order by k) from generate_series(1, n) k where (perm[k])::text in (select jsonb_array_elements_text(qr.correct))), '[]'::jsonb);
    end if;
    sc := null; if qr.scenario_id is not null then select * into sc from public.qb_scenarios where id = qr.scenario_id; end if;
    objs := objs || jsonb_build_object('id', qr.id, 'qtype', qr.qtype, 'stem', qr.stem, 'options', opts, 'stem_en', qr.stem_en, 'options_en', opts_en, 'explanation_en', qr.explanation_en, 'correct', cor, 'explanation', qr.explanation, 'points', 1,
      'domain', qr.domain, 'difficulty', qr.difficulty, 'image_url', qr.image_url, 'scenario', case when sc.id is null then null else jsonb_build_object('id', sc.id, 'title', sc.title, 'body', sc.body, 'image_url', sc.image_url) end,
      '_g', coalesce(qr.scenario_id::text, qr.id::text), '_p', bpos);
  end loop;
  select jsonb_agg(o - '_g' - '_p' order by case when e.shuffle_questions then hashtextextended(o ->> '_g' || seed, 0) else (select min((x ->> '_p')::int) from unnest(objs) x where x ->> '_g' = o ->> '_g') end, (o ->> '_p')::int) into snapshot from unnest(objs) o;
  settings := jsonb_build_object('title', e.title, 'instructions', e.instructions, 'mode', e.mode, 'duration_min', e.duration_min, 'pass_pct', e.pass_pct, 'protection', e.protection,
    'show_score', e.show_score, 'show_answers', e.show_answers, 'show_explanations', e.show_explanations, 'kind', e.kind, 'tools', e.tools);
  insert into public.exam_attempts (exam_id, user_id, exam_title, course_id, kind, mode, scoring, settings, deadline, questions)
  values (p_exam, uid, e.title, e.course_id, e.kind, e.mode, e.scoring, settings, case when e.duration_min is not null then now() + e.duration_min * interval '1 minute' when e.seconds_per_question is not null then now() + (e.seconds_per_question * jsonb_array_length(snapshot)) * interval '1 second' else null end, snapshot) returning * into a;
  return public._attempt_payload(a);
end
$function$
;

CREATE OR REPLACE FUNCTION public.exam_submit(p_attempt uuid, p_answers jsonb, p_events jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a public.exam_attempts; ans jsonb; late boolean;
begin
  select * into a from public.exam_attempts where id = p_attempt and user_id = auth.uid();
  if not found then raise exception 'attempt not found'; end if;
  if a.status <> 'in_progress' then return public._attempt_result(a); end if;
  late := a.deadline is not null and now() > a.deadline;
  ans := case when a.deadline is not null and now() > a.deadline + interval '30 seconds' then a.answers else coalesce(p_answers, a.answers) end;
  return public._finish_attempt(p_attempt, ans, p_events, case when late then 'expired' else 'submitted' end);
end
$function$
;

CREATE OR REPLACE FUNCTION public.exams_for_course(p_course text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'title', e.title, 'description', e.description, 'mode', e.mode, 'duration_min', e.duration_min, 'seconds_per_question', e.seconds_per_question, 'pass_pct', e.pass_pct,
      'max_attempts', e.max_attempts, 'required', e.required, 'available_from', e.available_from, 'available_to', e.available_to, 'cover_url', e.cover_url, 'domain', e.domain,
      'question_count', case when e.kind = 'mistakes' then coalesce(array_length(public._mistake_ids(auth.uid(), e.course_id), 1), 0) when e.kind = 'full' and jsonb_array_length(e.distribution) > 0 then (select coalesce(sum((x ->> 'count')::int), 0) from jsonb_array_elements(e.distribution) x)
                             else least(coalesce(e.pick_count, 100000), (select count(*) from public.exam_questions eq where eq.exam_id = e.id)) end,
      'locked', (e.kind = 'full' and exists (select 1 from public.exams dx where dx.course_id = e.course_id and dx.kind = 'domain' and dx.status = 'published' and not exists (select 1 from public.exam_attempts ax where ax.exam_id = dx.id and ax.user_id = auth.uid() and ax.status in ('submitted', 'expired') and ax.passed))), 'domain_total', (select count(*) from public.exams dx where dx.course_id = e.course_id and dx.kind = 'domain' and dx.status = 'published'), 'domain_passed', (select count(*) from public.exams dx where dx.course_id = e.course_id and dx.kind = 'domain' and dx.status = 'published' and exists (select 1 from public.exam_attempts ax where ax.exam_id = dx.id and ax.user_id = auth.uid() and ax.status in ('submitted', 'expired') and ax.passed)), 'attempts_used', (select count(*) from public.exam_attempts a where a.exam_id = e.id and a.user_id = auth.uid() and a.status in ('submitted', 'expired')),
      'best_pct', (select max(pct) from public.exam_attempts a where a.exam_id = e.id and a.user_id = auth.uid() and a.status in ('submitted', 'expired')),
      'in_progress', exists (select 1 from public.exam_attempts a where a.exam_id = e.id and a.user_id = auth.uid() and a.status = 'in_progress' and (a.deadline is null or a.deadline > now())),
      'last_attempt', (select a.id from public.exam_attempts a where a.exam_id = e.id and a.user_id = auth.uid() and a.status in ('submitted', 'expired') order by a.submitted_at desc limit 1)
    ) order by e.created_at), '[]'::jsonb)
  from public.exams e where e.course_id = p_course and e.status = 'published' and public.has_program_access(e.course_id) and (e.kind <> 'mistakes' or coalesce(array_length(public._mistake_ids(auth.uid(), e.course_id), 1), 0) > 0);
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ph text := nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''); co text := left(nullif(btrim(new.raw_user_meta_data ->> 'country'), ''), 60); ci text := left(nullif(btrim(new.raw_user_meta_data ->> 'city'), ''), 60);
begin
  if ph is not null and ph !~ '^[0-9+() -]{5,25}$' then ph := null; end if;
  insert into public.profiles (id, full_name, email, role, phone, country, city)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.email, 'learner', ph, co, ci);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.has_course_access(p_course text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.is_admin()
    or not public.course_gated(p_course)
    or exists (
      select 1 from public.subscriptions s join public.program_courses pc on pc.program_id = s.program_id
      where s.user_id = auth.uid() and pc.course_id = p_course and s.status = 'active' and s.scope = 'full'
        and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now()));
$function$
;

CREATE OR REPLACE FUNCTION public.has_program_access(p_program text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.is_admin()
    or not coalesce((select requires_subscription from public.course_access where program_id = p_program), false)
    or exists (select 1 from public.subscriptions s where s.user_id = auth.uid() and s.program_id = p_program and s.status = 'active'
        and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now()));
$function$
;

CREATE OR REPLACE FUNCTION public.is_active()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select status = 'active' from public.profiles where id = auth.uid()), true);
$function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$function$
;

-- lesson_complete / lesson_open / lesson_progress_reset: added by migration 20261202100000
CREATE OR REPLACE FUNCTION public.lesson_complete(p_unit text, p_idx integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); d interval := public._lesson_min_dwell(); o timestamptz; lastc timestamptz; w numeric;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_unit is null or p_idx is null or p_idx < 0 then raise exception 'invalid lesson' using errcode = '22023'; end if;
  if exists (select 1 from public.lesson_progress where user_id = uid and course_id = p_unit and lesson_idx = p_idx) then
    return jsonb_build_object('done', true);
  end if;
  if not public.is_active() then raise exception 'account suspended' using errcode = '42501'; end if;
  if not public.has_course_access(p_unit) then raise exception 'no active subscription' using errcode = '42501'; end if;
  if not public.lesson_visible(p_unit, p_idx) then raise exception 'lesson not available' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('lesson_complete:' || uid::text));
  if exists (select 1 from public.lesson_progress where user_id = uid and course_id = p_unit and lesson_idx = p_idx) then
    return jsonb_build_object('done', true);
  end if;
  select opened_at into o from public.lesson_opens where user_id = uid and course_id = p_unit and lesson_idx = p_idx;
  if o is null then
    insert into public.lesson_opens (user_id, course_id, lesson_idx) values (uid, p_unit, p_idx) on conflict do nothing;
    return jsonb_build_object('done', false, 'reason', 'not_opened', 'wait_s', ceil(extract(epoch from d))::int);
  end if;
  select max(completed_at) into lastc from public.lesson_progress where user_id = uid and completed_at > now() - d;
  w := greatest(extract(epoch from (o + d) - now()), coalesce(extract(epoch from (lastc + d) - now()), 0));
  if w > 0 then
    return jsonb_build_object('done', false, 'reason', 'too_soon', 'wait_s', greatest(ceil(w), 1)::int);
  end if;
  insert into public.lesson_progress (user_id, course_id, lesson_idx, completed_at, opened_at)
    values (uid, p_unit, p_idx, now(), o)
    on conflict (user_id, course_id, lesson_idx) do nothing;
  return jsonb_build_object('done', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.lesson_open(p_unit text, p_idx integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); v timestamptz;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_unit is null or p_idx is null or p_idx < 0 then raise exception 'invalid lesson' using errcode = '22023'; end if;
  if not public.is_active() then raise exception 'account suspended' using errcode = '42501'; end if;
  if not public.has_course_access(p_unit) then raise exception 'no active subscription' using errcode = '42501'; end if;
  if not public.lesson_visible(p_unit, p_idx) then raise exception 'lesson not available' using errcode = '42501'; end if;
  insert into public.lesson_opens (user_id, course_id, lesson_idx) values (uid, p_unit, p_idx)
    on conflict (user_id, course_id, lesson_idx) do nothing;
  select opened_at into v from public.lesson_opens where user_id = uid and course_id = p_unit and lesson_idx = p_idx;
  return jsonb_build_object('opened_at', v,
    'done', exists (select 1 from public.lesson_progress where user_id = uid and course_id = p_unit and lesson_idx = p_idx),
    'min_seconds', ceil(extract(epoch from public._lesson_min_dwell()))::int);
end $function$
;

CREATE OR REPLACE FUNCTION public.lesson_progress_reset(p_units text[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_units is null or cardinality(p_units) = 0 or cardinality(p_units) > 500 then raise exception 'invalid units' using errcode = '22023'; end if;
  delete from public.lesson_progress where user_id = uid and course_id = any (p_units);
  get diagnostics n = row_count;
  delete from public.lesson_opens where user_id = uid and course_id = any (p_units);
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.lesson_visible(p_unit text, p_idx integer)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.is_admin() or exists (select 1 from public.lesson_outline o
    where o.course_id = p_unit and o.lesson_idx = p_idx and o.status = 'published' and not o.hidden and public.unit_public(p_unit));
$function$
;

CREATE OR REPLACE FUNCTION public.my_exam_attempts(p_course text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'exam_id', a.exam_id, 'exam_title', a.exam_title, 'kind', a.kind,
    'started_at', a.started_at, 'submitted_at', a.submitted_at, 'status', a.status,
    'score', a.score, 'max_score', a.max_score, 'pct', a.pct, 'passed', a.passed,
    'pass_pct', (select e.pass_pct from public.exams e where e.id = a.exam_id),
    'q_count', coalesce(jsonb_array_length(a.questions), 0),
    'answered', (select count(*) from jsonb_object_keys(coalesce(a.answers, '{}'::jsonb))),
    'domain_scores', a.domain_scores,
    'can_review', (coalesce((a.settings ->> 'show_answers')::boolean, false) or coalesce((a.settings ->> 'show_explanations')::boolean, false))
  ) order by a.started_at desc), '[]'::jsonb)
  from public.exam_attempts a
  where a.user_id = auth.uid() and a.course_id = p_course and a.status in ('submitted', 'expired') and public.has_program_access(a.course_id);
$function$
;

CREATE OR REPLACE FUNCTION public.quiz_counts()
 RETURNS TABLE(course_id text, n bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select q.course_id, count(*) from public.quiz_content q where public.unit_public(q.course_id) or public.is_admin() group by q.course_id;
$function$
;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.seb_requirement(p_exam uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e public.exams; s public.seb_settings;
begin
  select * into e from public.exams where id = p_exam; if not found then return jsonb_build_object('required', false); end if;
  select * into s from public.seb_settings where id = 1;
  return jsonb_build_object('required', public._seb_required(e), 'config_url', s.config_url, 'keys', coalesce(array_length(s.config_keys, 1), 0) + coalesce(array_length(s.exam_keys, 1), 0) > 0);
end $function$
;

CREATE OR REPLACE FUNCTION public.unit_public(p_unit text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.program_courses pc
    join public.courses c on c.id = pc.program_id
    join public.course_units u on u.course_id = pc.course_id
    where pc.course_id = p_unit and c.status = 'published' and not u.hidden);
$function$
;

CREATE OR REPLACE FUNCTION public.verify_certificate(p_serial text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select jsonb_build_object('serial', c.serial, 'cert_no', c.cert_no, 'holder_name', c.holder_name, 'course_id', c.course_id, 'course_title', co.title_ar, 'issued_at', c.issued_at, 'status', c.status, 'hours', c.hours)
    from public.certificates c left join public.courses co on co.id = c.course_id where upper(c.serial) = upper(btrim(p_serial))), jsonb_build_object('status', 'not_found'));
$function$
;
