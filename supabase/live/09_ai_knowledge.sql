-- LIVE SNAPSHOT addendum 2026-12-02: AI Assistant Management, phase 2 (knowledge sources, pgvector, isolated retrieval).
-- Exact DDL applied to production via apply_migration, in this order:
--   1. 'ai_knowledge'          = migrations/20261202150000_ai_knowledge.sql (applied text omitted only its leading comment block)
--   2. 'ai_knowledge_lectures' = migrations/20261202150100_ai_knowledge_lectures.sql (idem); it re-creates several functions
--      of part 1 with (unit_id, lesson_idx) lecture references, so part 2 below is the live definition where both define a function.
-- Verified after applying: md5(prosrc) of every function defined below equals the md5 of its body in these files.
-- Rollback SQL is in the header of each part (roll back part 2 first).

-- ==================================================================== PART 1: 20261202150000_ai_knowledge.sql

-- AI Assistant Management, phase 2 (database): course knowledge sources, chunks with pgvector embeddings, processing
-- jobs and ISOLATED retrieval. NO chat, playground or conversations here (phase 3).
--
-- Installs pgvector (`create extension vector with schema extensions`).
--
-- Storage: private bucket `ai-knowledge` (10 MiB, pdf/docx/txt/md). Object policies: admins only (is_admin()) for
-- select/insert/update/delete. Path convention: <course_id>/<uuid>/file.<pdf|docx|txt|md> (the original file name is
-- kept in ai_knowledge_sources.file_name, never in the storage key).
--
-- Tables (RLS on; SELECT only for admins through `*_admin_read`; NO insert/update/delete privilege for anon/authenticated/
-- service_role: every write goes through the SECURITY DEFINER functions below):
--   ai_knowledge_sources   one row per source: kind file|text|qa|lesson_file, course (FK), optional assistant (composite FK
--                          (assistant_id, course_id) -> ai_assistants(id, course_id): an assistant of ANOTHER course is
--                          impossible), optional lecture (lesson_idx), status pending|processing|indexed|failed|updating,
--                          approval (approved/by/at/note), sanitized error, content hash, claim token for the worker.
--   ai_knowledge_chunks    text chunk + extensions.vector(768) embedding + 'simple' tsvector (generated, Arabic-normalized).
--                          course_id/assistant_id/lesson_idx are COPIED FROM THE SOURCE by trigger on every insert/update
--                          (caller values ignored) and FK (source_id, course_id) -> sources(id, course_id) ON DELETE CASCADE.
--                          HNSW (cosine), GIN (tsv), btree (course_id, assistant_id).
--   ai_knowledge_chunk_staging  chunks of the running claim, moved to ai_knowledge_chunks atomically (no grants at all).
--   ai_processing_jobs     process|reindex|delete job history (queued|running|done|failed); delete jobs carry the storage path.
-- Phase-1 changes (additive): ai_usage_logs.tokens_estimated; unique (id, course_id) on ai_assistants; google models get a
-- `gemini-embedding-001` entry (embed only) if missing; _ai_log_usage reads tokens_estimated; ai_overview_stats and
-- ai_assistants_list return real knowledge-source counts (and conversations etc. are now announced for phase 3).
--
-- Functions: admin RPCs ai_sources_* / ai_source_* (EXECUTE: authenticated, is_admin() inside, audited section 'system');
-- service-role RPCs for the ai-process-source Edge Function (_ai_kb_runtime, _ai_source_claim, _ai_source_stage_chunks,
-- _ai_source_replace_chunks, _ai_source_fail, _ai_retrieve, _ai_cleanup_claim, _ai_cleanup_done); internal helpers (no EXECUTE).
--
-- Retrieval isolation (_ai_retrieve): the course is resolved server-side from ai_assistants (an optional p_course that
-- disagrees is REJECTED), chunks are filtered by that course AND (assistant = given OR course-wide NULL) AND source approved
-- AND source status 'indexed' AND (optionally) the current embedding model. Learners have no access to any of it.
--
-- Rollback (run as postgres; deletes all knowledge data):
--   drop function if exists public._ai_retrieve(uuid, extensions.vector, text, int, text, text);
--   drop function if exists public._ai_cleanup_done(uuid, boolean, text);
--   drop function if exists public._ai_cleanup_claim(int);
--   drop function if exists public._ai_source_fail(uuid, uuid, text, text);
--   drop function if exists public._ai_source_replace_chunks(uuid, uuid, jsonb, int, text, text, int);
--   drop function if exists public._ai_source_stage_chunks(uuid, uuid, jsonb);
--   drop function if exists public._ai_source_claim(uuid, uuid);
--   drop function if exists public._ai_kb_runtime(uuid);
--   drop function if exists public.ai_sources_stats(text);
--   drop function if exists public.ai_source_request_reindex(uuid);
--   drop function if exists public.ai_source_delete(uuid);
--   drop function if exists public.ai_source_update_meta(uuid, jsonb);
--   drop function if exists public.ai_source_update_content(uuid, jsonb);
--   drop function if exists public.ai_source_replace_file(uuid, text, text, text, bigint);
--   drop function if exists public.ai_source_set_approved(uuid, boolean, text);
--   drop function if exists public.ai_source_import_lesson_file(uuid, uuid, text);
--   drop function if exists public.ai_source_register_file(text, uuid, int, text, text, text, text, bigint);
--   drop function if exists public.ai_source_create_qa(text, uuid, int, text, text, text);
--   drop function if exists public.ai_source_create_text(text, uuid, int, text, text);
--   drop function if exists public.ai_source_get(uuid);
--   drop function if exists public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text);
--   drop function if exists public._ai_kb_check_scope(text, uuid, int);
--   drop function if exists public._ai_kb_check_object(text, text, text, text);
--   drop function if exists public._ai_kb_mark_reprocess(public.ai_knowledge_sources, uuid);
--   drop function if exists public._ai_kb_queue(uuid, text, text, uuid, text, text);
--   drop function if exists public._ai_kb_log(text, text, text, jsonb, uuid, text, uuid);
--   drop function if exists public._ai_kb_embed_model();
--   drop table if exists public.ai_knowledge_chunk_staging, public.ai_knowledge_chunks, public.ai_processing_jobs,
--                        public.ai_knowledge_sources;
--   drop function if exists public._ai_kc_sync_trg(); drop function if exists public._ai_ks_propagate_trg();
--   drop function if exists public._ai_norm(text);
--   delete from storage.objects where bucket_id = 'ai-knowledge';  -- (or via the Storage API) then:
--   drop policy if exists ai_knowledge_obj_read on storage.objects; drop policy if exists ai_knowledge_obj_ins on storage.objects;
--   drop policy if exists ai_knowledge_obj_upd on storage.objects; drop policy if exists ai_knowledge_obj_del on storage.objects;
--   delete from storage.buckets where id = 'ai-knowledge';
--   alter table public.ai_assistants drop constraint if exists ai_assistants_id_course_key;
--   -- restore phase-1 ai_overview_stats, ai_assistants_list and _ai_log_usage from 20261202140000_ai_assistant_mgmt.sql, then:
--   alter table public.ai_usage_logs drop column if exists tokens_estimated;
--   update public.ai_provider_configs set models = (select coalesce(jsonb_agg(m), '[]') from jsonb_array_elements(models) m
--     where m ->> 'id' <> 'gemini-embedding-001') where provider = 'google';  -- only if no assistant uses it
--   drop extension if exists vector;

-- ============================================================ 0. extension + additive phase-1 changes
create extension if not exists vector with schema extensions;

alter table public.ai_usage_logs add column if not exists tokens_estimated boolean not null default false;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ai_assistants_id_course_key') then
    alter table public.ai_assistants add constraint ai_assistants_id_course_key unique (id, course_id);
  end if;
end $$;

-- Default embedding model entry (embed only, never chat). The admin can change it in AI Settings; the worker uses the
-- first embed-capable model whose id contains "embed", else the first embed-capable model (see _ai_kb_embed_model).
update public.ai_provider_configs
   set models = models || '[{"id":"gemini-embedding-001","label":"Gemini Embedding 001 (768 dims)","chat":false,"embed":true,"vision":false}]'::jsonb
 where provider = 'google' and jsonb_array_length(models) < 30
   and not exists (select 1 from jsonb_array_elements(models) m where m ->> 'id' = 'gemini-embedding-001');

-- ============================================================ 1. storage bucket + admin-only object policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ai-knowledge', 'ai-knowledge', false, 10485760,
        array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'text/markdown'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists ai_knowledge_obj_read on storage.objects;
