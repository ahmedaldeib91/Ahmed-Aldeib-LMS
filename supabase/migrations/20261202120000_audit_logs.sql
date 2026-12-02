-- System Administration, phase 1 (database): immutable audit log.
--
-- audit_logs        append-only log of admin/system/auth actions. Readable only by admins (RLS);
--                   no INSERT/UPDATE/DELETE privilege for anon/authenticated/service_role; BEFORE
--                   UPDATE/DELETE/TRUNCATE triggers raise for every role, including the table owner.
--                   Maintenance (retention / purge) is still possible for the migration owner or a
--                   superuser, deliberately and visibly:
--                     begin; alter table public.audit_logs disable trigger audit_logs_immutable_row;
--                            delete from public.audit_logs where created_at < now() - interval '2 years';
--                            alter table public.audit_logs enable trigger audit_logs_immutable_row; commit;
--                   (or `set session_replication_role = replica` as superuser). No FK points to or from
--                   this table, so deleting users/courses never needs to touch it.
-- _audit(...)       internal writer (SECURITY DEFINER, EXECUTE revoked from everyone). Fills actor from
--                   auth.uid() + profiles, IP from request.headers x-forwarded-for (first hop), user agent.
--                   Never raises: any failure is logged to the server log and swallowed.
-- _audit_row()      AFTER INSERT/UPDATE/DELETE row trigger on admin-managed tables. Exception-safe (an
--                   audit failure can never break the original write). Large values are replaced by
--                   {_len,_md5}; lesson HTML/notes and question bodies are never stored, only sizes/hashes;
--                   SEB keys are stored as count + hash. UPDATEs that change nothing (or only
--                   updated_at / cur_ver) are not logged.
-- log_client_event  authenticated-only, whitelist login/logout/password_change/password_reset_request,
--                   max 20 events / minute / user.
-- admin_audit_list / admin_audit_export / admin_auth_events  admin-only readers.
-- admin_set_user_password  re-created with its body unchanged plus one `perform public._audit(...)`
--                   line (guarded: the migration aborts if the live body is not the expected one).
--
-- Rollback (run as postgres, in this order):
--   drop trigger if exists audit_row on public.profiles; (repeat for every table listed in section 5)
--   -- restore admin_set_user_password from supabase/live/04b_functions.sql (body without the perform line)
--   drop function if exists public.admin_auth_events(int, timestamptz);
--   drop function if exists public.admin_audit_export(text, text, text, uuid, timestamptz, timestamptz, int);
--   drop function if exists public.admin_audit_list(text, text, text, uuid, timestamptz, timestamptz, int, bigint);
--   drop function if exists public._audit_filtered(text, text, text, uuid, timestamptz, timestamptz, bigint, int);
--   drop function if exists public.log_client_event(text, text, jsonb);
--   drop function if exists public._audit_row();
--   drop function if exists public._audit_sanitize(text, jsonb);
--   drop function if exists public._audit(text, text, text, text, text, jsonb, jsonb, jsonb, uuid, text, text);
--   drop function if exists public._audit_trim(jsonb);
--   drop table if exists public.audit_logs;   -- triggers are dropped with the table
--   drop function if exists public._audit_logs_immutable();

