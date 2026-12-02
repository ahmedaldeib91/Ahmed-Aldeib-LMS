-- AI Assistant Management, phase 2 follow-up: lecture references are (unit_id, lesson_idx).
-- In this database a course (courses.id, e.g. 'capm') is made of units (program_courses.program_id = course,
-- program_courses.course_id = unit id, e.g. 'capm-pm101'); lessons live in lesson_outline(course_id = UNIT id, lesson_idx)
-- and lesson files in lesson_files(unit = UNIT id, lesson_idx). 20261202150000 wrongly validated lesson_idx against the
-- course id, so a lecture could never be linked and lesson files of real units could not be imported. This migration:
--   * adds ai_knowledge_sources.unit_id (+ check: unit_id and lesson_idx are set together; FK (unit_id, lesson_idx) ->
--     lesson_outline ON UPDATE CASCADE ON DELETE SET NULL) and ai_knowledge_chunks.unit_id (copied from the source by trigger);
--   * replaces _ai_kb_check_scope and the create/register/import RPCs with versions taking p_unit_id (old signatures dropped);
--   * ai_source_import_lesson_file now takes the course explicitly and checks that the file's unit belongs to that course;
--   * ai_source_update_meta accepts {unit_id, lesson_idx} as a pair; list/get/retrieve report unit + lecture titles;
--   * new admin RPC ai_kb_course_material(course): units, lectures and lesson files (with import state) of one course.
-- Applied right after 20261202150000 while no knowledge source existed yet.
--
-- Rollback (run as postgres), then re-create the 20261202150000 versions of the functions listed there:
--   drop function if exists public.ai_kb_course_material(text);
--   drop function if exists public.ai_source_create_text(text, uuid, text, int, text, text);
--   drop function if exists public.ai_source_create_qa(text, uuid, text, int, text, text, text);
--   drop function if exists public.ai_source_register_file(text, uuid, text, int, text, text, text, text, bigint);
--   drop function if exists public.ai_source_import_lesson_file(uuid, text, uuid, text);
--   drop function if exists public._ai_kb_check_scope(text, uuid, text, int);
--   alter table public.ai_knowledge_chunks drop column if exists unit_id;
--   alter table public.ai_knowledge_sources drop constraint if exists ai_knowledge_sources_lecture_fk,
--     drop constraint if exists ai_knowledge_sources_lecture_pair, drop column if exists unit_id;

alter table public.ai_knowledge_sources add column if not exists unit_id text;
alter table public.ai_knowledge_sources drop constraint if exists ai_knowledge_sources_lecture_pair;
alter table public.ai_knowledge_sources add constraint ai_knowledge_sources_lecture_pair check ((unit_id is null) = (lesson_idx is null));
alter table public.ai_knowledge_sources drop constraint if exists ai_knowledge_sources_lecture_fk;
alter table public.ai_knowledge_sources add constraint ai_knowledge_sources_lecture_fk foreign key (unit_id, lesson_idx)
  references public.lesson_outline (course_id, lesson_idx) on update cascade on delete set null;
create index if not exists ai_knowledge_sources_lecture_idx on public.ai_knowledge_sources (unit_id, lesson_idx) where unit_id is not null;
alter table public.ai_knowledge_chunks add column if not exists unit_id text;

-- triggers: unit_id travels with lesson_idx
create or replace function public._ai_kc_sync_trg()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare s record;
begin
  select course_id, assistant_id, unit_id, lesson_idx into s from public.ai_knowledge_sources where id = new.source_id;
  if not found then raise exception 'knowledge source % not found', new.source_id using errcode = '23503'; end if;
  new.course_id := s.course_id; new.assistant_id := s.assistant_id; new.unit_id := s.unit_id; new.lesson_idx := s.lesson_idx;
  return new;
end $$;
revoke execute on function public._ai_kc_sync_trg() from public, anon, authenticated, service_role;