drop policy if exists ai_knowledge_obj_ins on storage.objects;
drop policy if exists ai_knowledge_obj_upd on storage.objects;
drop policy if exists ai_knowledge_obj_del on storage.objects;
create policy ai_knowledge_obj_read on storage.objects for select to authenticated using (bucket_id = 'ai-knowledge' and (select public.is_admin()));
create policy ai_knowledge_obj_ins on storage.objects for insert to authenticated with check (bucket_id = 'ai-knowledge' and (select public.is_admin()));
create policy ai_knowledge_obj_upd on storage.objects for update to authenticated using (bucket_id = 'ai-knowledge' and (select public.is_admin()))
  with check (bucket_id = 'ai-knowledge' and (select public.is_admin()));
create policy ai_knowledge_obj_del on storage.objects for delete to authenticated using (bucket_id = 'ai-knowledge' and (select public.is_admin()));

-- ============================================================ 2. text normalizer (used by the generated tsvector and by retrieval)
-- lower-case, drop Arabic diacritics / tatweel / zero-width marks, unify alef forms, alef maqsura -> yaa, taa marbuta -> haa.
create or replace function public._ai_norm(p text)
returns text language sql immutable parallel safe set search_path = pg_catalog, pg_temp as $$
  select translate(lower(regexp_replace(coalesce(p, ''), '[ً-ٰٟـ​-‏⁦-⁩﻿]', '', 'g')),
                   'أإآٱىة', 'اااايه');
$$;
revoke execute on function public._ai_norm(text) from public, anon, authenticated, service_role;

-- ============================================================ 3. tables
create table if not exists public.ai_knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses (id) on update cascade on delete restrict,
  assistant_id uuid,
  lesson_idx int check (lesson_idx is null or lesson_idx between 0 and 100000),
  kind text not null check (kind in ('file', 'text', 'qa', 'lesson_file')),
  title text not null check (length(btrim(title)) between 1 and 200),
  storage_bucket text check (storage_bucket is null or storage_bucket in ('ai-knowledge', 'lesson-files')),
  storage_path text check (storage_path is null or length(storage_path) between 3 and 400),
  lesson_file_id uuid references public.lesson_files (id) on delete set null,
  file_name text check (file_name is null or length(file_name) between 1 and 255),
  mime text check (mime is null or mime in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'text/markdown')),
  size_bytes bigint check (size_bytes is null or size_bytes between 0 and 10485760),
  body text check (body is null or length(body) between 1 and 200000),
  question text check (question is null or length(question) between 1 and 2000),
  answer text check (answer is null or length(answer) between 1 and 20000),
  page_count int check (page_count is null or page_count between 0 and 100000),
  char_count int check (char_count is null or char_count >= 0),
  chunk_count int not null default 0 check (chunk_count between 0 and 600),
  status text not null default 'pending' check (status in ('pending', 'processing', 'indexed', 'failed', 'updating')),
  approved boolean not null default false,
  approved_by uuid,
  approved_at timestamptz,
  approval_note text check (approval_note is null or length(approval_note) <= 500),
  error_code text check (error_code is null or error_code ~ '^[a-z][a-z0-9_]{1,39}$'),
  error_message text check (error_message is null or length(error_message) <= 300),
  content_hash text check (content_hash is null or content_hash ~ '^[0-9a-f]{64}$'),
  embedding_model text check (embedding_model is null or embedding_model ~ '^[A-Za-z0-9._:-]{1,80}$'),
  claim_token uuid,
  processing_started_at timestamptz,
  indexed_at timestamptz,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_knowledge_sources_id_course_key unique (id, course_id),
  -- the assistant (when set) must belong to the SAME course; NO ACTION: moving an assistant with sources to another course fails
  constraint ai_knowledge_sources_assistant_fk foreign key (assistant_id, course_id) references public.ai_assistants (id, course_id) on update cascade,
  constraint ai_knowledge_sources_shape check (
       (kind = 'file' and storage_bucket = 'ai-knowledge' and storage_path is not null and file_name is not null and mime is not null and body is null and question is null)
    or (kind = 'lesson_file' and storage_bucket = 'lesson-files' and storage_path is not null and file_name is not null and mime is not null and body is null and question is null)
    or (kind = 'text' and body is not null and storage_path is null and question is null and answer is null)
    or (kind = 'qa' and question is not null and answer is not null and storage_path is null and body is null))
);
create index if not exists ai_knowledge_sources_course_idx on public.ai_knowledge_sources (course_id, created_at desc, id desc);
create index if not exists ai_knowledge_sources_assistant_idx on public.ai_knowledge_sources (assistant_id) where assistant_id is not null;
create index if not exists ai_knowledge_sources_status_idx on public.ai_knowledge_sources (status);
create unique index if not exists ai_knowledge_sources_path_uq on public.ai_knowledge_sources (storage_bucket, storage_path) where kind = 'file';
create index if not exists ai_knowledge_sources_lesson_file_idx on public.ai_knowledge_sources (lesson_file_id) where lesson_file_id is not null;

create table if not exists public.ai_knowledge_chunks (
  id bigint generated always as identity primary key,
  source_id uuid not null,
  course_id text not null,
  assistant_id uuid,
  lesson_idx int,
  page int check (page is null or page between 1 and 100000),
  ordinal int not null check (ordinal between 0 and 599),
  content text not null check (length(content) between 1 and 4000),
  token_estimate int not null default 0 check (token_estimate between 0 and 100000),
  embedding extensions.vector(768) not null,
  embedding_model text not null check (embedding_model ~ '^[A-Za-z0-9._:-]{1,80}$'),
  tsv tsvector generated always as (to_tsvector('simple'::regconfig, public._ai_norm(content))) stored,
  created_at timestamptz not null default now(),
  constraint ai_knowledge_chunks_source_fk foreign key (source_id, course_id) references public.ai_knowledge_sources (id, course_id)
    on delete cascade on update cascade,
  constraint ai_knowledge_chunks_ordinal_uq unique (source_id, ordinal)
);
create index if not exists ai_knowledge_chunks_embedding_hnsw on public.ai_knowledge_chunks using hnsw (embedding extensions.vector_cosine_ops);
create index if not exists ai_knowledge_chunks_tsv_gin on public.ai_knowledge_chunks using gin (tsv);
create index if not exists ai_knowledge_chunks_scope_idx on public.ai_knowledge_chunks (course_id, assistant_id);

create table if not exists public.ai_knowledge_chunk_staging (
  claim_token uuid not null,
  source_id uuid not null,
  ordinal int not null check (ordinal between 0 and 599),
  page int check (page is null or page between 1 and 100000),
  content text not null check (length(content) between 1 and 4000),
  token_estimate int not null default 0 check (token_estimate between 0 and 100000),
  embedding extensions.vector(768) not null,
  created_at timestamptz not null default now(),
  primary key (claim_token, ordinal)
);
create index if not exists ai_knowledge_chunk_staging_source_idx on public.ai_knowledge_chunk_staging (source_id);

create table if not exists public.ai_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null,                       -- no FK: the history (and delete jobs) outlive the source row
  course_id text,
  action text not null check (action in ('process', 'reindex', 'delete')),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  attempts int not null default 0 check (attempts between 0 and 1000),
  error text check (error is null or length(error) <= 300),
  storage_bucket text check (storage_bucket is null or storage_bucket = 'ai-knowledge'),
  storage_path text check (storage_path is null or length(storage_path) between 3 and 400),
  started_at timestamptz,
  finished_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists ai_processing_jobs_source_idx on public.ai_processing_jobs (source_id, created_at desc);
create index if not exists ai_processing_jobs_open_idx on public.ai_processing_jobs (action, status, created_at) where status in ('queued', 'running');

do $$
declare t text;
begin
  foreach t in array array['ai_knowledge_sources', 'ai_knowledge_chunks', 'ai_processing_jobs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_read', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_admin()))', t || '_admin_read', t);
  end loop;
end $$;
alter table public.ai_knowledge_chunk_staging enable row level security;   -- no policy: nobody but the definer functions
revoke all on public.ai_knowledge_chunk_staging from public, anon, authenticated, service_role;

-- ============================================================ 4. consistency triggers
-- Every chunk row takes course/assistant/lecture from its source (caller-supplied values are overwritten).
create or replace function public._ai_kc_sync_trg()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare s record;
begin
  select course_id, assistant_id, lesson_idx into s from public.ai_knowledge_sources where id = new.source_id;
  if not found then raise exception 'knowledge source % not found', new.source_id using errcode = '23503'; end if;
  new.course_id := s.course_id; new.assistant_id := s.assistant_id; new.lesson_idx := s.lesson_idx;
  return new;