-- ============================================================ 1. table
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  actor_name text,
  actor_role text,
  action text not null check (action ~ '^[a-z][a-z0-9_]{1,39}$'),
  section text not null check (section in ('users', 'courses', 'exams', 'questions', 'certificates', 'subscriptions',
                                           'settings', 'integrations', 'lessons', 'files', 'system', 'auth', 'groups')),
  entity_type text,
  entity_id text,
  entity_label text,
  ip inet,
  user_agent text,
  details jsonb,
  old_value jsonb,
  new_value jsonb
);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index if not exists audit_logs_section_action_idx on public.audit_logs (section, action, created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon, authenticated, service_role;
grant select on public.audit_logs to authenticated;
drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs for select to authenticated using ((select public.is_admin()));

-- ============================================================ 2. immutability
create or replace function public._audit_logs_immutable()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception '% is append-only (% rejected)', tg_table_name, tg_op using errcode = '42501';
end $$;
revoke execute on function public._audit_logs_immutable() from public, anon, authenticated, service_role;

drop trigger if exists audit_logs_immutable_row on public.audit_logs;
create trigger audit_logs_immutable_row before update or delete on public.audit_logs
  for each row execute function public._audit_logs_immutable();
drop trigger if exists audit_logs_immutable_truncate on public.audit_logs;
create trigger audit_logs_immutable_truncate before truncate on public.audit_logs
  for each statement execute function public._audit_logs_immutable();

-- ============================================================ 3. helpers
-- Replace any top-level value longer than 500 chars by {_len,_md5}; cap the whole object at 16 KB.
create or replace function public._audit_trim(j jsonb)
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare k text; v jsonb; t text; o jsonb := '{}'::jsonb;
begin
  if j is null then return null; end if;
  if jsonb_typeof(j) <> 'object' then
    t := j::text;
    if length(t) > 2000 then return jsonb_build_object('_len', length(t), '_md5', md5(t)); end if;
    return j;
  end if;
  for k, v in select e.key, e.value from jsonb_each(j) e loop
    t := case when jsonb_typeof(v) = 'string' then v #>> '{}' else v::text end;
    if length(t) > 500 then
      o := o || jsonb_build_object(k, jsonb_build_object('_len', length(t), '_md5', md5(t)));
    else
      o := o || jsonb_build_object(k, v);
    end if;
  end loop;
  if length(o::text) > 16000 then return jsonb_build_object('_truncated', true, '_len', length(o::text)); end if;
  return o;
end $$;
revoke execute on function public._audit_trim(jsonb) from public, anon, authenticated, service_role;

create or replace function public._audit(
  p_action text, p_section text, p_entity_type text default null, p_entity_id text default null,
  p_entity_label text default null, p_details jsonb default null, p_old jsonb default null, p_new jsonb default null,
  p_actor uuid default null, p_ip text default null, p_ua text default null)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_claims jsonb; v_hdr jsonb; v_uid uuid; v_ip inet; v_raw text; v_ua text;
  v_email text; v_name text; v_role text; v_id bigint;
begin
  begin v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb; exception when others then v_claims := null; end;
  begin v_hdr := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then v_hdr := null; end;
  v_uid := coalesce(p_actor, auth.uid());
  v_raw := coalesce(nullif(btrim(p_ip), ''),
                    nullif(btrim(split_part(coalesce(v_hdr ->> 'x-forwarded-for', ''), ',', 1)), ''),
                    nullif(btrim(v_hdr ->> 'x-real-ip'), ''),
                    nullif(btrim(v_hdr ->> 'cf-connecting-ip'), ''));
  begin v_ip := v_raw::inet; exception when others then v_ip := null; end;
  v_ua := left(coalesce(p_ua, v_hdr ->> 'user-agent'), 400);
  if v_uid is not null then
    select p.email, p.full_name, p.role into v_email, v_name, v_role from public.profiles p where p.id = v_uid;
  end if;
  v_role := coalesce(v_role, case when p_actor is null then v_claims ->> 'role' end, case when v_uid is null then 'system' end);
  if p_actor is null then v_email := coalesce(v_email, v_claims ->> 'email'); end if;
  insert into public.audit_logs (actor_id, actor_email, actor_name, actor_role, action, section, entity_type, entity_id,
                                 entity_label, ip, user_agent, details, old_value, new_value)
  values (v_uid, left(v_email, 320), left(v_name, 200), left(v_role, 40), p_action, p_section, left(p_entity_type, 60),
          left(p_entity_id, 200), left(p_entity_label, 200), v_ip, v_ua,
          public._audit_trim(p_details), public._audit_trim(p_old), public._audit_trim(p_new))
  returning id into v_id;
  return v_id;
exception when others then
  raise log '_audit failed (% / %): %', p_section, p_action, sqlerrm;
  return null;
end $$;
revoke execute on function public._audit(text, text, text, text, text, jsonb, jsonb, jsonb, uuid, text, text)
  from public, anon, authenticated, service_role;

-- Per-table redaction BEFORE change detection: no lesson HTML, no question bodies, no SEB keys.
create or replace function public._audit_sanitize(p_table text, r jsonb)
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select case
    when r is null then null
    when p_table = 'lesson_content' then
      (r - 'html' - 'notes') || jsonb_build_object(
        'html', jsonb_build_object('_len', length(coalesce(r ->> 'html', '')), '_md5', md5(coalesce(r ->> 'html', ''))),
        'notes', jsonb_build_object('_len', length(coalesce(r ->> 'notes', '')), '_md5', md5(coalesce(r ->> 'notes', ''))))
    when p_table = 'qb_questions' then
      jsonb_build_object('id', r -> 'id', 'course_id', r -> 'course_id', 'qtype', r -> 'qtype', 'status', r -> 'status',
        'domain', r -> 'domain', 'topic', r -> 'topic', 'subtopic', r -> 'subtopic', 'difficulty', r -> 'difficulty',
        'points', r -> 'points', 'scenario_id', r -> 'scenario_id', 'source', r -> 'source',
        'stem_excerpt', left(r ->> 'stem', 120),
        'content_md5', md5(concat_ws('|', r ->> 'stem', r ->> 'options', r ->> 'correct', r ->> 'explanation',
                                     r ->> 'stem_en', r ->> 'options_en', r ->> 'explanation_en', r ->> 'reference_note',
                                     r ->> 'image_url', r ->> 'keywords')))
    when p_table = 'qb_scenarios' then
      (r - 'body') || jsonb_build_object('body', jsonb_build_object('_len', length(coalesce(r ->> 'body', '')), '_md5', md5(coalesce(r ->> 'body', ''))))
    when p_table = 'seb_settings' then
      (r - 'config_keys' - 'exam_keys') || jsonb_build_object(
        'config_keys', jsonb_build_object('_count', jsonb_array_length(coalesce(r -> 'config_keys', '[]'::jsonb)), '_md5', md5(coalesce(r ->> 'config_keys', ''))),
        'exam_keys', jsonb_build_object('_count', jsonb_array_length(coalesce(r -> 'exam_keys', '[]'::jsonb)), '_md5', md5(coalesce(r ->> 'exam_keys', ''))))
    else r
  end;
$$;
revoke execute on function public._audit_sanitize(text, jsonb) from public, anon, authenticated, service_role;

-- ============================================================ 4. row trigger
-- tg_argv: [0] section, [1] entity_type, [2..] key columns joined with ':' into entity_id.
create or replace function public._audit_row()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  raw_old jsonb; raw_new jsonb; o jsonb; n jsonb; r jsonb; changed text[] := '{}'; ids text[] := '{}';
  v_action text; v_label text; i int; k text;
  ign constant text[] := array['updated_at', 'cur_ver'];
begin
  if tg_op in ('UPDATE', 'DELETE') then raw_old := to_jsonb(old); end if;
  if tg_op in ('UPDATE', 'INSERT') then raw_new := to_jsonb(new); end if;
  o := public._audit_sanitize(tg_table_name, raw_old);
  n := public._audit_sanitize(tg_table_name, raw_new);

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(e.key order by e.key), '{}') into changed
      from jsonb_each(n) e where e.key <> all (ign) and e.value is distinct from (o -> e.key);
    if cardinality(changed) = 0 then return null; end if;
    select jsonb_object_agg(e.key, e.value) into o from jsonb_each(o) e where e.key = any (changed);
    select jsonb_object_agg(e.key, e.value) into n from jsonb_each(n) e where e.key = any (changed);
  end if;

  r := coalesce(raw_new, raw_old);
  for i in 2 .. tg_nargs - 1 loop
    ids := ids || coalesce(r ->> tg_argv[i], '');
  end loop;
  v_label := left(coalesce(r ->> 'title_ar', r ->> 'title', r ->> 'full_name', r ->> 'serial', r ->> 'name',
                           r ->> 'file_name', r ->> 'code', left(r ->> 'stem', 80), r ->> 'email', r ->> 'holder_name'), 200);

  v_action := case tg_op when 'INSERT' then 'create' when 'DELETE' then 'delete' else 'update' end;
  if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
    if 'role' = any (changed) then v_action := 'role_change';
    elsif 'status' = any (changed) then v_action := 'status_change'; end if;
  elsif tg_table_name = 'certificates' then
    if tg_op = 'INSERT' then v_action := 'cert_issue';
    elsif tg_op = 'DELETE' then v_action := 'cert_delete';
    elsif 'status' = any (changed) and raw_new ->> 'status' = 'revoked' then v_action := 'cert_revoke';
    elsif 'status' = any (changed) and raw_new ->> 'status' = 'valid' then v_action := 'cert_restore'; end if;
  elsif tg_table_name = 'subscriptions' and tg_op = 'UPDATE' and 'status' = any (changed) then
    v_action := case raw_new ->> 'status' when 'cancelled' then 'sub_cancel' when 'active' then 'sub_activate' else 'sub_status' end;
  end if;

  perform public._audit(v_action, tg_argv[0], tg_argv[1], array_to_string(ids, ':'), v_label,
    jsonb_build_object('table', tg_table_name, 'op', lower(tg_op), 'changed', to_jsonb(changed)),
    case when tg_op = 'INSERT' then null else o end,
    case when tg_op = 'DELETE' then null else n end);
  return null;