create or replace function public._ai_ks_propagate_trg()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.assistant_id is distinct from old.assistant_id or new.lesson_idx is distinct from old.lesson_idx
     or new.unit_id is distinct from old.unit_id or new.course_id is distinct from old.course_id then
    update public.ai_knowledge_chunks set assistant_id = new.assistant_id, unit_id = new.unit_id, lesson_idx = new.lesson_idx where source_id = new.id;
  end if;
  return null;
end $$;
revoke execute on function public._ai_ks_propagate_trg() from public, anon, authenticated, service_role;

-- scope validation with units
drop function if exists public.ai_source_create_text(text, uuid, int, text, text);
drop function if exists public.ai_source_create_qa(text, uuid, int, text, text, text);
drop function if exists public.ai_source_register_file(text, uuid, int, text, text, text, text, bigint);
drop function if exists public.ai_source_import_lesson_file(uuid, uuid, text);
drop function if exists public._ai_kb_check_scope(text, uuid, int);

create or replace function public._ai_kb_check_scope(p_course text, p_assistant uuid, p_unit text, p_lesson int)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a_course text;
begin
  if p_course is null or not exists (select 1 from public.courses where id = p_course) then raise exception 'invalid input: course not found' using errcode = '22023'; end if;
  if p_assistant is not null then
    select course_id into a_course from public.ai_assistants where id = p_assistant;
    if a_course is null then raise exception 'invalid input: assistant not found' using errcode = '22023'; end if;
    if a_course <> p_course then raise exception 'invalid input: the assistant belongs to another course' using errcode = '22023'; end if;
  end if;
  if (p_unit is null) <> (p_lesson is null) then raise exception 'invalid input: a lecture needs both unit and lesson' using errcode = '22023'; end if;
  if p_unit is not null then
    if not exists (select 1 from public.program_courses where program_id = p_course and course_id = p_unit) then
      raise exception 'invalid input: the unit does not belong to this course' using errcode = '22023';
    end if;
    if not exists (select 1 from public.lesson_outline where course_id = p_unit and lesson_idx = p_lesson) then
      raise exception 'invalid input: lecture not found in this unit' using errcode = '22023';
    end if;
  end if;
end $$;
revoke execute on function public._ai_kb_check_scope(text, uuid, text, int) from public, anon, authenticated, service_role;

create or replace function public.ai_source_create_text(p_course text, p_assistant uuid, p_unit_id text, p_lesson_idx int, p_title text, p_content text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; v_title text := btrim(coalesce(p_title, '')); v_body text := btrim(coalesce(p_content, ''));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._ai_kb_check_scope(p_course, p_assistant, p_unit_id, p_lesson_idx);
  if length(v_title) not between 1 and 200 or v_title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title is required (1..200 characters)' using errcode = '22023'; end if;
  if length(v_body) not between 20 and 200000 then raise exception 'invalid input: content must be 20..200000 characters' using errcode = '22023'; end if;
  insert into public.ai_knowledge_sources (course_id, assistant_id, unit_id, lesson_idx, kind, title, body, char_count, created_by, updated_by)
  values (p_course, p_assistant, p_unit_id, p_lesson_idx, 'text', v_title, v_body, length(v_body), uid, uid) returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'text', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'unit_id', s.unit_id, 'lesson_idx', s.lesson_idx, 'chars', length(v_body)), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_create_text(text, uuid, text, int, text, text) from public, anon, service_role;
grant execute on function public.ai_source_create_text(text, uuid, text, int, text, text) to authenticated;