end $$;
revoke execute on function public._ai_kc_sync_trg() from public, anon, authenticated, service_role;
drop trigger if exists ai_kc_sync on public.ai_knowledge_chunks;
create trigger ai_kc_sync before insert or update on public.ai_knowledge_chunks for each row execute function public._ai_kc_sync_trg();

-- Assistant / lecture changes on a source are copied to its chunks in the same transaction.
create or replace function public._ai_ks_propagate_trg()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.assistant_id is distinct from old.assistant_id or new.lesson_idx is distinct from old.lesson_idx or new.course_id is distinct from old.course_id then
    update public.ai_knowledge_chunks set assistant_id = new.assistant_id, lesson_idx = new.lesson_idx where source_id = new.id;
  end if;
  return null;
end $$;
revoke execute on function public._ai_ks_propagate_trg() from public, anon, authenticated, service_role;
drop trigger if exists ai_ks_propagate on public.ai_knowledge_sources;
create trigger ai_ks_propagate after update on public.ai_knowledge_sources for each row execute function public._ai_ks_propagate_trg();

-- ============================================================ 5. internal helpers
-- Current embedding model of the google provider (first embed-capable model whose id contains "embed", else first embed-capable).
create or replace function public._ai_kb_embed_model()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select m.v ->> 'id'
    from public.ai_provider_configs c, jsonb_array_elements(c.models) with ordinality as m(v, i)
   where c.provider = 'google' and jsonb_typeof(m.v -> 'embed') = 'boolean' and (m.v ->> 'embed')::boolean
   order by ((m.v ->> 'id') ~* 'embed') desc, m.i
   limit 1;
$$;
revoke execute on function public._ai_kb_embed_model() from public, anon, authenticated, service_role;

create or replace function public._ai_kb_log(p_level text, p_event text, p_message text, p_details jsonb, p_assistant uuid, p_course text, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.ai_system_logs (level, source, event, assistant_id, course_id, message, details, actor_id)
  values (p_level, 'ai-knowledge', p_event,
          case when exists (select 1 from public.ai_assistants a where a.id = p_assistant) then p_assistant end,
          case when exists (select 1 from public.courses c where c.id = p_course) then p_course end,
          nullif(public._ai_sanitize_text(p_message), ''), public._ai_sanitize_details(p_details),
          case when exists (select 1 from public.profiles where id = coalesce(p_actor, auth.uid())) then coalesce(p_actor, auth.uid()) end);
exception when others then
  raise log '_ai_kb_log failed (%): %', p_event, sqlerrm;
end $$;
revoke execute on function public._ai_kb_log(text, text, text, jsonb, uuid, text, uuid) from public, anon, authenticated, service_role;

create or replace function public._ai_kb_queue(p_source uuid, p_course text, p_action text, p_actor uuid, p_bucket text default null, p_path text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  insert into public.ai_processing_jobs (source_id, course_id, action, status, storage_bucket, storage_path, created_by)
  values (p_source, p_course, p_action, 'queued', p_bucket, p_path, p_actor) returning id into v;
  return v;
end $$;
revoke execute on function public._ai_kb_queue(uuid, text, text, uuid, text, text) from public, anon, authenticated, service_role;

-- Validates course / assistant / lecture scope with clear messages.
create or replace function public._ai_kb_check_scope(p_course text, p_assistant uuid, p_lesson int)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a_course text;
begin
  if p_course is null or not exists (select 1 from public.courses where id = p_course) then raise exception 'invalid input: course not found' using errcode = '22023'; end if;
  if p_assistant is not null then
    select course_id into a_course from public.ai_assistants where id = p_assistant;
    if a_course is null then raise exception 'invalid input: assistant not found' using errcode = '22023'; end if;
    if a_course <> p_course then raise exception 'invalid input: the assistant belongs to another course' using errcode = '22023'; end if;
  end if;
  if p_lesson is not null and not exists (select 1 from public.lesson_outline where course_id = p_course and lesson_idx = p_lesson) then
    raise exception 'invalid input: lecture not found in this course' using errcode = '22023';
  end if;
end $$;
revoke execute on function public._ai_kb_check_scope(text, uuid, int) from public, anon, authenticated, service_role;

-- ============================================================ 6. admin RPCs: read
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
           'assistant_name', a.name, 'lecture_title', lo.title,
           'stale', x.status = 'processing' and x.processing_started_at < now() - interval '10 minutes',
           'last_job', (select jsonb_build_object('action', j.action, 'status', j.status, 'error', j.error, 'created_at', j.created_at, 'finished_at', j.finished_at)
                          from public.ai_processing_jobs j where j.source_id = x.id and j.action <> 'delete' order by j.created_at desc limit 1))
         order by x.created_at desc, x.id desc), '[]'::jsonb), count(*)
    into rows, n
    from x join public.courses c on c.id = x.course_id
    left join public.ai_assistants a on a.id = x.assistant_id
    left join public.lesson_outline lo on lo.course_id = x.course_id and lo.lesson_idx = x.lesson_idx;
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
           'course_title_ar', c.title_ar, 'course_title_en', c.title_en, 'assistant_name', a.name, 'lecture_title', lo.title,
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
    left join public.lesson_outline lo on lo.course_id = s.course_id and lo.lesson_idx = s.lesson_idx
   where s.id = p_id;
  if r is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  return r;
end $$;
revoke execute on function public.ai_source_get(uuid) from public, anon, service_role;
grant execute on function public.ai_source_get(uuid) to authenticated;

create or replace function public.ai_sources_stats(p_course text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_model text := public._ai_kb_embed_model(); r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'total', count(*), 'pending', count(*) filter (where status = 'pending'), 'processing', count(*) filter (where status = 'processing'),
    'updating', count(*) filter (where status = 'updating'), 'indexed', count(*) filter (where status = 'indexed'),
    'failed', count(*) filter (where status = 'failed'), 'approved', count(*) filter (where approved),
    'searchable', count(*) filter (where approved and status = 'indexed'),
    'stale', count(*) filter (where status = 'processing' and processing_started_at < now() - interval '10 minutes'),
    'chunks', coalesce(sum(chunk_count), 0),
    'other_model_sources', count(*) filter (where status = 'indexed' and v_model is not null and embedding_model is distinct from v_model),
    'embedding_model', v_model)
    into r from public.ai_knowledge_sources where p_course is null or course_id = p_course;
  return r;
end $$;
revoke execute on function public.ai_sources_stats(text) from public, anon, service_role;
grant execute on function public.ai_sources_stats(text) to authenticated;

-- ============================================================ 7. admin RPCs: create
create or replace function public.ai_source_create_text(p_course text, p_assistant uuid, p_lesson_idx int, p_title text, p_content text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; v_title text := btrim(coalesce(p_title, '')); v_body text := btrim(coalesce(p_content, ''));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._ai_kb_check_scope(p_course, p_assistant, p_lesson_idx);
  if length(v_title) not between 1 and 200 or v_title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title is required (1..200 characters)' using errcode = '22023'; end if;
  if length(v_body) not between 20 and 200000 then raise exception 'invalid input: content must be 20..200000 characters' using errcode = '22023'; end if;
  insert into public.ai_knowledge_sources (course_id, assistant_id, lesson_idx, kind, title, body, char_count, created_by, updated_by)
  values (p_course, p_assistant, p_lesson_idx, 'text', v_title, v_body, length(v_body), uid, uid) returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'text', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'lesson_idx', s.lesson_idx, 'chars', length(v_body)), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_create_text(text, uuid, int, text, text) from public, anon, service_role;
grant execute on function public.ai_source_create_text(text, uuid, int, text, text) to authenticated;

create or replace function public.ai_source_create_qa(p_course text, p_assistant uuid, p_lesson_idx int, p_question text, p_answer text, p_title text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; v_q text := btrim(coalesce(p_question, '')); v_a text := btrim(coalesce(p_answer, ''));
        v_title text := coalesce(nullif(btrim(coalesce(p_title, '')), ''), left(regexp_replace(btrim(coalesce(p_question, '')), '\s+', ' ', 'g'), 200));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._ai_kb_check_scope(p_course, p_assistant, p_lesson_idx);
  if length(v_q) not between 3 and 2000 then raise exception 'invalid input: question must be 3..2000 characters' using errcode = '22023'; end if;
  if length(v_a) not between 1 and 20000 then raise exception 'invalid input: answer must be 1..20000 characters' using errcode = '22023'; end if;
  if length(v_title) not between 1 and 200 or v_title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title 1..200 characters' using errcode = '22023'; end if;
  insert into public.ai_knowledge_sources (course_id, assistant_id, lesson_idx, kind, title, question, answer, char_count, created_by, updated_by)
  values (p_course, p_assistant, p_lesson_idx, 'qa', v_title, v_q, v_a, length(v_q) + length(v_a), uid, uid) returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'qa', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'lesson_idx', s.lesson_idx), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_create_qa(text, uuid, int, text, text, text) from public, anon, service_role;