exception when others then
  raise log '_audit_row failed on %: %', tg_table_name, sqlerrm;
  return null;
end $$;
revoke execute on function public._audit_row() from public, anon, authenticated, service_role;

-- ============================================================ 5. attach triggers
-- Not attached (deliberately): subscription_events (already an append-only log written by the admin
-- subscription RPCs), exam_attempts (learner activity, no admin RPC modifies attempts), quiz_content
-- (legacy delete+reinsert on every save), lesson_files_orphans (internal queue), platform_settings and
-- integrations (audited inside their RPCs, see the next migrations).
do $$
declare t record;
begin
  for t in select * from (values
    ('profiles',             array['users', 'user', 'id']),
    ('courses',              array['courses', 'course', 'id']),
    ('course_access',        array['courses', 'program_access', 'program_id']),
    ('course_units',         array['courses', 'unit', 'course_id']),
    ('program_courses',      array['courses', 'program_course', 'program_id', 'course_id']),
    ('lesson_outline',       array['lessons', 'lesson_outline', 'course_id', 'lesson_idx']),
    ('lesson_content',       array['lessons', 'lesson', 'course_id', 'lesson_idx']),
    ('lesson_files',         array['files', 'lesson_file', 'id']),
    ('exams',                array['exams', 'exam', 'id']),
    ('exam_questions',       array['exams', 'exam_question', 'exam_id', 'question_id']),
    ('seb_settings',         array['exams', 'seb_settings', 'id']),
    ('qb_questions',         array['questions', 'question', 'id']),
    ('qb_scenarios',         array['questions', 'scenario', 'id']),
    ('certificates',         array['certificates', 'certificate', 'id']),
    ('certificate_settings', array['certificates', 'certificate_settings', 'course_id']),
    ('subscriptions',        array['subscriptions', 'subscription', 'id']),
    ('course_groups',        array['groups', 'group', 'id']),
    ('group_members',        array['groups', 'group_member', 'group_id', 'user_id'])
  ) as v(tbl, args) loop
    execute format('drop trigger if exists audit_row on public.%I', t.tbl);
    execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function public._audit_row(%s)',
                   t.tbl, (select string_agg(quote_literal(a), ', ') from unnest(t.args) a));
  end loop;