create or replace function public.ai_source_create_qa(p_course text, p_assistant uuid, p_unit_id text, p_lesson_idx int, p_question text, p_answer text, p_title text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; v_q text := btrim(coalesce(p_question, '')); v_a text := btrim(coalesce(p_answer, ''));
        v_title text := coalesce(nullif(btrim(coalesce(p_title, '')), ''), left(regexp_replace(btrim(coalesce(p_question, '')), '\s+', ' ', 'g'), 200));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._ai_kb_check_scope(p_course, p_assistant, p_unit_id, p_lesson_idx);
  if length(v_q) not between 3 and 2000 then raise exception 'invalid input: question must be 3..2000 characters' using errcode = '22023'; end if;
  if length(v_a) not between 1 and 20000 then raise exception 'invalid input: answer must be 1..20000 characters' using errcode = '22023'; end if;
  if length(v_title) not between 1 and 200 or v_title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title 1..200 characters' using errcode = '22023'; end if;
  insert into public.ai_knowledge_sources (course_id, assistant_id, unit_id, lesson_idx, kind, title, question, answer, char_count, created_by, updated_by)
  values (p_course, p_assistant, p_unit_id, p_lesson_idx, 'qa', v_title, v_q, v_a, length(v_q) + length(v_a), uid, uid) returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'qa', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'unit_id', s.unit_id, 'lesson_idx', s.lesson_idx), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_create_qa(text, uuid, text, int, text, text, text) from public, anon, service_role;
grant execute on function public.ai_source_create_qa(text, uuid, text, int, text, text, text) to authenticated;

create or replace function public.ai_source_register_file(p_course text, p_assistant uuid, p_unit_id text, p_lesson_idx int, p_title text, p_storage_path text,
  p_file_name text, p_mime text, p_size bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; o jsonb;
        v_title text := coalesce(nullif(btrim(coalesce(p_title, '')), ''), left(btrim(coalesce(p_file_name, '')), 200));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._ai_kb_check_scope(p_course, p_assistant, p_unit_id, p_lesson_idx);
  if length(v_title) not between 1 and 200 or v_title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title 1..200 characters' using errcode = '22023'; end if;
  o := public._ai_kb_check_object(p_course, p_storage_path, p_file_name, p_mime);
  if p_size is not null and p_size <> (o ->> 'size')::bigint then raise exception 'invalid input: size does not match the uploaded file' using errcode = '22023'; end if;
  if exists (select 1 from public.ai_knowledge_sources where storage_bucket = 'ai-knowledge' and storage_path = p_storage_path) then
    raise exception 'invalid input: this file is already registered' using errcode = '23505';
  end if;
  insert into public.ai_knowledge_sources (course_id, assistant_id, unit_id, lesson_idx, kind, title, storage_bucket, storage_path, file_name, mime, size_bytes, created_by, updated_by)
  values (p_course, p_assistant, p_unit_id, p_lesson_idx, 'file', v_title, 'ai-knowledge', p_storage_path, btrim(p_file_name), p_mime, (o ->> 'size')::bigint, uid, uid)
  returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'file', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'unit_id', s.unit_id, 'lesson_idx', s.lesson_idx,
                       'file_name', s.file_name, 'mime', s.mime, 'size', s.size_bytes), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_register_file(text, uuid, text, int, text, text, text, text, bigint) from public, anon, service_role;
grant execute on function public.ai_source_register_file(text, uuid, text, int, text, text, text, text, bigint) to authenticated;

-- References an existing lesson file of a unit of p_course (bucket lesson-files); the object is never copied or deleted here.
create or replace function public.ai_source_import_lesson_file(p_lesson_file_id uuid, p_course text, p_assistant uuid default null, p_title text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); lf public.lesson_files; s public.ai_knowledge_sources; v_mime text; v_title text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into lf from public.lesson_files where id = p_lesson_file_id;
  if lf.id is null then raise exception 'lesson file not found' using errcode = 'P0002'; end if;
  perform public._ai_kb_check_scope(p_course, p_assistant, lf.unit, lf.lesson_idx);   -- the unit must belong to p_course
  v_mime := case when lf.mime_type = 'application/pdf' or lf.file_name ~* '\.pdf$' then 'application/pdf'
                 when lf.mime_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' or lf.file_name ~* '\.docx$'
                   then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                 when lf.file_name ~* '\.(md|markdown)$' then 'text/markdown'
                 when lf.mime_type = 'text/plain' or lf.file_name ~* '\.txt$' then 'text/plain' end;
  if v_mime is null then raise exception 'invalid input: unsupported file type for the knowledge base (allowed: pdf, docx, txt, md)' using errcode = '22023'; end if;
  if lf.size_bytes > 10485760 then raise exception 'invalid input: file larger than 10 MiB' using errcode = '22023'; end if;
  if exists (select 1 from public.ai_knowledge_sources where lesson_file_id = lf.id and course_id = p_course and assistant_id is not distinct from p_assistant) then
    raise exception 'invalid input: this lesson file is already imported for the same assistant scope' using errcode = '23505';
  end if;
  v_title := coalesce(nullif(btrim(coalesce(p_title, '')), ''), left(lf.file_name, 200));
  insert into public.ai_knowledge_sources (course_id, assistant_id, unit_id, lesson_idx, kind, title, storage_bucket, storage_path, lesson_file_id, file_name, mime, size_bytes, created_by, updated_by)
  values (p_course, p_assistant, lf.unit, lf.lesson_idx, 'lesson_file', v_title, 'lesson-files', lf.storage_path, lf.id, left(lf.file_name, 255), v_mime, lf.size_bytes, uid, uid)
  returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'lesson_file', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'unit_id', s.unit_id, 'lesson_idx', s.lesson_idx, 'lesson_file_id', lf.id), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_import_lesson_file(uuid, text, uuid, text) from public, anon, service_role;