grant execute on function public.ai_source_create_qa(text, uuid, int, text, text, text) to authenticated;

-- Shared validation of an uploaded object in the ai-knowledge bucket: returns {size, mime}.
create or replace function public._ai_kb_check_object(p_course text, p_path text, p_file_name text, p_mime text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o record; v_ext text; v_size bigint; v_obj_mime text;
begin
  if p_path is null or p_path !~ '^[A-Za-z0-9_-]{1,64}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/file\.(pdf|docx|txt|md)$'
     or split_part(p_path, '/', 1) <> p_course then
    raise exception 'invalid input: storage path must be <course>/<uuid>/file.<pdf|docx|txt|md> of the same course' using errcode = '22023';
  end if;
  v_ext := substring(p_path from '\.([a-z]+)$');
  if p_mime is distinct from (case v_ext when 'pdf' then 'application/pdf' when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                                          when 'txt' then 'text/plain' when 'md' then 'text/markdown' end) then
    raise exception 'invalid input: file type does not match its extension (allowed: pdf, docx, txt, md)' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_file_name, ''))) not between 1 and 255 or p_file_name ~ '[\x01-\x1f\x7f/\\]' then raise exception 'invalid input: file name' using errcode = '22023'; end if;
  select so.metadata into o from storage.objects so where so.bucket_id = 'ai-knowledge' and so.name = p_path;
  if not found then raise exception 'invalid input: the uploaded file was not found in storage' using errcode = '22023'; end if;
  v_size := nullif(o.metadata ->> 'size', '')::bigint; v_obj_mime := o.metadata ->> 'mimetype';
  if v_size is null or v_size <= 0 then raise exception 'invalid input: the uploaded file is empty' using errcode = '22023'; end if;
  if v_size > 10485760 then raise exception 'invalid input: file larger than 10 MiB' using errcode = '22023'; end if;
  if v_obj_mime is not null and v_obj_mime <> p_mime then raise exception 'invalid input: stored file type does not match' using errcode = '22023'; end if;
  return jsonb_build_object('size', v_size, 'mime', p_mime);
end $$;
revoke execute on function public._ai_kb_check_object(text, text, text, text) from public, anon, authenticated, service_role;

create or replace function public.ai_source_register_file(p_course text, p_assistant uuid, p_lesson_idx int, p_title text, p_storage_path text,
  p_file_name text, p_mime text, p_size bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; o jsonb;
        v_title text := coalesce(nullif(btrim(coalesce(p_title, '')), ''), left(btrim(coalesce(p_file_name, '')), 200));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._ai_kb_check_scope(p_course, p_assistant, p_lesson_idx);
  if length(v_title) not between 1 and 200 or v_title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title 1..200 characters' using errcode = '22023'; end if;
  o := public._ai_kb_check_object(p_course, p_storage_path, p_file_name, p_mime);
  if p_size is not null and p_size <> (o ->> 'size')::bigint then raise exception 'invalid input: size does not match the uploaded file' using errcode = '22023'; end if;
  if exists (select 1 from public.ai_knowledge_sources where storage_bucket = 'ai-knowledge' and storage_path = p_storage_path) then
    raise exception 'invalid input: this file is already registered' using errcode = '23505';
  end if;
  insert into public.ai_knowledge_sources (course_id, assistant_id, lesson_idx, kind, title, storage_bucket, storage_path, file_name, mime, size_bytes, created_by, updated_by)
  values (p_course, p_assistant, p_lesson_idx, 'file', v_title, 'ai-knowledge', p_storage_path, btrim(p_file_name), p_mime, (o ->> 'size')::bigint, uid, uid)
  returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'file', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'lesson_idx', s.lesson_idx,
                       'file_name', s.file_name, 'mime', s.mime, 'size', s.size_bytes), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_register_file(text, uuid, int, text, text, text, text, bigint) from public, anon, service_role;
grant execute on function public.ai_source_register_file(text, uuid, int, text, text, text, text, bigint) to authenticated;

-- References an existing lesson file (bucket lesson-files) of the same course; the object is never copied or deleted here.
create or replace function public.ai_source_import_lesson_file(p_lesson_file_id uuid, p_assistant uuid default null, p_title text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); lf public.lesson_files; s public.ai_knowledge_sources; v_mime text; v_title text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into lf from public.lesson_files where id = p_lesson_file_id;
  if lf.id is null then raise exception 'lesson file not found' using errcode = 'P0002'; end if;
  perform public._ai_kb_check_scope(lf.unit, p_assistant, null);
  v_mime := case when lf.mime_type = 'application/pdf' or lf.file_name ~* '\.pdf$' then 'application/pdf'
                 when lf.mime_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' or lf.file_name ~* '\.docx$'
                   then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                 when lf.file_name ~* '\.(md|markdown)$' then 'text/markdown'
                 when lf.mime_type = 'text/plain' or lf.file_name ~* '\.txt$' then 'text/plain' end;
  if v_mime is null then raise exception 'invalid input: unsupported file type for the knowledge base (allowed: pdf, docx, txt, md)' using errcode = '22023'; end if;
  if lf.size_bytes > 10485760 then raise exception 'invalid input: file larger than 10 MiB' using errcode = '22023'; end if;
  if exists (select 1 from public.ai_knowledge_sources where lesson_file_id = lf.id and assistant_id is not distinct from p_assistant) then
    raise exception 'invalid input: this lesson file is already imported for the same assistant scope' using errcode = '23505';
  end if;
  v_title := coalesce(nullif(btrim(coalesce(p_title, '')), ''), left(lf.file_name, 200));
  if lf.lesson_idx is not null and not exists (select 1 from public.lesson_outline where course_id = lf.unit and lesson_idx = lf.lesson_idx) then
    lf.lesson_idx := null;
  end if;
  insert into public.ai_knowledge_sources (course_id, assistant_id, lesson_idx, kind, title, storage_bucket, storage_path, lesson_file_id, file_name, mime, size_bytes, created_by, updated_by)
  values (lf.unit, p_assistant, lf.lesson_idx, 'lesson_file', v_title, 'lesson-files', lf.storage_path, lf.id, left(lf.file_name, 255), v_mime, lf.size_bytes, uid, uid)
  returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'lesson_file', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'lesson_idx', s.lesson_idx, 'lesson_file_id', lf.id), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_import_lesson_file(uuid, uuid, text) from public, anon, service_role;
grant execute on function public.ai_source_import_lesson_file(uuid, uuid, text) to authenticated;