end $$;

-- ============================================================ 6. client events (login/logout)
create or replace function public.log_client_event(p_action text, p_section text default 'auth', p_details jsonb default null)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); d jsonb; n int;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_action is null or p_action not in ('login', 'logout', 'password_change', 'password_reset_request') then
    raise exception 'invalid action' using errcode = '22023';
  end if;
  if coalesce(p_section, 'auth') <> 'auth' then raise exception 'invalid section' using errcode = '22023'; end if;
  if p_details is not null and jsonb_typeof(p_details) = 'object' then
    select jsonb_object_agg(e.key, e.value) into d from jsonb_each(p_details) e
     where e.key ~ '^[A-Za-z0-9_]{1,40}$' and e.key !~* '(pass|secret|token|key|otp|code)';
    if d is not null and length(d::text) > 2000 then d := jsonb_build_object('_truncated', true); end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('log_client_event:' || uid::text));
  select count(*) into n from public.audit_logs
   where actor_id = uid and section = 'auth' and created_at > clock_timestamp() - interval '1 minute';
  if n >= 20 then raise exception 'rate limited' using errcode = '54000'; end if;
  perform public._audit(p_action, 'auth', 'user', uid::text, null, d);
  return true;
end $$;
revoke execute on function public.log_client_event(text, text, jsonb) from public, anon, service_role;
grant execute on function public.log_client_event(text, text, jsonb) to authenticated;