grant execute on function public.ai_source_import_lesson_file(uuid, text, uuid, text) to authenticated;

-- p: {title?, unit_id? + lesson_idx? (together; both null = no lecture), assistant_id?}
create or replace function public.ai_source_update_meta(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; n public.ai_knowledge_sources; k text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid input: object expected' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k <> all (array['title', 'unit_id', 'lesson_idx', 'assistant_id']) then raise exception 'invalid input: field "%" is not allowed', left(k, 40) using errcode = '22023'; end if;
  end loop;
  if (p ? 'unit_id') <> (p ? 'lesson_idx') then raise exception 'invalid input: send unit_id and lesson_idx together' using errcode = '22023'; end if;
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  n := s;
  if p ? 'title' then n.title := btrim(coalesce(p ->> 'title', '')); end if;
  if p ? 'lesson_idx' then
    if jsonb_typeof(p -> 'lesson_idx') not in ('number', 'null') or jsonb_typeof(p -> 'unit_id') not in ('string', 'null') then raise exception 'invalid input: lecture' using errcode = '22023'; end if;
    n.lesson_idx := (p ->> 'lesson_idx')::int; n.unit_id := nullif(p ->> 'unit_id', '');
  end if;
  if p ? 'assistant_id' then
    begin n.assistant_id := nullif(p ->> 'assistant_id', '')::uuid; exception when invalid_text_representation then raise exception 'invalid input: assistant_id' using errcode = '22023'; end;
  end if;
  if length(coalesce(n.title, '')) not between 1 and 200 or n.title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title 1..200 characters' using errcode = '22023'; end if;
  perform public._ai_kb_check_scope(s.course_id, n.assistant_id, n.unit_id, n.lesson_idx);
  if n.title = s.title and n.lesson_idx is not distinct from s.lesson_idx and n.unit_id is not distinct from s.unit_id
     and n.assistant_id is not distinct from s.assistant_id then return to_jsonb(s) - 'claim_token' - 'body'; end if;
  update public.ai_knowledge_sources set title = n.title, unit_id = n.unit_id, lesson_idx = n.lesson_idx, assistant_id = n.assistant_id, updated_by = uid, updated_at = now()
   where id = p_id returning * into n;   -- trigger ai_ks_propagate copies assistant/lecture to the chunks
  perform public._audit('ai_source_update', 'system', 'ai_source', s.id::text, n.title, jsonb_build_object('course_id', s.course_id),
    jsonb_build_object('title', s.title, 'unit_id', s.unit_id, 'lesson_idx', s.lesson_idx, 'assistant_id', s.assistant_id),
    jsonb_build_object('title', n.title, 'unit_id', n.unit_id, 'lesson_idx', n.lesson_idx, 'assistant_id', n.assistant_id));
  return to_jsonb(n) - 'claim_token' - 'body';
end $$;
revoke execute on function public.ai_source_update_meta(uuid, jsonb) from public, anon, service_role;
grant execute on function public.ai_source_update_meta(uuid, jsonb) to authenticated;

-- list / get: lecture = lesson_outline(unit_id, lesson_idx), unit title from course_units
create or replace function public.ai_sources_list(p_course text default null, p_assistant uuid default null, p_status text default null,
  p_approved boolean default null, p_q text default null, p_limit int default 50, p_before_at timestamptz default null,
  p_before_id uuid default null, p_scope text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int := least(greatest(coalesce(p_limit, 50), 1), 200); pat text; rows jsonb; n int; v_last record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'processing', 'indexed', 'failed', 'updating') then raise exception 'invalid input: status' using errcode = '22023'; end if;
  if p_scope is not null and p_scope not in ('course_wide', 'assistant') then raise exception 'invalid input: scope' using errcode = '22023'; end if;
  pat := case when nullif(btrim(p_q), '') is null then null
              else '%' || replace(replace(replace(left(btrim(p_q), 200), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  with x as (
    select s.* from public.ai_knowledge_sources s
     where (p_course is null or s.course_id = p_course)
       and (p_assistant is null or s.assistant_id = p_assistant)
       and (p_scope is null or (p_scope = 'course_wide' and s.assistant_id is null) or (p_scope = 'assistant' and s.assistant_id is not null))
       and (p_status is null or s.status = p_status)
       and (p_approved is null or s.approved = p_approved)
       and (pat is null or s.title ilike pat or s.file_name ilike pat or s.question ilike pat)
       and (p_before_at is null or (s.created_at, s.id) < (p_before_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
     order by s.created_at desc, s.id desc
     limit lim)
  select coalesce(jsonb_agg((to_jsonb(x) - 'body' - 'claim_token' - 'answer') || jsonb_build_object(
           'body_len', length(coalesce(x.body, x.answer, '')),
           'course_title_ar', c.title_ar, 'course_title_en', c.title_en,
           'assistant_name', a.name, 'unit_title', cu.title, 'lecture_title', lo.title,
           'stale', x.status = 'processing' and x.processing_started_at < now() - interval '10 minutes',
           'last_job', (select jsonb_build_object('action', j.action, 'status', j.status, 'error', j.error, 'created_at', j.created_at, 'finished_at', j.finished_at)
                          from public.ai_processing_jobs j where j.source_id = x.id and j.action <> 'delete' order by j.created_at desc limit 1))
         order by x.created_at desc, x.id desc), '[]'::jsonb), count(*)
    into rows, n
    from x join public.courses c on c.id = x.course_id
    left join public.ai_assistants a on a.id = x.assistant_id
    left join public.course_units cu on cu.course_id = x.unit_id
    left join public.lesson_outline lo on lo.course_id = x.unit_id and lo.lesson_idx = x.lesson_idx;
  if n = lim then
    select (r ->> 'created_at')::timestamptz as at, (r ->> 'id')::uuid as id into v_last from jsonb_array_elements(rows) r offset n - 1 limit 1;
  end if;
  return jsonb_build_object('rows', rows,
    'next', case when n = lim then jsonb_build_object('before_at', v_last.at, 'before_id', v_last.id) end,
    'embedding_model', public._ai_kb_embed_model());
end $$;
revoke execute on function public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text) from public, anon, service_role;
grant execute on function public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text) to authenticated;

create or replace function public.ai_source_get(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select (to_jsonb(s) - 'claim_token') || jsonb_build_object(
           'course_title_ar', c.title_ar, 'course_title_en', c.title_en, 'assistant_name', a.name, 'unit_title', cu.title, 'lecture_title', lo.title,
           'stale', s.status = 'processing' and s.processing_started_at < now() - interval '10 minutes',
           'current_embedding_model', public._ai_kb_embed_model(),
           'jobs', coalesce((select jsonb_agg(to_jsonb(j) order by j.created_at desc) from
                      (select id, action, status, attempts, error, started_at, finished_at, created_at from public.ai_processing_jobs
                        where source_id = s.id order by created_at desc limit 20) j), '[]'::jsonb),
           'preview', coalesce((select jsonb_agg(jsonb_build_object('ordinal', k.ordinal, 'page', k.page, 'tokens', k.token_estimate,
                                                                  'content', left(k.content, 600)) order by k.ordinal)
                                  from (select * from public.ai_knowledge_chunks where source_id = s.id order by ordinal limit 3) k), '[]'::jsonb))
    into r
    from public.ai_knowledge_sources s join public.courses c on c.id = s.course_id
    left join public.ai_assistants a on a.id = s.assistant_id
    left join public.course_units cu on cu.course_id = s.unit_id
    left join public.lesson_outline lo on lo.course_id = s.unit_id and lo.lesson_idx = s.lesson_idx
   where s.id = p_id;
  if r is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  return r;
end $$;
revoke execute on function public.ai_source_get(uuid) from public, anon, service_role;
grant execute on function public.ai_source_get(uuid) to authenticated;

-- Units, lectures and lesson files of one course (for the lecture pickers and the lesson-file import dialog).
create or replace function public.ai_kb_course_material(p_course text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.courses where id = p_course) then raise exception 'invalid input: course not found' using errcode = '22023'; end if;
  return jsonb_build_object(
    'units', coalesce((select jsonb_agg(jsonb_build_object('unit_id', pc.course_id, 'title', cu.title) order by pc.sort, pc.course_id)
                         from public.program_courses pc left join public.course_units cu on cu.course_id = pc.course_id
                        where pc.program_id = p_course), '[]'::jsonb),
    'lectures', coalesce((select jsonb_agg(jsonb_build_object('unit_id', lo.course_id, 'lesson_idx', lo.lesson_idx, 'title', lo.title) order by pc.sort, lo.sort, lo.lesson_idx)
                            from public.lesson_outline lo join public.program_courses pc on pc.course_id = lo.course_id and pc.program_id = p_course), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'unit_id', f.unit, 'lesson_idx', f.lesson_idx, 'lecture_title', lo.title,
                         'file_name', f.file_name, 'mime_type', f.mime_type, 'size_bytes', f.size_bytes,
                         'supported', (f.mime_type in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain')
                                       or f.file_name ~* '\.(pdf|docx|txt|md|markdown)$') and f.size_bytes <= 10485760,
                         'imported', coalesce((select jsonb_agg(jsonb_build_object('source_id', s.id, 'assistant_id', s.assistant_id, 'status', s.status))
                                                 from public.ai_knowledge_sources s where s.lesson_file_id = f.id and s.course_id = p_course), '[]'::jsonb))
                         order by pc.sort, f.lesson_idx, f.sort_order, f.file_name)
                        from public.lesson_files f join public.program_courses pc on pc.course_id = f.unit and pc.program_id = p_course
                        left join public.lesson_outline lo on lo.course_id = f.unit and lo.lesson_idx = f.lesson_idx), '[]'::jsonb));
end $$;
revoke execute on function public.ai_kb_course_material(text) from public, anon, service_role;
grant execute on function public.ai_kb_course_material(text) to authenticated;

-- retrieval: same isolation as before; lecture title resolved through (unit_id, lesson_idx)
create or replace function public._ai_retrieve(p_assistant_id uuid, p_query_embedding extensions.vector, p_query_text text, p_limit int default 8,
  p_embedding_model text default null, p_course text default null)
returns jsonb language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare v_course text; lim int := least(greatest(coalesce(p_limit, 8), 1), 20); v_tsq tsquery; v_terms text; v_nterms int := 0; r jsonb; v_eligible int; v_other int;
begin
  if p_assistant_id is null then raise exception 'invalid input: assistant' using errcode = '22023'; end if;
  select course_id into v_course from public.ai_assistants where id = p_assistant_id;
  if v_course is null then raise exception 'assistant not found' using errcode = 'P0002'; end if;
  if p_course is not null and p_course <> v_course then raise exception 'assistant/course mismatch: refused' using errcode = '42501'; end if;
  if p_query_embedding is null or extensions.vector_dims(p_query_embedding) <> 768 then raise exception 'invalid input: query embedding must have 768 dimensions' using errcode = '22023'; end if;
  if length(coalesce(p_query_text, '')) > 2000 then raise exception 'invalid input: query too long' using errcode = '22023'; end if;
  select string_agg(quote_literal(t), ' | '), count(*) into v_terms, v_nterms
    from (select t from unnest(tsvector_to_array(to_tsvector('simple'::regconfig, public._ai_norm(coalesce(p_query_text, ''))))) t
           where length(t) >= 2 and strpos(t, chr(92)) = 0 limit 32) q;
  if v_terms is not null then
    begin v_tsq := to_tsquery('simple'::regconfig, v_terms); exception when others then v_tsq := null; v_nterms := 0; end;
  end if;

  -- eligibility is decided FIRST (course, assistant scope, approval, status, model); ranking only happens inside that set
  with cand as materialized (
         select c.id, c.embedding operator(extensions.<=>) p_query_embedding as dist, c.tsv
           from public.ai_knowledge_chunks c
           join public.ai_knowledge_sources s on s.id = c.source_id
          where c.course_id = v_course and s.course_id = v_course
            and (c.assistant_id = p_assistant_id or c.assistant_id is null)
            and s.approved and s.status = 'indexed'
            and (p_embedding_model is null or c.embedding_model = p_embedding_model)),
       vec as (select id, dist, row_number() over (order by dist, id) as rk from cand order by dist, id limit 50),
       lex as (select id, row_number() over (order by ts_rank_cd(tsv, v_tsq) desc, id) as rk from cand
                where v_tsq is not null and tsv @@ v_tsq order by ts_rank_cd(tsv, v_tsq) desc, id limit 50),
       fused as (select coalesce(vec.id, lex.id) as id, vec.rk as vrk, lex.rk as lrk,
                        coalesce(1.0 / (60 + vec.rk), 0) + coalesce(1.0 / (60 + lex.rk), 0) as score
                   from vec full join lex on lex.id = vec.id
                  order by score desc, coalesce(vec.rk, 1000) limit lim)
  select (select count(*) from cand),
         coalesce(jsonb_agg(jsonb_build_object('chunk_id', c.id, 'source_id', c.source_id, 'source_title', s.title, 'kind', s.kind,
           'file_name', s.file_name, 'page', c.page, 'unit_id', c.unit_id, 'lesson_idx', c.lesson_idx, 'lecture_title', lo.title,
           'scope', case when c.assistant_id is null then 'course' else 'assistant' end, 'content', c.content,
           'score', round(f.score::numeric, 6), 'vector_rank', f.vrk, 'lexical_rank', f.lrk,
           'similarity', round((1 - cd.dist)::numeric, 4)) order by f.score desc, coalesce(f.vrk, 1000)) filter (where c.id is not null), '[]'::jsonb)
    into v_eligible, r
    from (select 1) one
    left join fused f on true
    left join public.ai_knowledge_chunks c on c.id = f.id
    left join cand cd on cd.id = f.id
    left join public.ai_knowledge_sources s on s.id = c.source_id
    left join public.lesson_outline lo on lo.course_id = c.unit_id and lo.lesson_idx = c.lesson_idx;

  select count(*) into v_other from public.ai_knowledge_chunks c join public.ai_knowledge_sources s on s.id = c.source_id
   where c.course_id = v_course and (c.assistant_id = p_assistant_id or c.assistant_id is null) and s.approved and s.status = 'indexed'
     and p_embedding_model is not null and c.embedding_model <> p_embedding_model;
  return jsonb_build_object('course_id', v_course, 'results', r, 'eligible_chunks', v_eligible, 'other_model_chunks', v_other,
                            'lexical_terms', v_nterms);
end $$;
revoke execute on function public._ai_retrieve(uuid, extensions.vector, text, int, text, text) from public, anon, authenticated;
grant execute on function public._ai_retrieve(uuid, extensions.vector, text, int, text, text) to service_role;