-- ============================================================ 8. admin RPCs: change
-- Approval only for an indexed source with chunks; withdrawing approval is always allowed.
create or replace function public.ai_source_set_approved(p_id uuid, p_approved boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; n public.ai_knowledge_sources;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_approved is null then raise exception 'invalid input: approved' using errcode = '22023'; end if;
  if p_note is not null and length(p_note) > 500 then raise exception 'invalid input: note <= 500 characters' using errcode = '22023'; end if;
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  if p_approved and (s.status <> 'indexed' or s.chunk_count < 1) then
    raise exception 'cannot approve: only an indexed source with content can be approved (status: %)', s.status using errcode = '22023';
  end if;
  update public.ai_knowledge_sources
     set approved = p_approved, approved_by = case when p_approved then uid end, approved_at = case when p_approved then now() end,
         approval_note = nullif(btrim(coalesce(p_note, '')), ''), updated_by = uid, updated_at = now()
   where id = p_id returning * into n;
  perform public._audit(case when p_approved then 'ai_source_approve' else 'ai_source_unapprove' end, 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('course_id', s.course_id, 'note', n.approval_note), jsonb_build_object('approved', s.approved), jsonb_build_object('approved', n.approved));
  return to_jsonb(n) - 'claim_token' - 'body';
end $$;
revoke execute on function public.ai_source_set_approved(uuid, boolean, text) from public, anon, service_role;
grant execute on function public.ai_source_set_approved(uuid, boolean, text) to authenticated;

-- p: {title?, lesson_idx?, assistant_id?}  (absent = unchanged; JSON null clears lesson / makes the source course-wide)
create or replace function public.ai_source_update_meta(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; n public.ai_knowledge_sources; k text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid input: object expected' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k <> all (array['title', 'lesson_idx', 'assistant_id']) then raise exception 'invalid input: field "%" is not allowed', left(k, 40) using errcode = '22023'; end if;
  end loop;
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  n := s;
  if p ? 'title' then n.title := btrim(coalesce(p ->> 'title', '')); end if;
  if p ? 'lesson_idx' then
    if jsonb_typeof(p -> 'lesson_idx') not in ('number', 'null') then raise exception 'invalid input: lesson_idx' using errcode = '22023'; end if;
    n.lesson_idx := (p ->> 'lesson_idx')::int;
  end if;
  if p ? 'assistant_id' then
    begin n.assistant_id := nullif(p ->> 'assistant_id', '')::uuid; exception when invalid_text_representation then raise exception 'invalid input: assistant_id' using errcode = '22023'; end;
  end if;
  if length(coalesce(n.title, '')) not between 1 and 200 or n.title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title 1..200 characters' using errcode = '22023'; end if;
  perform public._ai_kb_check_scope(s.course_id, n.assistant_id, n.lesson_idx);
  if n.title = s.title and n.lesson_idx is not distinct from s.lesson_idx and n.assistant_id is not distinct from s.assistant_id then return to_jsonb(s) - 'claim_token' - 'body'; end if;
  update public.ai_knowledge_sources set title = n.title, lesson_idx = n.lesson_idx, assistant_id = n.assistant_id, updated_by = uid, updated_at = now()
   where id = p_id returning * into n;   -- trigger ai_ks_propagate copies assistant/lecture to the chunks
  perform public._audit('ai_source_update', 'system', 'ai_source', s.id::text, n.title, jsonb_build_object('course_id', s.course_id),
    jsonb_build_object('title', s.title, 'lesson_idx', s.lesson_idx, 'assistant_id', s.assistant_id),
    jsonb_build_object('title', n.title, 'lesson_idx', n.lesson_idx, 'assistant_id', n.assistant_id));
  return to_jsonb(n) - 'claim_token' - 'body';
end $$;
revoke execute on function public.ai_source_update_meta(uuid, jsonb) from public, anon, service_role;
grant execute on function public.ai_source_update_meta(uuid, jsonb) to authenticated;

-- Marks a source for (re)processing; old chunks stay invisible to retrieval until the new index replaces them.
create or replace function public._ai_kb_mark_reprocess(s public.ai_knowledge_sources, p_uid uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.ai_knowledge_sources
     set status = case when s.status = 'indexed' then 'updating' else 'pending' end,
         error_code = null, error_message = null, claim_token = null, processing_started_at = null, updated_by = p_uid, updated_at = now()
   where id = s.id;
  delete from public.ai_knowledge_chunk_staging where source_id = s.id;
  perform public._ai_kb_queue(s.id, s.course_id, case when s.status = 'indexed' then 'reindex' else 'process' end, p_uid);
end $$;
revoke execute on function public._ai_kb_mark_reprocess(public.ai_knowledge_sources, uuid) from public, anon, authenticated, service_role;

create or replace function public.ai_source_request_reindex(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  if s.status = 'processing' and s.processing_started_at >= now() - interval '10 minutes' then
    raise exception 'already processing: wait for the current run to finish' using errcode = '55000';
  end if;
  if s.status in ('pending', 'updating') then return to_jsonb(s) - 'claim_token' - 'body'; end if;   -- already waiting
  perform public._ai_kb_mark_reprocess(s, uid);
  perform public._audit('ai_source_reindex', 'system', 'ai_source', s.id::text, s.title, jsonb_build_object('course_id', s.course_id, 'from_status', s.status), null, null);
  select * into s from public.ai_knowledge_sources where id = p_id;
  return to_jsonb(s) - 'claim_token' - 'body';
end $$;
revoke execute on function public.ai_source_request_reindex(uuid) from public, anon, service_role;
grant execute on function public.ai_source_request_reindex(uuid) to authenticated;

-- Replace the file of an uploaded (kind 'file') source: the old object is queued for deletion, the source is re-processed.
create or replace function public.ai_source_replace_file(p_id uuid, p_storage_path text, p_file_name text, p_mime text, p_size bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; o jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  if s.kind <> 'file' then raise exception 'invalid input: only uploaded files can be replaced (lesson files are managed in the course editor)' using errcode = '22023'; end if;
  if s.status = 'processing' and s.processing_started_at >= now() - interval '10 minutes' then raise exception 'already processing: wait for the current run to finish' using errcode = '55000'; end if;
  if p_storage_path = s.storage_path then raise exception 'invalid input: upload the new file under a new path' using errcode = '22023'; end if;
  o := public._ai_kb_check_object(s.course_id, p_storage_path, p_file_name, p_mime);
  if p_size is not null and p_size <> (o ->> 'size')::bigint then raise exception 'invalid input: size does not match the uploaded file' using errcode = '22023'; end if;
  if exists (select 1 from public.ai_knowledge_sources where storage_bucket = 'ai-knowledge' and storage_path = p_storage_path) then raise exception 'invalid input: this file is already registered' using errcode = '23505'; end if;
  perform public._ai_kb_queue(s.id, s.course_id, 'delete', uid, 'ai-knowledge', s.storage_path);
  update public.ai_knowledge_sources set storage_path = p_storage_path, file_name = btrim(p_file_name), mime = p_mime, size_bytes = (o ->> 'size')::bigint, page_count = null
   where id = p_id;
  perform public._ai_kb_mark_reprocess(s, uid);
  perform public._audit('ai_source_replace_file', 'system', 'ai_source', s.id::text, s.title, jsonb_build_object('course_id', s.course_id),
    jsonb_build_object('file_name', s.file_name, 'size', s.size_bytes, 'mime', s.mime), jsonb_build_object('file_name', btrim(p_file_name), 'size', (o ->> 'size')::bigint, 'mime', p_mime));
  select * into s from public.ai_knowledge_sources where id = p_id;
  return to_jsonb(s) - 'claim_token' - 'body';
end $$;
revoke execute on function public.ai_source_replace_file(uuid, text, text, text, bigint) from public, anon, service_role;
grant execute on function public.ai_source_replace_file(uuid, text, text, text, bigint) to authenticated;

-- Edit the content of a text (p: {content}) or Q&A (p: {question?, answer?}) source; it is then re-processed.
create or replace function public.ai_source_update_content(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; v_body text; v_q text; v_a text; k text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid input: object expected' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k <> all (array['content', 'question', 'answer']) then raise exception 'invalid input: field "%" is not allowed', left(k, 40) using errcode = '22023'; end if;
  end loop;
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  if s.status = 'processing' and s.processing_started_at >= now() - interval '10 minutes' then raise exception 'already processing: wait for the current run to finish' using errcode = '55000'; end if;
  if s.kind = 'text' then
    v_body := btrim(coalesce(p ->> 'content', s.body));
    if length(v_body) not between 20 and 200000 then raise exception 'invalid input: content must be 20..200000 characters' using errcode = '22023'; end if;
    if v_body = s.body then return to_jsonb(s) - 'claim_token'; end if;
    update public.ai_knowledge_sources set body = v_body, char_count = length(v_body) where id = p_id;
  elsif s.kind = 'qa' then
    v_q := btrim(coalesce(p ->> 'question', s.question)); v_a := btrim(coalesce(p ->> 'answer', s.answer));
    if length(v_q) not between 3 and 2000 then raise exception 'invalid input: question must be 3..2000 characters' using errcode = '22023'; end if;
    if length(v_a) not between 1 and 20000 then raise exception 'invalid input: answer must be 1..20000 characters' using errcode = '22023'; end if;
    if v_q = s.question and v_a = s.answer then return to_jsonb(s) - 'claim_token'; end if;
    update public.ai_knowledge_sources set question = v_q, answer = v_a, char_count = length(v_q) + length(v_a) where id = p_id;
  else
    raise exception 'invalid input: only text and Q&A sources have editable content' using errcode = '22023';
  end if;
  perform public._ai_kb_mark_reprocess(s, uid);
  perform public._audit('ai_source_update_content', 'system', 'ai_source', s.id::text, s.title, jsonb_build_object('course_id', s.course_id, 'kind', s.kind), null, null);
  select * into s from public.ai_knowledge_sources where id = p_id;
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_update_content(uuid, jsonb) from public, anon, service_role;
grant execute on function public.ai_source_update_content(uuid, jsonb) to authenticated;

-- Deletes the source and (cascade) all its chunks at once; an uploaded object is queued for storage cleanup.
-- Lesson files (kind lesson_file) are only referenced and are NEVER deleted here.
create or replace function public.ai_source_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; v_job uuid; v_chunks int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  select count(*) into v_chunks from public.ai_knowledge_chunks where source_id = p_id;
  delete from public.ai_knowledge_chunk_staging where source_id = p_id;
  delete from public.ai_knowledge_sources where id = p_id;          -- chunks cascade
  update public.ai_processing_jobs set status = 'failed', error = 'source deleted', finished_at = now()
   where source_id = p_id and action <> 'delete' and status in ('queued', 'running');
  if s.kind = 'file' then v_job := public._ai_kb_queue(s.id, s.course_id, 'delete', uid, 'ai-knowledge', s.storage_path); end if;
  perform public._audit('ai_source_delete', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('course_id', s.course_id, 'kind', s.kind, 'chunks_removed', v_chunks, 'storage_cleanup_job', v_job),
    to_jsonb(s) - 'claim_token' - 'body' - 'answer', null);
  return jsonb_build_object('ok', true, 'id', p_id, 'chunks_removed', v_chunks, 'cleanup_job', v_job);
end $$;
revoke execute on function public.ai_source_delete(uuid) from public, anon, service_role;
grant execute on function public.ai_source_delete(uuid) to authenticated;

-- ============================================================ 9. service-role RPCs (ai-process-source)
-- Non-secret runtime: provider state, embedding model, per-admin counters for rate limiting.
create or replace function public._ai_kb_runtime(p_actor uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('supported', c.supported, 'enabled', c.enabled, 'embedding_model', public._ai_kb_embed_model(),
           'embeds_last_minute', (select count(*) from public.ai_usage_logs u where u.kind = 'embed' and u.user_id = p_actor and u.created_at > now() - interval '1 minute'),
           'process_last_minute', (select count(*) from public.ai_system_logs l where l.source = 'ai-knowledge' and l.event = 'source_processing'
                                    and l.actor_id = p_actor and l.created_at > now() - interval '1 minute'))
    from public.ai_provider_configs c where c.provider = 'google';
$$;
revoke execute on function public._ai_kb_runtime(uuid) from public, anon, authenticated;
grant execute on function public._ai_kb_runtime(uuid) to service_role;

-- Atomic claim: pending|failed|updating (or processing older than 10 minutes) -> processing with a fresh claim token.
-- A concurrent second claim re-checks the row after the first commits and gets ok:false (no double processing).
create or replace function public._ai_source_claim(p_id uuid, p_actor uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.ai_knowledge_sources; tok uuid := gen_random_uuid(); v_job uuid; v_status text;
begin
  update public.ai_knowledge_sources
     set status = 'processing', claim_token = tok, processing_started_at = now(), error_code = null, error_message = null, updated_at = now()
   where id = p_id
     and (status in ('pending', 'failed', 'updating') or (status = 'processing' and processing_started_at < now() - interval '10 minutes'))
  returning * into s;
  if s.id is null then
    select status into v_status from public.ai_knowledge_sources where id = p_id;
    return jsonb_build_object('ok', false, 'error_code', case when v_status is null then 'not_found' when v_status = 'processing' then 'already_processing' else 'not_claimable' end,
                              'status', v_status);
  end if;
  delete from public.ai_knowledge_chunk_staging where source_id = p_id;   -- leftovers of an abandoned run
  update public.ai_processing_jobs set status = 'failed', error = 'superseded by a new run', finished_at = now()
   where source_id = p_id and action in ('process', 'reindex') and status = 'running';
  update public.ai_processing_jobs set status = 'running', started_at = now(), finished_at = null, error = null, attempts = attempts + 1
   where id = (select id from public.ai_processing_jobs where source_id = p_id and action in ('process', 'reindex') and status in ('queued', 'failed')
                order by created_at desc limit 1)
  returning id into v_job;
  if v_job is null then
    insert into public.ai_processing_jobs (source_id, course_id, action, status, attempts, started_at, created_by)
    values (p_id, s.course_id, 'process', 'running', 1, now(), p_actor) returning id into v_job;
  end if;
  perform public._ai_kb_log('info', 'source_processing', s.title, jsonb_build_object('source_id', s.id, 'kind', s.kind), s.assistant_id, s.course_id, p_actor);
  return jsonb_build_object('ok', true, 'claim_token', tok, 'job_id', v_job, 'id', s.id, 'kind', s.kind, 'title', s.title,
    'course_id', s.course_id, 'assistant_id', s.assistant_id, 'lesson_idx', s.lesson_idx, 'storage_bucket', s.storage_bucket,
    'storage_path', s.storage_path, 'file_name', s.file_name, 'mime', s.mime, 'size_bytes', s.size_bytes,
    'body', s.body, 'question', s.question, 'answer', s.answer, 'previous_hash', s.content_hash);
end $$;
revoke execute on function public._ai_source_claim(uuid, uuid) from public, anon, authenticated;
grant execute on function public._ai_source_claim(uuid, uuid) to service_role;

-- p_chunks: [{ordinal, page?, content, token_estimate?, embedding:[768 numbers]}]
create or replace function public._ai_source_stage_chunks(p_id uuid, p_token uuid, p_chunks jsonb)
returns int language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare n int;
begin
  if not exists (select 1 from public.ai_knowledge_sources where id = p_id and status = 'processing' and claim_token = p_token) then
    raise exception 'claim lost: the source is no longer processed by this run' using errcode = '55000';
  end if;
  if p_chunks is null or jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) > 200 then raise exception 'invalid input: chunks array (<= 200 per call)' using errcode = '22023'; end if;
  insert into public.ai_knowledge_chunk_staging (claim_token, source_id, ordinal, page, content, token_estimate, embedding)
  select p_token, p_id, (e ->> 'ordinal')::int, nullif(e ->> 'page', '')::int, e ->> 'content', coalesce((e ->> 'token_estimate')::int, 0),
         (e -> 'embedding')::text::extensions.vector(768)
    from jsonb_array_elements(p_chunks) e;
  select count(*) into n from public.ai_knowledge_chunk_staging where claim_token = p_token;
  if n > 600 then raise exception 'too many chunks (max 600 per source)' using errcode = '22023'; end if;
  return n;
end $$;
revoke execute on function public._ai_source_stage_chunks(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public._ai_source_stage_chunks(uuid, uuid, jsonb) to service_role;

-- One transaction: old chunks deleted, staged (+ p_chunks) inserted, source -> indexed. Approval is reset when the content
-- hash differs from the previously indexed content. Refused when the claim token no longer matches.
create or replace function public._ai_source_replace_chunks(p_id uuid, p_token uuid, p_chunks jsonb, p_page_count int, p_content_hash text,
  p_embedding_model text, p_char_count int default null)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s public.ai_knowledge_sources; n int; v_reset boolean;
begin
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found (deleted during processing)' using errcode = 'P0002'; end if;
  if s.status <> 'processing' or s.claim_token is distinct from p_token then raise exception 'claim lost: the source is no longer processed by this run' using errcode = '55000'; end if;
  if p_content_hash is null or p_content_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid input: content hash' using errcode = '22023'; end if;
  if p_embedding_model is null or p_embedding_model !~ '^[A-Za-z0-9._:-]{1,80}$' then raise exception 'invalid input: embedding model' using errcode = '22023'; end if;
  if p_page_count is not null and p_page_count not between 0 and 100000 then raise exception 'invalid input: page count' using errcode = '22023'; end if;
  if p_chunks is not null and jsonb_array_length(p_chunks) > 0 then perform public._ai_source_stage_chunks(p_id, p_token, p_chunks); end if;
  select count(*) into n from public.ai_knowledge_chunk_staging where claim_token = p_token;
  if n < 1 then raise exception 'no chunks to index' using errcode = '22023'; end if;
  if n > 600 then raise exception 'too many chunks (max 600 per source)' using errcode = '22023'; end if;
  delete from public.ai_knowledge_chunks where source_id = p_id;
  insert into public.ai_knowledge_chunks (source_id, course_id, ordinal, page, content, token_estimate, embedding, embedding_model)
  select p_id, s.course_id, st.ordinal, st.page, st.content, st.token_estimate, st.embedding, p_embedding_model
    from public.ai_knowledge_chunk_staging st where st.claim_token = p_token order by st.ordinal;
  delete from public.ai_knowledge_chunk_staging where claim_token = p_token;
  v_reset := s.content_hash is not null and s.content_hash <> p_content_hash and s.approved;
  update public.ai_knowledge_sources
     set status = 'indexed', chunk_count = n, page_count = p_page_count, char_count = coalesce(p_char_count, char_count),
         content_hash = p_content_hash, embedding_model = p_embedding_model, indexed_at = now(), claim_token = null, processing_started_at = null,
         error_code = null, error_message = null,
         approved = case when s.content_hash is distinct from p_content_hash then false else approved end,
         approved_by = case when s.content_hash is distinct from p_content_hash then null else approved_by end,
         approved_at = case when s.content_hash is distinct from p_content_hash then null else approved_at end,
         approval_note = case when v_reset then 'approval reset: content changed' when s.content_hash is distinct from p_content_hash then null else approval_note end,
         updated_at = now()
   where id = p_id;
  update public.ai_processing_jobs set status = 'done', error = null, finished_at = now()
   where source_id = p_id and action in ('process', 'reindex') and status = 'running';
  perform public._ai_kb_log(case when v_reset then 'warn' else 'info' end, 'source_indexed', s.title,
    jsonb_build_object('source_id', s.id, 'chunks', n, 'pages', p_page_count, 'approval_reset', v_reset, 'model', p_embedding_model), s.assistant_id, s.course_id, null);
  return jsonb_build_object('ok', true, 'chunk_count', n, 'approval_reset', v_reset, 'hash_changed', s.content_hash is distinct from p_content_hash);
end $$;
revoke execute on function public._ai_source_replace_chunks(uuid, uuid, jsonb, int, text, text, int) from public, anon, authenticated;
grant execute on function public._ai_source_replace_chunks(uuid, uuid, jsonb, int, text, text, int) to service_role;

-- Stores a sanitized failure; old chunks of an updating source are left in place but are never retrieved (status <> indexed).
create or replace function public._ai_source_fail(p_id uuid, p_token uuid, p_code text, p_message text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.ai_knowledge_sources; v_code text := case when p_code ~ '^[a-z][a-z0-9_]{1,39}$' then p_code else 'processing_failed' end;
        v_msg text := left(nullif(public._ai_sanitize_text(p_message), ''), 300);
begin
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null or s.status <> 'processing' or s.claim_token is distinct from p_token then return false; end if;
  update public.ai_knowledge_sources set status = 'failed', error_code = v_code, error_message = v_msg, claim_token = null, processing_started_at = null, updated_at = now()
   where id = p_id;
  delete from public.ai_knowledge_chunk_staging where source_id = p_id;
  update public.ai_processing_jobs set status = 'failed', error = left(v_code || coalesce(': ' || v_msg, ''), 300), finished_at = now()
   where source_id = p_id and action in ('process', 'reindex') and status = 'running';
  perform public._ai_kb_log('warn', 'source_failed', coalesce(v_msg, v_code), jsonb_build_object('source_id', s.id, 'error_code', v_code), s.assistant_id, s.course_id, null);
  return true;
end $$;
revoke execute on function public._ai_source_fail(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public._ai_source_fail(uuid, uuid, text, text) to service_role;

-- Storage cleanup: claims up to p_limit delete jobs (skip locked). Paths still referenced by a source are skipped (done).
create or replace function public._ai_cleanup_claim(p_limit int default 20)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  with c as (
    select id from public.ai_processing_jobs
     where action = 'delete' and storage_bucket = 'ai-knowledge'
       and (status = 'queued' or (status = 'running' and started_at < now() - interval '10 minutes') or (status = 'failed' and attempts < 5))
     order by created_at limit least(greatest(coalesce(p_limit, 20), 1), 100) for update skip locked),
  u as (update public.ai_processing_jobs j set status = 'running', started_at = now(), attempts = attempts + 1 from c where j.id = c.id
        returning j.id, j.storage_bucket, j.storage_path)
  select coalesce(jsonb_agg(jsonb_build_object('job_id', u.id, 'bucket', u.storage_bucket, 'path', u.storage_path,
           'referenced', exists (select 1 from public.ai_knowledge_sources s where s.storage_bucket = u.storage_bucket and s.storage_path = u.storage_path))), '[]'::jsonb)
    into r from u;
  return r;
end $$;
revoke execute on function public._ai_cleanup_claim(int) from public, anon, authenticated;
grant execute on function public._ai_cleanup_claim(int) to service_role;

create or replace function public._ai_cleanup_done(p_job uuid, p_ok boolean, p_error text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.ai_processing_jobs set status = case when p_ok then 'done' else 'failed' end,
         error = case when p_ok then null else left(nullif(public._ai_sanitize_text(p_error), ''), 300) end, finished_at = now()
   where id = p_job and action = 'delete' and status = 'running';
end $$;
revoke execute on function public._ai_cleanup_done(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public._ai_cleanup_done(uuid, boolean, text) to service_role;

-- ISOLATED retrieval. The course comes from ai_assistants (never from the caller); p_course, when given, must agree or the
-- call is rejected. Only chunks of approved + indexed sources of that course, assistant-specific or course-wide, are ranked.
-- Hybrid score = reciprocal rank fusion of vector (cosine) rank and lexical ('simple' tsquery OR of normalized terms) rank.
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
           'file_name', s.file_name, 'page', c.page, 'lesson_idx', c.lesson_idx, 'lecture_title', lo.title,
           'scope', case when c.assistant_id is null then 'course' else 'assistant' end, 'content', c.content,
           'score', round(f.score::numeric, 6), 'vector_rank', f.vrk, 'lexical_rank', f.lrk,
           'similarity', round((1 - cd.dist)::numeric, 4)) order by f.score desc, coalesce(f.vrk, 1000)) filter (where c.id is not null), '[]'::jsonb)
    into v_eligible, r
    from (select 1) one
    left join fused f on true
    left join public.ai_knowledge_chunks c on c.id = f.id
    left join cand cd on cd.id = f.id
    left join public.ai_knowledge_sources s on s.id = c.source_id
    left join public.lesson_outline lo on lo.course_id = c.course_id and lo.lesson_idx = c.lesson_idx;

  select count(*) into v_other from public.ai_knowledge_chunks c join public.ai_knowledge_sources s on s.id = c.source_id
   where c.course_id = v_course and (c.assistant_id = p_assistant_id or c.assistant_id is null) and s.approved and s.status = 'indexed'
     and p_embedding_model is not null and c.embedding_model <> p_embedding_model;
  return jsonb_build_object('course_id', v_course, 'results', r, 'eligible_chunks', v_eligible, 'other_model_chunks', v_other,
                            'lexical_terms', v_nterms);
end $$;
revoke execute on function public._ai_retrieve(uuid, extensions.vector, text, int, text, text) from public, anon, authenticated;
grant execute on function public._ai_retrieve(uuid, extensions.vector, text, int, text, text) to service_role;

-- ============================================================ 10. phase-1 functions extended (same signatures)
-- _ai_log_usage: + optional tokens_estimated (true when token counts are estimated, e.g. embeddings).
create or replace function public._ai_log_usage(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_at timestamptz := now(); v_provider text := p ->> 'provider'; v_model text := p ->> 'model';
  v_in int; v_out int; pr public.ai_model_prices; v_cost numeric; v_id bigint; v_course text; v_asst uuid; v_err text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'object expected' using errcode = '22023'; end if;
  v_in := case when jsonb_typeof(p -> 'input_tokens') = 'number' then greatest(0, (p ->> 'input_tokens')::numeric)::int end;
  v_out := case when jsonb_typeof(p -> 'output_tokens') = 'number' then greatest(0, (p ->> 'output_tokens')::numeric)::int end;
  v_asst := case when (p ->> 'assistant_id') ~ '^[0-9a-f-]{36}$' then (p ->> 'assistant_id')::uuid end;
  if v_asst is not null and not exists (select 1 from public.ai_assistants where id = v_asst) then v_asst := null; end if;
  v_course := p ->> 'course_id';
  if v_course is not null and not exists (select 1 from public.courses where id = v_course) then v_course := null; end if;
  if v_course is null and v_asst is not null then select course_id into v_course from public.ai_assistants where id = v_asst; end if;
  v_err := case when (p ->> 'error_code') ~ '^[a-z][a-z0-9_]{1,39}$' then p ->> 'error_code' end;
  if v_in is not null or v_out is not null then
    select * into pr from public.ai_model_prices m
     where m.provider = v_provider and m.model = v_model and m.effective_from <= v_at
     order by m.effective_from desc limit 1;
    if pr.id is not null then
      v_cost := round(coalesce(v_in, 0) * pr.input_per_million / 1000000.0 + coalesce(v_out, 0) * pr.output_per_million / 1000000.0, 8);
    end if;
  end if;
  insert into public.ai_usage_logs (created_at, assistant_id, course_id, user_id, provider, model, kind, ok, input_tokens, output_tokens,
                                    latency_ms, error_code, price_id, cost, currency, tokens_estimated)
  values (v_at, v_asst, v_course, case when (p ->> 'user_id') ~ '^[0-9a-f-]{36}$' then (p ->> 'user_id')::uuid end,
          v_provider, v_model, p ->> 'kind', coalesce((p ->> 'ok')::boolean, false), v_in, v_out,
          case when jsonb_typeof(p -> 'latency_ms') = 'number' then least(600000, greatest(0, (p ->> 'latency_ms')::numeric))::int end,
          v_err, pr.id, v_cost, case when pr.id is not null then pr.currency end,
          case when jsonb_typeof(p -> 'tokens_estimated') = 'boolean' then (p ->> 'tokens_estimated')::boolean else false end)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'cost', v_cost, 'currency', pr.currency, 'priced', v_cost is not null);
end $$;
revoke execute on function public._ai_log_usage(jsonb) from public, anon, authenticated;
grant execute on function public._ai_log_usage(jsonb) to service_role;

-- ai_overview_stats: knowledge_sources and its breakdown are now real; conversations/questions/unanswered move to phase 3.
create or replace function public.ai_overview_stats(p_from timestamptz default null, p_to timestamptz default null, p_tz text default 'UTC')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_to timestamptz := coalesce(p_to, now()); v_from timestamptz := coalesce(p_from, coalesce(p_to, now()) - interval '30 days');
  v_tz text := 'UTC'; r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_from >= v_to then raise exception 'invalid range: from must be before to' using errcode = '22023'; end if;
  if v_to - v_from > interval '400 days' then raise exception 'invalid range: at most 400 days' using errcode = '22023'; end if;
  if p_tz is not null and exists (select 1 from pg_timezone_names where name = p_tz) then v_tz := p_tz; end if;
  with u as (select * from public.ai_usage_logs where created_at >= v_from and created_at < v_to)
  select jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to, 'tz', v_tz),
    'assistants', (select jsonb_build_object('total', count(*), 'active', count(*) filter (where status = 'active'),
                     'paused', count(*) filter (where status = 'paused'), 'draft', count(*) filter (where status = 'draft'),
                     'courses_linked', count(distinct course_id)) from public.ai_assistants),
    'courses_total', (select count(*) from public.courses where archived_at is null),
    'usage', (select jsonb_build_object('requests', count(*), 'ok', count(*) filter (where ok), 'failed', count(*) filter (where not ok),
                 'by_kind', jsonb_build_object('test', count(*) filter (where kind = 'test'), 'chat', count(*) filter (where kind = 'chat'),
                                               'embed', count(*) filter (where kind = 'embed'), 'admin', count(*) filter (where kind = 'admin')),
                 'input_tokens', coalesce(sum(input_tokens), 0), 'output_tokens', coalesce(sum(output_tokens), 0),
                 'estimated_token_requests', count(*) filter (where tokens_estimated),
                 'avg_latency_ms', round(avg(latency_ms) filter (where ok))) from u),
    'cost', (select jsonb_build_object('currency', 'USD', 'priced_total', coalesce(sum(cost), 0),
                 'priced_requests', count(*) filter (where cost is not null),
                 'unpriced_requests', count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0),
                 'unpriced_tokens', coalesce(sum(coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) filter (where cost is null), 0),
                 'prices_defined', (select count(*) from public.ai_model_prices)) from u),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day::date,'requests', coalesce(x.requests, 0), 'ok', coalesce(x.ok, 0),
                 'failed', coalesce(x.failed, 0), 'input_tokens', coalesce(x.tin, 0), 'output_tokens', coalesce(x.tout, 0),
                 'cost', coalesce(x.cost, 0), 'unpriced', coalesce(x.unpriced, 0)) order by d.day), '[]'::jsonb)
              from generate_series((v_from at time zone v_tz)::date, ((v_to - interval '1 microsecond') at time zone v_tz)::date, interval '1 day') d(day)
              left join (select (created_at at time zone v_tz)::date as day, count(*) requests, count(*) filter (where ok) ok,
                                count(*) filter (where not ok) failed, sum(input_tokens) tin, sum(output_tokens) tout, sum(cost) cost,
                                count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0) unpriced
                           from u group by 1) x on x.day = d.day::date),
    'by_course', (select coalesce(jsonb_agg(jsonb_build_object('course_id', y.course_id, 'title_ar', c.title_ar, 'title_en', c.title_en,
                     'requests', y.requests, 'input_tokens', y.tin, 'output_tokens', y.tout, 'cost', y.cost, 'unpriced', y.unpriced)
                     order by y.cost desc nulls last, y.requests desc), '[]'::jsonb)
                  from (select course_id, count(*) requests, coalesce(sum(input_tokens), 0) tin, coalesce(sum(output_tokens), 0) tout,
                               coalesce(sum(cost), 0) cost,
                               count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0) unpriced
                          from u where course_id is not null group by course_id) y
                  left join public.courses c on c.id = y.course_id),
    'unattributed', (select jsonb_build_object('requests', count(*), 'input_tokens', coalesce(sum(input_tokens), 0),
                        'output_tokens', coalesce(sum(output_tokens), 0), 'cost', coalesce(sum(cost), 0)) from u where course_id is null),
    -- knowledge base (phase 2): current totals, not limited to the period
    'knowledge_sources', (select count(*) from public.ai_knowledge_sources),
    'knowledge', (select jsonb_build_object('total', count(*), 'indexed', count(*) filter (where status = 'indexed'),
                     'failed', count(*) filter (where status = 'failed'),
                     'processing', count(*) filter (where status in ('pending', 'processing', 'updating')),
                     'approved', count(*) filter (where approved), 'searchable', count(*) filter (where approved and status = 'indexed'),
                     'chunks', coalesce(sum(chunk_count), 0)) from public.ai_knowledge_sources),
    -- Fields that need later phases: NULL (never zero) + the phase that brings them.
    'conversations', null, 'questions', null, 'unanswered', null, 'satisfaction', null,
    'not_available', jsonb_build_object('conversations', 3, 'questions', 3, 'unanswered', 3, 'satisfaction', 3),
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('provider', provider, 'display_name', display_name, 'enabled', enabled,
                     'supported', supported, 'last_test_at', last_test_at, 'last_test_ok', last_test_ok) order by provider), '[]'::jsonb)
                  from public.ai_provider_configs),
    'generated_at', now()
  ) into r;
  return r;