-- ============================================================ 7. admin readers
create or replace function public._audit_filtered(p_q text, p_action text, p_section text, p_actor uuid,
  p_from timestamptz, p_to timestamptz, p_before bigint, p_limit int)
returns setof public.audit_logs language sql stable set search_path = public, pg_temp as $$
  with q as (select case when nullif(btrim(p_q), '') is null then null
                    else '%' || replace(replace(replace(left(btrim(p_q), 200), '\', '\\'), '%', '\%'), '_', '\_') || '%' end as pat)
  select l.* from public.audit_logs l, q
   where (p_action is null or l.action = p_action)
     and (p_section is null or l.section = p_section)
     and (p_actor is null or l.actor_id = p_actor)
     and (p_from is null or l.created_at >= p_from)
     and (p_to is null or l.created_at < p_to)
     and (p_before is null or l.id < p_before)
     and (q.pat is null or l.actor_email ilike q.pat or l.actor_name ilike q.pat or l.entity_label ilike q.pat
          or l.entity_id ilike q.pat or l.action ilike q.pat or l.entity_type ilike q.pat or host(l.ip) ilike q.pat)
   order by l.id desc
   limit p_limit;
$$;
revoke execute on function public._audit_filtered(text, text, text, uuid, timestamptz, timestamptz, bigint, int)
  from public, anon, authenticated, service_role;

create or replace function public.admin_audit_list(p_q text default null, p_action text default null, p_section text default null,
  p_actor uuid default null, p_from timestamptz default null, p_to timestamptz default null,
  p_limit int default 50, p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int := least(greatest(coalesce(p_limit, 50), 1), 200); rows jsonb; total int; last_id bigint;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(f) order by f.id desc), '[]'::jsonb), min(f.id) into rows, last_id
    from public._audit_filtered(p_q, p_action, p_section, p_actor, p_from, p_to, p_before, lim) f;
  select count(*) into total from public._audit_filtered(p_q, p_action, p_section, p_actor, p_from, p_to, null, 10001) c;
  return jsonb_build_object('rows', rows, 'total', least(total, 10000), 'total_capped', total > 10000,
                            'next_before', case when jsonb_array_length(rows) = lim then last_id end);
end $$;
revoke execute on function public.admin_audit_list(text, text, text, uuid, timestamptz, timestamptz, int, bigint) from public, anon, service_role;
grant execute on function public.admin_audit_list(text, text, text, uuid, timestamptz, timestamptz, int, bigint) to authenticated;

create or replace function public.admin_audit_export(p_q text default null, p_action text default null, p_section text default null,
  p_actor uuid default null, p_from timestamptz default null, p_to timestamptz default null, p_limit int default 10000)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare lim int := least(greatest(coalesce(p_limit, 10000), 1), 10000); rows jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(f) order by f.id desc), '[]'::jsonb) into rows
    from public._audit_filtered(p_q, p_action, p_section, p_actor, p_from, p_to, null, lim) f;
  perform public._audit('export', 'system', 'audit_logs', null, 'audit log export',
    jsonb_build_object('rows', jsonb_array_length(rows), 'filters', jsonb_strip_nulls(jsonb_build_object(
      'q', left(p_q, 200), 'action', p_action, 'section', p_section, 'actor', p_actor, 'from', p_from, 'to', p_to))));
  return rows;
end $$;
revoke execute on function public.admin_audit_export(text, text, text, uuid, timestamptz, timestamptz, int) from public, anon, service_role;
grant execute on function public.admin_audit_export(text, text, text, uuid, timestamptz, timestamptz, int) to authenticated;

-- Login evidence available in the database:
--   auth.sessions             one row per live session (created_at = sign-in time, ip, user_agent); rows are
--                             deleted on logout / expiry, so this is NOT a full history.
--   auth.audit_log_entries    GoTrue audit trail; EMPTY on this project (Supabase now ships auth audit events
--                             to the log pipeline: Dashboard > Logs > Auth). Read here so it shows up if enabled.
--   public.audit_logs (auth)  events the front-end reports through log_client_event.
-- Failed password attempts are never written to the database by Supabase Auth.
create or replace function public.admin_auth_events(p_limit int default 100, p_before timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int := least(greatest(coalesce(p_limit, 100), 1), 500); ev jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  with e as (
    select s.created_at as at, 'login'::text as kind, 'auth.sessions'::text as source, s.user_id, u.email::text as email,
           host(s.ip) as ip, left(s.user_agent, 300) as user_agent,
           jsonb_build_object('last_active', coalesce(s.refreshed_at::timestamptz, s.updated_at), 'aal', s.aal::text, 'session_live', true) as extra
      from auth.sessions s left join auth.users u on u.id = s.user_id
    union all
    select a.created_at, coalesce(a.payload ->> 'action', 'unknown'), 'auth.audit_log_entries',
           case when (a.payload ->> 'actor_id') ~* '^[0-9a-f-]{36}$' then (a.payload ->> 'actor_id')::uuid end,
           a.payload ->> 'actor_username', nullif(a.ip_address, ''), null,
           jsonb_build_object('log_type', a.payload ->> 'log_type')
      from auth.audit_log_entries a
    union all
    select l.created_at, l.action, 'audit_logs', l.actor_id, l.actor_email, host(l.ip), l.user_agent, l.details
      from public.audit_logs l where l.section = 'auth'
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) into ev
    from (select * from e where p_before is null or e.at < p_before order by e.at desc limit lim) x;
  return jsonb_build_object('events', ev,
    'sources', jsonb_build_object(
      'sessions_live', (select count(*) from auth.sessions),
      'auth_audit_log_entries', (select count(*) from auth.audit_log_entries),
      'client_events', (select count(*) from public.audit_logs where section = 'auth')),
    'failed_logins_available', false,
    'notes', jsonb_build_array(
      'auth.sessions rows are removed on logout/expiry: they show current sessions, not full login history',
      'Failed sign-in attempts are not stored in the database by Supabase Auth; see Dashboard > Logs > Auth',
      'auth.audit_log_entries is empty on this project (auth audit events go to the Supabase log pipeline)'));
end $$;
revoke execute on function public.admin_auth_events(int, timestamptz) from public, anon, service_role;
grant execute on function public.admin_auth_events(int, timestamptz) to authenticated;

-- ============================================================ 8. password resets by admins
-- Body below is the live body (md5 ae7651a3315ffd9c6aa7abcf8c18e49f) plus ONE line: perform public._audit(...).
-- The password value is never passed to the audit log.
do $$
begin
  if (select md5(p.prosrc) from pg_proc p where p.oid = 'public.admin_set_user_password(uuid, text)'::regprocedure)
     is distinct from 'ae7651a3315ffd9c6aa7abcf8c18e49f' then
    raise exception 'admin_set_user_password body differs from the expected live version; not replacing';
  end if;
end $$;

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
end $function$;
