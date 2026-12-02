-- LIVE SNAPSHOT addendum 2026-12-02: System Administration phase 1 (database + server layer).
-- Objects: audit_logs, platform_settings, platform_settings_history, integrations, integration_events,
-- dev_versions, dev_reports, their RLS policies, grants, triggers and every function they use.
-- This file is the exact DDL that was applied to production (migrations 20261202120000..20261202120400,
-- concatenated; 20261202120100 already carries the regex fix of 20261202120400). Rollback SQL is in each header.
-- Applied via apply_migration as: audit_logs, platform_settings, integrations_registry, dev_reports,
-- fix_setting_validate_regex.


-- ======================================================================
-- source: migrations/20261202120000_audit_logs.sql
-- ======================================================================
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

-- ======================================================================
-- source: migrations/20261202120100_platform_settings.sql
-- ======================================================================
-- System Administration, phase 1 (database): platform settings store.
--
-- platform_settings          key -> jsonb value. EMPTY table = current look (defaults live in client code);
--                            nothing is seeded. scope is decided by the server (_setting_scope) and enforced by a
--                            CHECK constraint, so a client can never mark an admin key public.
-- platform_settings_history  one row per changed key (old/new value, who, when, note). Append-only
--                            (same immutability triggers as audit_logs). Enables "restore previous" (re-save
--                            old_value) and "revert to default" (save JSON null / reset a group).
-- Reads:  public_platform_settings()  anon + authenticated, scope='public' rows only.
--         admin_get_settings(), admin_settings_history()  admin only.
-- Writes: admin_save_settings(), admin_reset_settings()  admin only; no direct table writes for anyone.
--
-- Key grammar: <group>.<leaf>[.<leaf>]{0,2}, groups: brand, theme.public, theme.instructor, theme.student,
-- badges, exam_display, i18n, general, registration, notifications, security, privacy, maintenance.
-- Scope: security.* and notifications.* are 'admin' unless the leaf starts with public_; any leaf starting
-- with admin_ is 'admin'; everything else is 'public'.
-- Value shape is chosen by the leaf name (see _setting_validate): *_color -> #RRGGBB, *_url/logo/... -> https
-- or same-origin path, font_size 10..40, spacing/radius/gap/padding/margin 0..64, *mode/*layout/... enums,
-- booleans for enabled/is_/show_/..., e-mail, phone, dates, counts, bilingual text {ar,en} <= 2000 chars.
-- Secret-looking leaves (password, token, secret, api_key, ...) are rejected: secrets never live here.
-- The front-end phase may need new leaf names: extend _setting_validate with CREATE OR REPLACE.
--
-- Rollback:
--   drop function if exists public.public_platform_settings();
--   drop function if exists public.admin_get_settings();
--   drop function if exists public.admin_save_settings(jsonb, text, timestamptz);
--   drop function if exists public.admin_reset_settings(text, text);
--   drop function if exists public.admin_settings_history(text, int);
--   drop table if exists public.platform_settings_history;
--   drop table if exists public.platform_settings;
--   drop function if exists public._setting_validate(text, jsonb);
--   drop function if exists public._setting_scope(text);

-- ============================================================ 1. helpers
create or replace function public._setting_scope(p_key text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case
    when regexp_replace(p_key, '^.*\.', '') like 'admin\_%' then 'admin'
    when p_key ~ '^(security|notifications)\.' and regexp_replace(p_key, '^.*\.', '') not like 'public\_%' then 'admin'
    else 'public' end;
$$;
revoke execute on function public._setting_scope(text) from public, anon, authenticated, service_role;

-- Returns NULL when (key, value) is acceptable, otherwise an error message.
create or replace function public._setting_validate(p_key text, v jsonb)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare
  leaf text; t text; s text; num numeric; e record;
  re_https constant text := '^https://[A-Za-z0-9.-]+(:[0-9]{2,5})?(/[^\s"''<>\\`]*)?$';
  re_path  constant text := '^/?[A-Za-z0-9_-][A-Za-z0-9._/-]{0,255}$';  -- PG regex repetition max is 255 (fixed by 20261202120400)
  re_email constant text := '^[^\s@<>()"'',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$';
  re_ctrl  constant text := '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]';
begin
  if p_key is null or length(p_key) > 120 or p_key !~ ('^(brand|theme\.(public|instructor|student)|badges|exam_display|i18n|general|registration|notifications|security|privacy|maintenance)'
                                                        || '\.[a-z][a-z0-9_]{0,60}(\.[a-z][a-z0-9_]{0,60}){0,2}$') then
    return 'unknown key';
  end if;
  leaf := regexp_replace(p_key, '^.*\.', '');
  if leaf ~ '(^|_)(secret|secrets|token|tokens|password|passwd|api_?key|private_?key|client_secret|credential|credentials)$' then
    return 'secret-like keys are not allowed in settings';
  end if;
  if v is null or jsonb_typeof(v) = 'null' then return 'null value (use reset)'; end if;
  if length(v::text) > 8000 then return 'value too large'; end if;
  if v::text ~* '"(api_?key|secret|token|password|private_?key)"\s*:' then return 'secret-like nested key'; end if;
  t := jsonb_typeof(v);
  s := case when t = 'string' then v #>> '{}' end;
  if s is not null and (s ~ re_ctrl or s ~* '(<\s*script|javascript:|vbscript:|data:text/html)') then return 'invalid characters'; end if;
  if t = 'number' then num := (v #>> '{}')::numeric; end if;

  -- booleans
  if leaf ~ '(^|_)(enabled|disabled|visible|hidden|required|allowed|active)$' or leaf ~ '^(is|show|hide|allow|enable|require|use|has|auto)_' then
    return case when t = 'boolean' then null else 'boolean expected' end;
  end if;
  -- colors
  if leaf ~ '(^|_)colou?r$' or leaf ~ '^colou?r_' then
    return case when s ~ '^#[0-9A-Fa-f]{6}$' then null else 'color must be #RRGGBB' end;
  end if;
  -- URLs / images
  if leaf ~ '(^|_)(url|href|link|logo|image|img|icon|favicon|avatar|cover|banner|background_image)$' then
    if s is null or length(s) > 500 then return 'url string expected (<= 500)'; end if;
    return case when s = '' or s ~ re_https or (s ~ re_path and s !~ '\.\.') then null else 'url must be https:// or a same-origin path' end;
  end if;
  -- sizes / spacing
  if leaf ~ '(^|_)font_size$' then
    return case when num between 10 and 40 then null else 'font size must be 10..40' end;
  end if;
  if leaf ~ '(^|_)(spacing|radius|gap|padding|margin)$' then
    return case when num between 0 and 64 then null else 'value must be 0..64' end;
  end if;
  if leaf ~ '(^|_)line_height$' then
    return case when num between 0.8 and 3 then null else 'line height must be 0.8..3' end;
  end if;
  if leaf ~ '(^|_)(scale|zoom)$' then
    return case when num between 0.5 and 2 then null else 'scale must be 0.5..2' end;
  end if;
  if leaf ~ '(^|_)opacity$' then
    return case when num between 0 and 1 then null else 'opacity must be 0..1' end;
  end if;
  if leaf ~ '(^|_)(width|height)$' then
    return case when num between 0 and 4000 then null else 'value must be 0..4000' end;
  end if;
  if leaf ~ '(^|_)(font|font_family)$' then
    return case when s ~ '^[A-Za-z0-9 -]{1,60}$' then null else 'font family: letters, digits, spaces, dashes' end;
  end if;
  if leaf ~ '(^|_)font_weight$' then
    return case when num in (300, 400, 500, 600, 700, 800, 900) then null else 'font weight must be 300..900' end;
  end if;
  -- enums
  if leaf ~ '(^|_)mode$' then
    return case when s in ('light', 'dark', 'auto', 'system', 'on', 'off') then null else 'mode must be light|dark|auto|system|on|off' end;
  end if;
  if leaf ~ '(^|_)theme$' then
    return case when s in ('light', 'dark', 'auto', 'system', 'default', 'classic', 'modern', 'navy', 'gold') then null else 'invalid theme' end;
  end if;
  if leaf ~ '(^|_)layout$' then
    return case when s in ('default', 'compact', 'comfortable', 'wide', 'boxed', 'cards', 'list', 'grid', 'table', 'sidebar', 'topbar', 'one_page', 'paged') then null else 'invalid layout' end;
  end if;
  if leaf ~ '(^|_)density$' then
    return case when s in ('compact', 'normal', 'comfortable') then null else 'density must be compact|normal|comfortable' end;
  end if;
  if leaf ~ '(^|_)(align|alignment)$' then
    return case when s in ('start', 'center', 'end', 'left', 'right') then null else 'invalid alignment' end;
  end if;
  if leaf ~ '(^|_)position$' then
    return case when s in ('top', 'bottom', 'start', 'end', 'left', 'right', 'center') then null else 'invalid position' end;
  end if;
  if leaf ~ '(^|_)(lang|language|locale)$' then
    return case when s in ('ar', 'en') then null else 'language must be ar|en' end;
  end if;
  if leaf ~ '(^|_)(direction|dir)$' then
    return case when s in ('rtl', 'ltr', 'auto') then null else 'direction must be rtl|ltr|auto' end;
  end if;
  if leaf ~ '(^|_)(style|variant|shape|preset|format)$' then
    return case when s ~ '^[a-z][a-z0-9_-]{0,30}$' then null else 'lowercase slug expected' end;
  end if;
  -- contact
  if leaf ~ '(^|_)email$' then
    return case when s = '' or (length(s) <= 254 and s ~ re_email) then null else 'invalid email' end;
  end if;
  if leaf ~ '(^|_)(phone|whatsapp|mobile)$' then
    return case when s = '' or s ~ '^[0-9+() -]{5,25}$' then null else 'invalid phone' end;
  end if;
  -- dates
  if leaf ~ '(^|_)(at|date|from|until|until_at)$' then
    if s is null or length(s) > 40 then return 'ISO date string expected'; end if;
    if s = '' then return null; end if;
    begin perform s::timestamptz; exception when others then return 'invalid date'; end;
    return null;
  end if;
  -- numbers
  if leaf ~ '(^|_)(percent|pct)$' then
    return case when num between 0 and 100 then null else 'percent must be 0..100' end;
  end if;
  if leaf ~ '(^|_)(seconds|minutes|hours|days|count|max|min|limit|attempts|length|size|per_page|threshold|weeks|months)$' or leaf ~ '^(max|min)_' then
    return case when num between 0 and 1000000 and num = trunc(num) then null else 'integer 0..1000000 expected' end;
  end if;
  -- lists
  if leaf ~ '(^|_)(list|items|domains|origins|countries|tags|order)$' then
    if t <> 'array' or jsonb_array_length(v) > 200 then return 'array (<= 200 items) expected'; end if;
    for e in select x.value from jsonb_array_elements(v) x loop
      if jsonb_typeof(e.value) not in ('string', 'number', 'boolean')
         or length(e.value #>> '{}') > 200 or (e.value #>> '{}') ~ re_ctrl then return 'list items must be short scalars'; end if;
    end loop;
    return null;
  end if;
  -- bilingual / plain text
  if t = 'object' and (select bool_and(k in ('ar', 'en')) from jsonb_object_keys(v) k) then
    for e in select x.key, x.value from jsonb_each(v) x loop
      if jsonb_typeof(e.value) <> 'string' or length(e.value #>> '{}') > 2000 or (e.value #>> '{}') ~ re_ctrl
         or (e.value #>> '{}') ~* '(<\s*script|javascript:|vbscript:)' then return 'text {ar,en} must be strings <= 2000'; end if;
    end loop;
    return null;
  end if;
  if t = 'string' then
    return case when length(s) <= 2000 then null else 'text too long (<= 2000)' end;
  end if;
  if t = 'boolean' then return null; end if;
  if t = 'number' then
    return case when abs(num) <= 1000000000 then null else 'number out of range' end;
  end if;
  -- other objects / arrays: allowed under i18n.*, badges.*, exam_display.* only (structured config)
  if t in ('object', 'array') and p_key ~ '^(i18n|badges|exam_display)\.' then
    if v::text ~ re_ctrl or v::text ~* '(<\s*script|javascript:|vbscript:)' then return 'invalid characters'; end if;
    return null;
  end if;
  return 'unsupported value shape for this key';
end $$;
revoke execute on function public._setting_validate(text, jsonb) from public, anon, authenticated, service_role;

-- ============================================================ 2. tables
create table if not exists public.platform_settings (
  key text primary key check (length(key) between 3 and 120),
  value jsonb not null,
  scope text not null default 'public' check (scope in ('public', 'admin')),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint platform_settings_scope_rule check (scope = public._setting_scope(key))
);

create table if not exists public.platform_settings_history (
  id bigint generated always as identity primary key,
  key text not null,
  old_value jsonb,
  new_value jsonb,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  note text check (note is null or length(note) <= 500)
);
create index if not exists platform_settings_history_key_idx on public.platform_settings_history (key, changed_at desc);
create index if not exists platform_settings_history_at_idx on public.platform_settings_history (changed_at desc);

alter table public.platform_settings enable row level security;
alter table public.platform_settings_history enable row level security;
revoke all on public.platform_settings from public, anon, authenticated, service_role;
revoke all on public.platform_settings_history from public, anon, authenticated, service_role;
grant select on public.platform_settings to authenticated;
grant select on public.platform_settings_history to authenticated;
drop policy if exists platform_settings_admin_read on public.platform_settings;
create policy platform_settings_admin_read on public.platform_settings for select to authenticated using ((select public.is_admin()));
drop policy if exists platform_settings_history_admin_read on public.platform_settings_history;
create policy platform_settings_history_admin_read on public.platform_settings_history for select to authenticated using ((select public.is_admin()));

drop trigger if exists platform_settings_history_immutable_row on public.platform_settings_history;
create trigger platform_settings_history_immutable_row before update or delete on public.platform_settings_history
  for each row execute function public._audit_logs_immutable();
drop trigger if exists platform_settings_history_immutable_truncate on public.platform_settings_history;
create trigger platform_settings_history_immutable_truncate before truncate on public.platform_settings_history
  for each statement execute function public._audit_logs_immutable();

-- ============================================================ 3. public read
create or replace function public.public_platform_settings()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb)
    from public.platform_settings s
   where s.scope = 'public' and public._setting_scope(s.key) = 'public';
$$;
revoke execute on function public.public_platform_settings() from public, service_role;
grant execute on function public.public_platform_settings() to anon, authenticated;

-- ============================================================ 4. admin RPCs
create or replace function public.admin_get_settings()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(s.key, jsonb_build_object('value', s.value, 'scope', s.scope,
                           'updated_at', s.updated_at, 'updated_by', s.updated_by)) from public.platform_settings s), '{}'::jsonb),
    'updated_at', greatest((select max(updated_at) from public.platform_settings), (select max(changed_at) from public.platform_settings_history)));
end $$;
revoke execute on function public.admin_get_settings() from public, anon, service_role;
grant execute on function public.admin_get_settings() to authenticated;

-- p_changes: {"key": value, ...}; a JSON null value deletes the key (= back to the client default).
-- p_expected_updated_at: optional optimistic-concurrency token (the "updated_at" returned by
-- admin_get_settings / a previous save). If any of the changed keys was modified after it -> error 40001.
create or replace function public.admin_save_settings(p_changes jsonb, p_note text default null, p_expected_updated_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid(); c record; err text; cur jsonb; keys text[] := '{}';
  olds jsonb := '{}'::jsonb; news jsonb := '{}'::jsonb; n int := 0; v_note text := nullif(btrim(p_note), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then raise exception 'changes must be an object' using errcode = '22023'; end if;
  if (select count(*) from jsonb_object_keys(p_changes)) not between 1 and 200 then raise exception 'between 1 and 200 keys per save' using errcode = '22023'; end if;
  if v_note is not null and length(v_note) > 500 then raise exception 'note too long' using errcode = '22023'; end if;
  for c in select e.key, e.value from jsonb_each(p_changes) e loop
    if jsonb_typeof(c.value) = 'null' then
      -- delete: only the key has to be valid (key checks run before the null check)
      err := public._setting_validate(c.key, c.value);
      if err is distinct from 'null value (use reset)' then
        raise exception 'invalid setting %: %', c.key, coalesce(err, '?') using errcode = '22023';
      end if;
    else
      err := public._setting_validate(c.key, c.value);
      if err is not null then raise exception 'invalid setting %: %', c.key, err using errcode = '22023'; end if;
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtext('platform_settings'));
  if p_expected_updated_at is not null and exists (
      select 1 from public.platform_settings_history h
       where h.key in (select jsonb_object_keys(p_changes)) and h.changed_at > p_expected_updated_at) then
    raise exception 'conflict: settings changed by someone else, reload' using errcode = '40001';
  end if;

  for c in select e.key, e.value from jsonb_each(p_changes) e order by e.key loop
    select s.value into cur from public.platform_settings s where s.key = c.key;
    if jsonb_typeof(c.value) = 'null' then
      if cur is null then continue; end if;
      delete from public.platform_settings where key = c.key;
      insert into public.platform_settings_history (key, old_value, new_value, changed_by, note) values (c.key, cur, null, uid, v_note);
    else
      if cur is not distinct from c.value then continue; end if;
      insert into public.platform_settings (key, value, scope, updated_by, updated_at)
      values (c.key, c.value, public._setting_scope(c.key), uid, now())
      on conflict (key) do update set value = excluded.value, scope = excluded.scope, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
      insert into public.platform_settings_history (key, old_value, new_value, changed_by, note) values (c.key, cur, c.value, uid, v_note);
    end if;
    n := n + 1; keys := keys || c.key;
    olds := olds || jsonb_build_object(c.key, cur);
    news := news || jsonb_build_object(c.key, case when jsonb_typeof(c.value) = 'null' then null else c.value end);
    cur := null;
  end loop;

  if n > 0 then
    perform public._audit('settings_change', 'settings', 'settings', null, left(array_to_string(keys, ', '), 200),
      jsonb_build_object('keys', to_jsonb(keys), 'count', n, 'note', v_note), olds, news);
  end if;
  return jsonb_build_object('ok', true, 'changed', n, 'keys', to_jsonb(keys), 'updated_at', now());
end $$;
revoke execute on function public.admin_save_settings(jsonb, text, timestamptz) from public, anon, service_role;
grant execute on function public.admin_save_settings(jsonb, text, timestamptz) to authenticated;

-- Reset one group to client defaults (= delete its rows). p_prefix is a group name, e.g. 'theme.public' or 'brand'.
create or replace function public.admin_reset_settings(p_prefix text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); r record; n int := 0; olds jsonb := '{}'::jsonb; v_note text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_prefix is null or p_prefix not in ('brand', 'theme', 'theme.public', 'theme.instructor', 'theme.student', 'badges', 'exam_display',
                                          'i18n', 'general', 'registration', 'notifications', 'security', 'privacy', 'maintenance') then
    raise exception 'invalid group' using errcode = '22023';
  end if;
  v_note := left(coalesce(nullif(btrim(p_note), ''), 'reset ' || p_prefix), 500);
  perform pg_advisory_xact_lock(hashtext('platform_settings'));
  for r in delete from public.platform_settings where key like replace(p_prefix, '_', '\_') || '.%' returning key, value loop
    insert into public.platform_settings_history (key, old_value, new_value, changed_by, note) values (r.key, r.value, null, uid, v_note);
    olds := olds || jsonb_build_object(r.key, r.value); n := n + 1;
  end loop;
  if n > 0 then
    perform public._audit('settings_reset', 'settings', 'settings', p_prefix, p_prefix,
      jsonb_build_object('group', p_prefix, 'count', n, 'note', v_note), olds, null);
  end if;
  return jsonb_build_object('ok', true, 'deleted', n);
end $$;
revoke execute on function public.admin_reset_settings(text, text) from public, anon, service_role;
grant execute on function public.admin_reset_settings(text, text) to authenticated;

-- p_key: exact key, or a group prefix ending with '.' (e.g. 'theme.public.'), or NULL for everything.
create or replace function public.admin_settings_history(p_key text default null, p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', h.id, 'key', h.key, 'old_value', h.old_value, 'new_value', h.new_value,
             'changed_by', h.changed_by, 'changed_by_name', p.full_name, 'changed_by_email', p.email,
             'changed_at', h.changed_at, 'note', h.note) order by h.id desc)
      from (select * from public.platform_settings_history h0
             where p_key is null
                or (right(p_key, 1) = '.' and h0.key like replace(p_key, '_', '\_') || '%')
                or h0.key = p_key
             order by h0.id desc limit least(greatest(coalesce(p_limit, 50), 1), 500)) h
      left join public.profiles p on p.id = h.changed_by), '[]'::jsonb);
end $$;
revoke execute on function public.admin_settings_history(text, int) from public, anon, service_role;
grant execute on function public.admin_settings_history(text, int) to authenticated;

-- ======================================================================
-- source: migrations/20261202120200_integrations.sql
-- ======================================================================
-- System Administration, phase 1 (database): integrations registry, health probes, stats.
--
-- integrations         one row per integration (supabase, brevo, mypay, ga, turnstile, recaptcha, whatsapp, sms,
--                      ai, webhook). config holds NON-secret settings only (validated per integration against an
--                      allow-list; any secret-looking key or value is refused). Secrets live in Supabase Vault as
--                      `integration:<key>:<name>` and are written only by the `integration-secrets` Edge Function
--                      (service role). This table only records secret_set / secret_hint (last 4 chars, and only
--                      for secrets >= 12 chars) and a per-name metadata map `secrets`.
-- integration_events   test / error / enable / disable / config / secret_set / secret_clear / health ... rows.
-- RLS: admin read only; no direct writes for anyone. Writes go through:
--   admin_list_integrations(), admin_save_integration_config()                  admin (authenticated + is_admin)
--   _integration_record_event(), _integration_set_secret_state(),
--   _integration_secret_put(), _integration_secret_clear(), _integration_secret_get(),
--   _health_db_probe()                                                           service_role only (Edge Functions)
--   admin_health_stats()                                                         admin
--
-- send-email still reads BREVO_API_KEY from the Edge Function env (unchanged in this phase). A later phase can make it
-- call rpc('_integration_secret_get', {p_key:'brevo', p_name:'api_key'}) with its service-role client and fall back to
-- the env value when it returns null (platform-health already does exactly that).
--
-- Rollback:
--   drop function if exists public.admin_health_stats();
--   drop function if exists public._health_db_probe();
--   drop function if exists public._integration_secret_get(text, text);
--   drop function if exists public._integration_secret_clear(text, text, uuid, text, text);
--   drop function if exists public._integration_secret_put(text, text, text, uuid, text, text);
--   drop function if exists public._integration_set_secret_state(text, text, text, boolean, uuid, text, text);
--   drop function if exists public._integration_record_event(text, text, boolean, int, text, text, text, jsonb);
--   drop function if exists public.admin_save_integration_config(text, jsonb, boolean);
--   drop function if exists public.admin_list_integrations();
--   drop function if exists public._integration_validate_config(text, jsonb);
--   drop function if exists public._integration_secret_names(text);
--   delete from vault.secrets where name like 'integration:%';   -- only if you also want the stored secrets gone
--   drop table if exists public.integration_events; drop table if exists public.integrations;

-- ============================================================ 1. tables
create table if not exists public.integrations (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null check (length(name) between 1 and 80),
  category text not null check (category in ('platform', 'email', 'payments', 'analytics', 'security', 'messaging', 'ai', 'webhooks')),
  enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object' and length(config::text) <= 8000),
  secret_set boolean not null default false,
  secret_hint text check (secret_hint is null or length(secret_hint) <= 8),
  secrets jsonb not null default '{}'::jsonb check (jsonb_typeof(secrets) = 'object'),
  last_check_at timestamptz,
  last_ok_at timestamptz,
  last_status text check (last_status is null or last_status in ('healthy', 'warning', 'critical', 'unconfigured', 'disabled', 'unknown')),
  last_error text check (last_error is null or length(last_error) <= 1000),
  last_details jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table if not exists public.integration_events (
  id bigint generated always as identity primary key,
  integration_key text not null references public.integrations (key) on update cascade on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('test', 'health', 'error', 'enable', 'disable', 'config', 'secret_set', 'secret_clear', 'payment_error', 'send_test')),
  ok boolean,
  latency_ms int check (latency_ms is null or latency_ms between 0 and 600000),
  message text check (message is null or length(message) <= 1000),
  details jsonb,
  actor_id uuid
);
create index if not exists integration_events_key_idx on public.integration_events (integration_key, at desc);

alter table public.integrations enable row level security;
alter table public.integration_events enable row level security;
revoke all on public.integrations from public, anon, authenticated, service_role;
revoke all on public.integration_events from public, anon, authenticated, service_role;
grant select on public.integrations to authenticated;
grant select on public.integration_events to authenticated;
drop policy if exists integrations_admin_read on public.integrations;
create policy integrations_admin_read on public.integrations for select to authenticated using ((select public.is_admin()));
drop policy if exists integration_events_admin_read on public.integration_events;
create policy integration_events_admin_read on public.integration_events for select to authenticated using ((select public.is_admin()));

-- ============================================================ 2. seed (no secrets, nothing that changes behaviour)
insert into public.integrations (key, name, category, enabled, config, last_status) values
  ('supabase',  'Supabase',                 'platform',  true,  '{"project_ref": "nniixkrejckzifrxyupm"}', null),
  ('brevo',     'Brevo (transactional email)', 'email',  true,  '{"sender_email": "no-reply@ahmedaldeib.ly", "sender_name": "Ahmed Aldeib", "notes": "API key currently read from the BREVO_API_KEY Edge Function secret by send-email; sender values seeded from project notes, confirm with the platform-health email check"}', null),
  ('mypay',     'MyPay (payments)',         'payments',  false, '{}', 'unconfigured'),
  ('ga',        'Google Analytics',         'analytics', false, '{}', 'unconfigured'),
  ('turnstile', 'Cloudflare Turnstile',     'security',  false, '{"notes": "Auth CAPTCHA secret is configured in Supabase Auth settings, not here"}', 'unconfigured'),
  ('recaptcha', 'Google reCAPTCHA',         'security',  false, '{}', 'unconfigured'),
  ('whatsapp',  'WhatsApp Business',        'messaging', false, '{}', 'unconfigured'),
  ('sms',       'SMS gateway',              'messaging', false, '{}', 'unconfigured'),
  ('ai',        'AI provider',              'ai',        false, '{}', 'unconfigured'),
  ('webhook',   'Outgoing webhooks',        'webhooks',  false, '{}', 'unconfigured')
on conflict (key) do nothing;

-- ============================================================ 3. validation helpers
create or replace function public._integration_secret_names(p_key text)
returns text[] language sql immutable set search_path = public, pg_temp as $$
  select case p_key
    when 'brevo'     then array['api_key']
    when 'mypay'     then array['api_key', 'secret_key', 'webhook_secret']
    when 'ga'        then array['api_secret']
    when 'turnstile' then array['secret_key']
    when 'recaptcha' then array['secret_key']
    when 'whatsapp'  then array['access_token', 'app_secret']
    when 'sms'       then array['api_key', 'api_secret']
    when 'ai'        then array['api_key']
    when 'webhook'   then array['signing_secret']
    else array[]::text[] end;
$$;
revoke execute on function public._integration_secret_names(text) from public, anon, authenticated, service_role;

-- NULL when OK, else an error message. Only keys present in p_config are checked (null value = remove key).
create or replace function public._integration_validate_config(p_key text, p_config jsonb)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare
  rules constant jsonb := '{
    "supabase":  {"notes":"text500","project_ref":"re:^[a-z0-9]{20}$","region":"re:^[a-z0-9-]{2,30}$"},
    "brevo":     {"notes":"text500","sender_email":"email","sender_name":"text80","reply_to_email":"email","daily_limit":"int:0:100000"},
    "mypay":     {"notes":"text500","merchant_id":"re:^[A-Za-z0-9_-]{1,64}$","terminal_id":"re:^[A-Za-z0-9_-]{1,64}$","mode":"enum:sandbox|live","currency":"enum:LYD|USD|EUR","callback_url":"https","return_url":"https","cancel_url":"https"},
    "ga":        {"notes":"text500","measurement_id":"re:^G-[A-Z0-9]{4,20}$","anonymize_ip":"bool"},
    "turnstile": {"notes":"text500","site_key":"re:^[0-9A-Za-z_-]{10,100}$","widget_mode":"enum:managed|non-interactive|invisible"},
    "recaptcha": {"notes":"text500","site_key":"re:^[0-9A-Za-z_-]{20,100}$","version":"enum:v2|v3","min_score":"num:0:1"},
    "whatsapp":  {"notes":"text500","phone_number":"phone","phone_number_id":"re:^[0-9]{5,30}$","business_account_id":"re:^[0-9]{5,30}$","mode":"enum:sandbox|live"},
    "sms":       {"notes":"text500","provider":"enum:twilio|vonage|infobip|local|other","sender_id":"re:^[A-Za-z0-9 ]{1,11}$","mode":"enum:sandbox|live"},
    "ai":        {"notes":"text500","provider":"enum:anthropic|openai|google|azure|other","model":"re:^[A-Za-z0-9._:-]{1,80}$","endpoint_url":"https","max_tokens":"int:1:200000"},
    "webhook":   {"notes":"text500","url":"https","events":"events","mode":"enum:sandbox|live"}
  }'::jsonb;
  c record; rule text; s text; t text; num numeric; parts text[];
begin
  if p_config is null or jsonb_typeof(p_config) <> 'object' then return 'config must be an object'; end if;
  if not rules ? p_key then return 'unknown integration'; end if;
  for c in select e.key, e.value from jsonb_each(p_config) e loop
    if c.key ~* '(secret|token|password|passwd|api_?key|private|credential|signing|bearer|auth)' then
      return 'secret-like key "' || left(c.key, 40) || '" refused: store secrets with the integration-secrets function';
    end if;
    rule := rules -> p_key ->> c.key;
    if rule is null then return 'key "' || left(c.key, 40) || '" is not allowed for ' || p_key; end if;
    t := jsonb_typeof(c.value);
    if t = 'null' then continue; end if;
    s := case when t = 'string' then c.value #>> '{}' end;
    if s is not null and (s ~ '[\x01-\x1f\x7f]' or s ~* '(<\s*script|javascript:)') then return c.key || ': invalid characters'; end if;
    if s is not null and s ~ '^(xkeysib-|xsmtpsib-|sk-|sk_live_|sk_test_|rk_live_|ghp_|AKIA|eyJ[A-Za-z0-9_-]{10,}\.)' then
      return c.key || ': value looks like a secret; refused';
    end if;
    if t = 'number' then num := (c.value #>> '{}')::numeric; else num := null; end if;
    parts := string_to_array(rule, ':');
    if rule = 'text500' then
      if s is null or length(s) > 500 then return c.key || ': text <= 500 expected'; end if;
    elsif rule = 'text80' then
      if s is null or length(s) > 80 then return c.key || ': text <= 80 expected'; end if;
    elsif rule = 'email' then
      if s is null or length(s) > 254 or s !~ '^[^\s@<>()"'',;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,}$' then return c.key || ': invalid email'; end if;
    elsif rule = 'phone' then
      if s is null or s !~ '^[0-9+() -]{5,25}$' then return c.key || ': invalid phone'; end if;
    elsif rule = 'https' then
      if s is null or length(s) > 500 or s !~ '^https://[A-Za-z0-9.-]+(:[0-9]{2,5})?(/[^\s"''<>\\`]*)?$' then return c.key || ': https URL expected'; end if;
    elsif rule = 'bool' then
      if t <> 'boolean' then return c.key || ': boolean expected'; end if;
    elsif parts[1] = 'enum' then
      if s is null or not (s = any (string_to_array(substr(rule, 6), '|'))) then return c.key || ': must be one of ' || substr(rule, 6); end if;
    elsif parts[1] = 're' then
      if s is null or s !~ substr(rule, 4) then return c.key || ': invalid format'; end if;
    elsif parts[1] = 'int' then
      if num is null or num <> trunc(num) or num < parts[2]::numeric or num > parts[3]::numeric then return c.key || ': integer ' || parts[2] || '..' || parts[3] || ' expected'; end if;
    elsif parts[1] = 'num' then
      if num is null or num < parts[2]::numeric or num > parts[3]::numeric then return c.key || ': number ' || parts[2] || '..' || parts[3] || ' expected'; end if;
    elsif rule = 'events' then
      if t <> 'array' or jsonb_array_length(c.value) > 30
         or exists (select 1 from jsonb_array_elements(c.value) x where jsonb_typeof(x.value) <> 'string' or (x.value #>> '{}') !~ '^[a-z][a-z0-9_.]{0,39}$') then
        return c.key || ': array of event names expected';
      end if;
    else
      return c.key || ': no rule';
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public._integration_validate_config(text, jsonb) from public, anon, authenticated, service_role;

-- ============================================================ 4. admin RPCs
create or replace function public.admin_list_integrations()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(i) || jsonb_build_object(
             'secret_names', to_jsonb(public._integration_secret_names(i.key)),
             'recent_events', coalesce((select jsonb_agg(to_jsonb(e) - 'integration_key' order by e.at desc)
                                          from (select * from public.integration_events e0 where e0.integration_key = i.key
                                                 order by e0.at desc limit 10) e), '[]'::jsonb))
           order by case i.category when 'platform' then 0 when 'email' then 1 when 'payments' then 2 else 3 end, i.key)
      from public.integrations i), '[]'::jsonb);
end $$;
revoke execute on function public.admin_list_integrations() from public, anon, service_role;
grant execute on function public.admin_list_integrations() to authenticated;

-- p_config is MERGED into the stored config; a key with JSON null is removed. p_enabled null = unchanged.
create or replace function public.admin_save_integration_config(p_key text, p_config jsonb default null, p_enabled boolean default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); i public.integrations; err text; newcfg jsonb; v_action text; v_status text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into i from public.integrations where key = p_key for update;
  if i.key is null then raise exception 'unknown integration' using errcode = '22023'; end if;
  if p_config is not null then
    err := public._integration_validate_config(p_key, p_config);
    if err is not null then raise exception 'invalid config: %', err using errcode = '22023'; end if;
    newcfg := jsonb_strip_nulls(i.config || p_config);
  else
    newcfg := i.config;
  end if;
  if newcfg is not distinct from i.config and (p_enabled is null or p_enabled = i.enabled) then
    return to_jsonb(i);
  end if;
  v_status := case when p_enabled is false then 'disabled'
                   when p_enabled is true and i.last_status = 'disabled' then null
                   else i.last_status end;
  update public.integrations
     set config = newcfg, enabled = coalesce(p_enabled, enabled), last_status = v_status, updated_by = uid, updated_at = now()
   where key = p_key;
  if newcfg is distinct from i.config then
    insert into public.integration_events (integration_key, kind, ok, message, actor_id) values (p_key, 'config', true, 'configuration updated', uid);
  end if;
  if p_enabled is not null and p_enabled <> i.enabled then
    insert into public.integration_events (integration_key, kind, ok, message, actor_id)
    values (p_key, case when p_enabled then 'enable' else 'disable' end, true, case when p_enabled then 'enabled' else 'disabled' end, uid);
  end if;
  v_action := case when p_enabled is not null and p_enabled <> i.enabled then case when p_enabled then 'integration_enable' else 'integration_disable' end
                   else 'integration_config' end;
  perform public._audit(v_action, 'integrations', 'integration', p_key, i.name,
    jsonb_build_object('config_changed', newcfg is distinct from i.config, 'enabled', coalesce(p_enabled, i.enabled)),
    jsonb_build_object('enabled', i.enabled, 'config', i.config),
    jsonb_build_object('enabled', coalesce(p_enabled, i.enabled), 'config', newcfg));
  return (select to_jsonb(x) from public.integrations x where x.key = p_key);
end $$;
revoke execute on function public.admin_save_integration_config(text, jsonb, boolean) from public, anon, service_role;
grant execute on function public.admin_save_integration_config(text, jsonb, boolean) to authenticated;

-- ============================================================ 5. service-role RPCs (Edge Functions)
create or replace function public._integration_record_event(p_key text, p_kind text, p_ok boolean, p_latency_ms int default null,
  p_message text default null, p_status text default null, p_error text default null, p_details jsonb default null)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id bigint; d jsonb;
begin
  if not exists (select 1 from public.integrations where key = p_key) then raise exception 'unknown integration' using errcode = '22023'; end if;
  if p_details is not null and jsonb_typeof(p_details) = 'object' then
    select jsonb_object_agg(e.key, e.value) into d from jsonb_each(p_details) e where e.key !~* '(secret|token|password|api_?key|authorization)';
    d := public._audit_trim(d);
  end if;
  insert into public.integration_events (integration_key, kind, ok, latency_ms, message, details)
  values (p_key, p_kind, p_ok, case when p_latency_ms between 0 and 600000 then p_latency_ms end, left(p_message, 1000), d)
  returning id into v_id;
  if p_status is not null then
    update public.integrations
       set last_check_at = now(),
           last_ok_at = case when p_ok then now() else last_ok_at end,
           last_status = p_status,
           last_error = case when p_ok then null else left(p_error, 1000) end,
           last_details = coalesce(d, last_details)
     where key = p_key;
  end if;
  return v_id;
end $$;
revoke execute on function public._integration_record_event(text, text, boolean, int, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public._integration_record_event(text, text, boolean, int, text, text, text, jsonb) to service_role;

-- Records that a secret was set/cleared (never the value). p_actor must be an admin (checked again here).
create or replace function public._integration_set_secret_state(p_key text, p_name text, p_hint text, p_set boolean,
  p_actor uuid, p_ip text default null, p_ua text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare i public.integrations; newsec jsonb;
begin
  if p_actor is null or not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'actor is not an admin' using errcode = '42501';
  end if;
  select * into i from public.integrations where key = p_key for update;
  if i.key is null or not (p_name = any (public._integration_secret_names(p_key))) then
    raise exception 'secret name not allowed' using errcode = '22023';
  end if;
  if p_hint is not null and p_hint !~ '^…?[\x21-\x7e]{1,4}$' then p_hint := null; end if;
  if p_set then
    newsec := i.secrets || jsonb_build_object(p_name, jsonb_build_object('set', true, 'hint', p_hint, 'updated_at', now(), 'updated_by', p_actor));
  else
    newsec := i.secrets - p_name;
  end if;
  update public.integrations
     set secrets = newsec,
         secret_set = exists (select 1 from jsonb_each(newsec)),
         secret_hint = case when p_set then p_hint
                            else (select x.value ->> 'hint' from jsonb_each(newsec) x order by x.value ->> 'updated_at' desc limit 1) end,
         last_status = case when not p_set and last_status in ('healthy', 'warning') then null else last_status end,
         updated_by = p_actor, updated_at = now()
   where key = p_key;
  insert into public.integration_events (integration_key, kind, ok, message, actor_id)
  values (p_key, case when p_set then 'secret_set' else 'secret_clear' end, true, p_name || case when p_set then ' set' else ' cleared' end, p_actor);
  perform public._audit(case when p_set then 'integration_secret_set' else 'integration_secret_clear' end,
    'integrations', 'integration', p_key, i.name, jsonb_build_object('name', p_name, 'hint', p_hint),
    null, null, p_actor, p_ip, p_ua);
end $$;
revoke execute on function public._integration_set_secret_state(text, text, text, boolean, uuid, text, text) from public, anon, authenticated;
grant execute on function public._integration_set_secret_state(text, text, text, boolean, uuid, text, text) to service_role;

-- Upsert the secret in Vault as `integration:<key>:<name>`, then record state + audit (no value anywhere else).
create or replace function public._integration_secret_put(p_key text, p_name text, p_value text,
  p_actor uuid, p_ip text default null, p_ua text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_name text := 'integration:' || p_key || ':' || p_name; sid uuid; v_hint text;
begin
  if not (p_name = any (public._integration_secret_names(p_key))) then raise exception 'secret name not allowed' using errcode = '22023'; end if;
  if p_value is null or length(p_value) < 8 or length(p_value) > 4096 or p_value ~ '[\x01-\x20\x7f]' then
    raise exception 'secret must be 8..4096 printable characters without spaces' using errcode = '22023';
  end if;
  if p_actor is null or not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'actor is not an admin' using errcode = '42501';
  end if;
  select s.id into sid from vault.secrets s where s.name = v_name;
  if sid is null then
    perform vault.create_secret(p_value, v_name, 'LMS integration secret ' || p_key || '/' || p_name);
  else
    perform vault.update_secret(sid, p_value);
  end if;
  v_hint := case when length(p_value) >= 12 then '…' || right(p_value, 4) end;
  perform public._integration_set_secret_state(p_key, p_name, v_hint, true, p_actor, p_ip, p_ua);
  return jsonb_build_object('ok', true, 'key', p_key, 'name', p_name, 'secret_set', true, 'hint', v_hint);
end $$;
revoke execute on function public._integration_secret_put(text, text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public._integration_secret_put(text, text, text, uuid, text, text) to service_role;

create or replace function public._integration_secret_clear(p_key text, p_name text, p_actor uuid, p_ip text default null, p_ua text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not (p_name = any (public._integration_secret_names(p_key))) then raise exception 'secret name not allowed' using errcode = '22023'; end if;
  if p_actor is null or not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'actor is not an admin' using errcode = '42501';
  end if;
  delete from vault.secrets where name = 'integration:' || p_key || ':' || p_name;
  get diagnostics n = row_count;
  perform public._integration_set_secret_state(p_key, p_name, null, false, p_actor, p_ip, p_ua);
  return jsonb_build_object('ok', true, 'key', p_key, 'name', p_name, 'secret_set', false, 'deleted', n);
end $$;
revoke execute on function public._integration_secret_clear(text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public._integration_secret_clear(text, text, uuid, text, text) to service_role;

-- Read a stored secret (service role only). For Edge Functions (platform-health; later send-email).
create or replace function public._integration_secret_get(p_key text, p_name text)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select d.decrypted_secret from vault.decrypted_secrets d
   where d.name = 'integration:' || p_key || ':' || p_name and p_name = any (public._integration_secret_names(p_key))
   limit 1;
$$;
revoke execute on function public._integration_secret_get(text, text) from public, anon, authenticated;
grant execute on function public._integration_secret_get(text, text) to service_role;

-- Database probe for platform-health (service_role has no table grants).
create or replace function public._health_db_probe()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t0 timestamptz := clock_timestamp(); found_row boolean; ms numeric;
begin
  select exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-000000000000'::uuid) into found_row;  -- PK index read
  ms := extract(epoch from clock_timestamp() - t0) * 1000;
  return jsonb_build_object('ok', true, 'probe_ms', round(ms, 2), 'server_time', now(),
    'db_size_bytes', pg_database_size(current_database()), 'server_version', current_setting('server_version'),
    'connections', (select count(*) from pg_stat_activity), 'max_connections', current_setting('max_connections')::int);
end $$;
revoke execute on function public._health_db_probe() from public, anon, authenticated;
grant execute on function public._health_db_probe() to service_role;

-- ============================================================ 6. admin stats
create or replace function public.admin_health_stats()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'at', now(),
    'db_size_bytes', pg_database_size(current_database()),
    'rows', jsonb_build_object(
      'learners', (select count(*) from public.profiles where role = 'learner'),
      'admins', (select count(*) from public.profiles where role = 'admin'),
      'suspended', (select count(*) from public.profiles where status = 'suspended'),
      'courses', (select count(*) from public.courses),
      'units', (select count(*) from public.course_units),
      'lessons', (select count(*) from public.lesson_content),
      'lesson_files', (select count(*) from public.lesson_files),
      'questions', (select count(*) from public.qb_questions),
      'exams', (select count(*) from public.exams),
      'exam_attempts', (select count(*) from public.exam_attempts),
      'certificates_valid', (select count(*) from public.certificates where status = 'valid'),
      'subscriptions_active', (select count(*) from public.subscriptions where status = 'active' and (expires_at is null or expires_at > now())),
      'audit_logs', (select count(*) from public.audit_logs)),
    'audit_24h', (select count(*) from public.audit_logs where created_at > now() - interval '24 hours'),
    'logins_24h', (select count(*) from public.audit_logs where section = 'auth' and action = 'login' and created_at > now() - interval '24 hours'),
    'failed_logins_24h', null,
    'failed_logins_note', 'not available: Supabase Auth does not store failed sign-ins in the database (Dashboard > Logs > Auth)',
    'sessions_live', (select count(*) from auth.sessions),
    'email', jsonb_build_object(
      'queued', (select count(*) from public.email_log where status = 'queued'),
      'sending', (select count(*) from public.email_log where status = 'sending'),
      'failed', (select count(*) from public.email_log where status = 'failed'),
      'failed_24h', (select count(*) from public.email_log where status = 'failed' and updated_at > now() - interval '24 hours'),
      'sent_24h', (select count(*) from public.email_log where status = 'sent' and sent_at > now() - interval '24 hours'),
      'oldest_queued_at', (select min(created_at) from public.email_log where status = 'queued')),
    'lesson_files_orphans', (select count(*) from public.lesson_files_orphans),
    'integrations', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'enabled', enabled, 'last_status', last_status,
                                                                  'last_check_at', last_check_at) order by key) from public.integrations), '[]'::jsonb));
end $$;
revoke execute on function public.admin_health_stats() from public, anon, service_role;
grant execute on function public.admin_health_stats() to authenticated;

-- ======================================================================
-- source: migrations/20261202120300_dev_reports.sql
-- ======================================================================
-- System Administration, phase 1 (database): development reports (devlog in the database).
--
-- dev_versions  one row per release (version, released_on, status current|released|planned; at most one 'current').
-- dev_reports   feature / improvement / bugfix / security / pending entries, optionally linked to a version.
--               details shape by kind: bugfix {problem, affected_area, cause, fix, fixed_on}
--                                      pending {priority, status, added_on}
--                                      others  {impact, area, notes, ref}
--               source = 'manual' | 'imported' so the later import of js/devlog.js stays clearly labelled.
-- Both tables are EMPTY (nothing fabricated). RLS: admin read only; writes only through the admin_dev_* RPCs,
-- each audit-logged (section 'system').
--
-- Rollback:
--   drop function if exists public.admin_dev_list(text, text, text);
--   drop function if exists public.admin_dev_save_version(jsonb);
--   drop function if exists public.admin_dev_delete_version(text);
--   drop function if exists public.admin_dev_save_report(jsonb);
--   drop function if exists public.admin_dev_delete_report(uuid);
--   drop table if exists public.dev_reports; drop table if exists public.dev_versions;

create table if not exists public.dev_versions (
  version text primary key check (version ~ '^[0-9A-Za-z][0-9A-Za-z._-]{0,39}$'),
  released_on date,
  title text check (title is null or length(title) <= 200),
  title_en text check (title_en is null or length(title_en) <= 200),
  summary text check (summary is null or length(summary) <= 4000),
  summary_en text check (summary_en is null or length(summary_en) <= 4000),
  status text not null default 'planned' check (status in ('current', 'released', 'planned')),
  notes text check (notes is null or length(notes) <= 8000),
  source text not null default 'manual' check (source in ('manual', 'imported')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists dev_versions_one_current on public.dev_versions ((true)) where status = 'current';

create table if not exists public.dev_reports (
  id uuid primary key default gen_random_uuid(),
  version text references public.dev_versions (version) on update cascade on delete restrict,
  title text not null check (length(btrim(title)) between 1 and 300),
  title_en text check (title_en is null or length(title_en) <= 300),
  kind text not null check (kind in ('feature', 'improvement', 'bugfix', 'security', 'pending')),
  section text check (section is null or section ~ '^[a-z][a-z0-9_-]{0,39}$'),
  body text check (body is null or length(body) <= 20000),
  body_en text check (body_en is null or length(body_en) <= 20000),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and length(details::text) <= 16000),
  release_date date,
  status text not null default 'draft' check (status in ('draft', 'published')),
  is_public boolean not null default false,
  sort integer not null default 0,
  source text not null default 'manual' check (source in ('manual', 'imported')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dev_reports_version_idx on public.dev_reports (version, sort);
create index if not exists dev_reports_kind_idx on public.dev_reports (kind, release_date desc);

alter table public.dev_versions enable row level security;
alter table public.dev_reports enable row level security;
revoke all on public.dev_versions from public, anon, authenticated, service_role;
revoke all on public.dev_reports from public, anon, authenticated, service_role;
grant select on public.dev_versions to authenticated;
grant select on public.dev_reports to authenticated;
drop policy if exists dev_versions_admin_read on public.dev_versions;
create policy dev_versions_admin_read on public.dev_versions for select to authenticated using ((select public.is_admin()));
drop policy if exists dev_reports_admin_read on public.dev_reports;
create policy dev_reports_admin_read on public.dev_reports for select to authenticated using ((select public.is_admin()));

create or replace function public.admin_dev_list(p_kind text default null, p_version text default null, p_status text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'versions', coalesce((select jsonb_agg(to_jsonb(v) order by v.released_on desc nulls first, v.version desc) from public.dev_versions v), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(to_jsonb(r) order by r.release_date desc nulls first, r.sort, r.created_at desc)
                           from public.dev_reports r
                          where (p_kind is null or r.kind = p_kind) and (p_version is null or r.version = p_version)
                            and (p_status is null or r.status = p_status)), '[]'::jsonb));
end $$;
revoke execute on function public.admin_dev_list(text, text, text) from public, anon, service_role;
grant execute on function public.admin_dev_list(text, text, text) to authenticated;

-- p: {version (required), released_on, title, title_en, summary, summary_en, status, notes, source}
create or replace function public.admin_dev_save_version(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); v text; old public.dev_versions; res public.dev_versions;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid payload' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_object_keys(p) k where k not in ('version', 'released_on', 'title', 'title_en', 'summary', 'summary_en', 'status', 'notes', 'source')) then
    raise exception 'unknown field' using errcode = '22023';
  end if;
  v := btrim(p ->> 'version');
  if v is null or v = '' then raise exception 'version required' using errcode = '22023'; end if;
  select * into old from public.dev_versions where version = v for update;
  if coalesce(p ->> 'status', old.status) = 'current' then
    update public.dev_versions set status = 'released', updated_at = now() where status = 'current' and version <> v;
  end if;
  insert into public.dev_versions as d (version, released_on, title, title_en, summary, summary_en, status, notes, source, created_by)
  values (v, nullif(p ->> 'released_on', '')::date, p ->> 'title', p ->> 'title_en', p ->> 'summary', p ->> 'summary_en',
          coalesce(p ->> 'status', 'planned'), p ->> 'notes', coalesce(p ->> 'source', 'manual'), uid)
  on conflict (version) do update set
    released_on = case when p ? 'released_on' then excluded.released_on else d.released_on end,
    title = case when p ? 'title' then excluded.title else d.title end,
    title_en = case when p ? 'title_en' then excluded.title_en else d.title_en end,
    summary = case when p ? 'summary' then excluded.summary else d.summary end,
    summary_en = case when p ? 'summary_en' then excluded.summary_en else d.summary_en end,
    status = case when p ? 'status' then excluded.status else d.status end,
    notes = case when p ? 'notes' then excluded.notes else d.notes end,
    source = case when p ? 'source' then excluded.source else d.source end,
    updated_at = now()
  returning * into res;
  perform public._audit(case when old.version is null then 'create' else 'update' end, 'system', 'dev_version', v, res.title,
    jsonb_build_object('table', 'dev_versions'), case when old.version is null then null else to_jsonb(old) end, to_jsonb(res));
  return to_jsonb(res);
end $$;
revoke execute on function public.admin_dev_save_version(jsonb) from public, anon, service_role;
grant execute on function public.admin_dev_save_version(jsonb) to authenticated;

create or replace function public.admin_dev_delete_version(p_version text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare old public.dev_versions;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.dev_reports where version = p_version) then
    raise exception 'version has reports; move or delete them first' using errcode = '23503';
  end if;
  delete from public.dev_versions where version = p_version returning * into old;
  if old.version is null then return false; end if;
  perform public._audit('delete', 'system', 'dev_version', p_version, old.title, jsonb_build_object('table', 'dev_versions'), to_jsonb(old), null);
  return true;
end $$;
revoke execute on function public.admin_dev_delete_version(text) from public, anon, service_role;
grant execute on function public.admin_dev_delete_version(text) to authenticated;

-- p: {id? (update when present), version, title, title_en, kind, section, body, body_en, details, release_date,
--     status, is_public, sort, source}
create or replace function public.admin_dev_save_report(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid(); rid uuid; old public.dev_reports; res public.dev_reports; k text; d jsonb; allowed text[]; kd text; e record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid payload' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('id', 'version', 'title', 'title_en', 'kind', 'section', 'body', 'body_en', 'details', 'release_date', 'status', 'is_public', 'sort', 'source') then
      raise exception 'unknown field %', k using errcode = '22023';
    end if;
  end loop;
  rid := nullif(p ->> 'id', '')::uuid;
  if rid is not null then
    select * into old from public.dev_reports where id = rid for update;
    if old.id is null then raise exception 'report not found' using errcode = '22023'; end if;
  end if;
  kd := coalesce(p ->> 'kind', old.kind);
  d := coalesce(p -> 'details', old.details, '{}'::jsonb);
  if jsonb_typeof(d) <> 'object' then raise exception 'details must be an object' using errcode = '22023'; end if;
  allowed := case kd when 'bugfix' then array['problem', 'affected_area', 'cause', 'fix', 'fixed_on']
                     when 'pending' then array['priority', 'status', 'added_on']
                     else array['impact', 'area', 'notes', 'ref'] end;
  for e in select x.key, x.value from jsonb_each(d) x loop
    if not (e.key = any (allowed)) then raise exception 'details key % not allowed for kind %', e.key, kd using errcode = '22023'; end if;
    if jsonb_typeof(e.value) not in ('string', 'null') or length(e.value #>> '{}') > 4000 then
      raise exception 'details.% must be text <= 4000', e.key using errcode = '22023';
    end if;
  end loop;
  if d ? 'fixed_on' and nullif(d ->> 'fixed_on', '') is not null then perform (d ->> 'fixed_on')::date; end if;
  if d ? 'added_on' and nullif(d ->> 'added_on', '') is not null then perform (d ->> 'added_on')::date; end if;
  if d ? 'priority' and d ->> 'priority' not in ('low', 'medium', 'high', 'critical') then raise exception 'invalid priority' using errcode = '22023'; end if;
  if d ? 'status' and d ->> 'status' not in ('open', 'in_progress', 'blocked', 'done') then raise exception 'invalid pending status' using errcode = '22023'; end if;

  if rid is null then
    insert into public.dev_reports (version, title, title_en, kind, section, body, body_en, details, release_date, status, is_public, sort, source, created_by)
    values (nullif(p ->> 'version', ''), btrim(p ->> 'title'), p ->> 'title_en', kd, nullif(p ->> 'section', ''), p ->> 'body', p ->> 'body_en', d,
            nullif(p ->> 'release_date', '')::date, coalesce(p ->> 'status', 'draft'), coalesce((p ->> 'is_public')::boolean, false),
            coalesce((p ->> 'sort')::int, 0), coalesce(p ->> 'source', 'manual'), uid)
    returning * into res;
  else
    update public.dev_reports set
      version = case when p ? 'version' then nullif(p ->> 'version', '') else version end,
      title = case when p ? 'title' then btrim(p ->> 'title') else title end,
      title_en = case when p ? 'title_en' then p ->> 'title_en' else title_en end,
      kind = kd,
      section = case when p ? 'section' then nullif(p ->> 'section', '') else section end,
      body = case when p ? 'body' then p ->> 'body' else body end,
      body_en = case when p ? 'body_en' then p ->> 'body_en' else body_en end,
      details = d,
      release_date = case when p ? 'release_date' then nullif(p ->> 'release_date', '')::date else release_date end,
      status = case when p ? 'status' then p ->> 'status' else status end,
      is_public = case when p ? 'is_public' then coalesce((p ->> 'is_public')::boolean, false) else is_public end,
      sort = case when p ? 'sort' then coalesce((p ->> 'sort')::int, 0) else sort end,
      source = case when p ? 'source' then p ->> 'source' else source end,
      updated_at = now()
    where id = rid returning * into res;
  end if;
  perform public._audit(case when rid is null then 'create' else 'update' end, 'system', 'dev_report', res.id::text, res.title,
    jsonb_build_object('table', 'dev_reports', 'kind', res.kind),
    case when old.id is null then null else to_jsonb(old) - 'body' - 'body_en' end, to_jsonb(res) - 'body' - 'body_en');
  return to_jsonb(res);
end $$;
revoke execute on function public.admin_dev_save_report(jsonb) from public, anon, service_role;
grant execute on function public.admin_dev_save_report(jsonb) to authenticated;

create or replace function public.admin_dev_delete_report(p_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare old public.dev_reports;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.dev_reports where id = p_id returning * into old;
  if old.id is null then return false; end if;
  perform public._audit('delete', 'system', 'dev_report', p_id::text, old.title, jsonb_build_object('table', 'dev_reports', 'kind', old.kind),
    to_jsonb(old) - 'body' - 'body_en', null);
  return true;
end $$;
revoke execute on function public.admin_dev_delete_report(uuid) from public, anon, service_role;
grant execute on function public.admin_dev_delete_report(uuid) to authenticated;