end $$;
revoke execute on function public.ai_overview_stats(timestamptz, timestamptz, text) from public, anon, service_role;
grant execute on function public.ai_overview_stats(timestamptz, timestamptz, text) to authenticated;

-- ai_assistants_list: knowledge_sources = sources usable by the assistant (its own + course-wide); knowledge_ready = approved+indexed.
create or replace function public.ai_assistants_list()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg((to_jsonb(a) - 'instructions') || jsonb_build_object(
             'instructions_len', length(coalesce(a.instructions, '')),
             'course_title_ar', c.title_ar, 'course_title_en', c.title_en, 'course_archived', c.archived_at is not null,
             'provider_name', pc.display_name, 'provider_enabled', pc.enabled, 'provider_supported', pc.supported,
             'usage_30d', (select jsonb_build_object('requests', count(*), 'failed', count(*) filter (where not ok),
                              'tokens', coalesce(sum(coalesce(input_tokens, 0) + coalesce(output_tokens, 0)), 0),
                              'cost', coalesce(sum(cost), 0),
                              'unpriced', count(*) filter (where cost is null and (coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) > 0))
                             from public.ai_usage_logs u where u.assistant_id = a.id and u.created_at > now() - interval '30 days'),
             'last_used_at', (select max(created_at) from public.ai_usage_logs u where u.assistant_id = a.id),
             'conversations', null,
             'knowledge_sources', (select count(*) from public.ai_knowledge_sources k where k.course_id = a.course_id and (k.assistant_id = a.id or k.assistant_id is null)),
             'knowledge_own', (select count(*) from public.ai_knowledge_sources k where k.assistant_id = a.id),
             'knowledge_ready', (select count(*) from public.ai_knowledge_sources k where k.course_id = a.course_id and (k.assistant_id = a.id or k.assistant_id is null)
                                   and k.approved and k.status = 'indexed'))
           order by a.updated_at desc)
      from public.ai_assistants a
      join public.courses c on c.id = a.course_id
      join public.ai_provider_configs pc on pc.provider = a.provider), '[]'::jsonb);
end $$;
revoke execute on function public.ai_assistants_list() from public, anon, service_role;
grant execute on function public.ai_assistants_list() to authenticated;

-- ==================================================================== PART 2: 20261202150100_ai_knowledge_lectures.sql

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
