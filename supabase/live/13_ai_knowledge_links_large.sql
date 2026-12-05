-- Snapshot of phase 2b (links, 50 MiB, resumable batches) as applied live 2026-12-03.
-- Concatenation of migrations 20261203100000_ai_knowledge_links_large, 20261203100100_ai_sources_list_cursor_fix, 20261203100200_ai_jobs_created_clock.

-- ===== migrations/20261203100000_ai_knowledge_links_large.sql
-- AI Assistant Management, phase 2b (database): LINK sources (kind 'url'), 50 MiB uploads, RESUMABLE batched processing,
-- per-source / per-admin-per-day embedding budgets and an admin-managed knowledge settings row (domain allow-list, limits).
--
-- * Bucket ai-knowledge: file_size_limit 10 MiB -> 50 MiB (52428800). The project is on the Free plan, whose GLOBAL storage
--   upload limit cannot exceed 50 MB, so 50 MiB is also the highest value that can work. Mime allow-list unchanged.
--   Size validation in _ai_kb_check_object / ai_source_import_lesson_file / ai_kb_course_material / the size_bytes CHECK
--   follows (50 MiB ok, 50 MiB + 1 byte rejected).
-- * ai_knowledge_sources: kind 'url' (+ url, final_url, fetched_at, http_status, page_title). A url source keeps the fetched
--   content as a snapshot object in ai-knowledge (<course>/<source>/url-<8 hex>.<txt|md|pdf>; HTML is stored as extracted
--   text), written only by the ai-process-source worker (service role) through _ai_source_set_fetch. Refresh = re-index:
--   the page is fetched again; approval is reset only when the content hash changes (same rule as files).
--   chunk caps 600 -> 5000 (sources.chunk_count, chunks/staging ordinal).
-- * ai_processing_jobs: resumable job state: claim_token, cursor (jsonb, <= 64 KB), seq (compare-and-set), lease_id /
--   lease_until (one batch at a time), heartbeat_at, batch_attempts, pages_done/total, chunks_done, phase, est_* and
--   tokens_used. Batches stage chunks (idempotent upsert keyed by claim token + ordinal) and advance the cursor; only the
--   final batch swaps staging -> ai_knowledge_chunks atomically (_ai_source_finish), so a partial index is NEVER
--   retrievable. Failure keeps cursor + staging for transient codes (retry resumes); other codes reset them.
-- * ai_kb_settings (single row; RLS on, no grants): url_allowed_domains (empty = any public site),
--   daily_embed_tokens_per_admin, max_tokens_per_source, max_pages (<= 1500), max_chunks (<= 5000).
--
-- New admin RPCs (EXECUTE authenticated, is_admin() inside, audited section 'system'): ai_source_create_url,
--   ai_source_cancel_processing, ai_kb_settings_get, ai_kb_settings_save. Re-created: ai_sources_list (+ p_usable_by: the
--   sources an assistant can use = its own + course-wide; old signature dropped), ai_source_get, ai_source_delete,
--   ai_kb_course_material, ai_source_import_lesson_file, _ai_kb_check_object (same signatures).
-- New service-role RPCs: _ai_job_lease, _ai_job_advance, _ai_job_release, _ai_source_set_fetch, _ai_source_finish,
--   _ai_job_set_estimate. Re-created (same signatures): _ai_kb_runtime (+ embed_tokens_24h, cfg), _ai_source_claim (resume
--   from cursor), _ai_source_stage_chunks (upsert, cap 5000), _ai_source_replace_chunks (cap 5000), _ai_source_fail
--   (keeps resumable state). Internal (no EXECUTE): _ai_kb_cfg, _ai_kb_check_url, _ai_kb_swap, _ai_kb_job_json.
--
-- Rollback (run as postgres; deletes url sources):
--   delete from public.ai_knowledge_sources where kind = 'url';
--   drop function if exists public.ai_source_create_url(text, uuid, text, int, text, text);
--   drop function if exists public.ai_source_cancel_processing(uuid);
--   drop function if exists public.ai_kb_settings_get(); drop function if exists public.ai_kb_settings_save(jsonb);
--   drop function if exists public._ai_job_lease(uuid, int); drop function if exists public._ai_job_advance(uuid, uuid, int, jsonb, jsonb);
--   drop function if exists public._ai_job_release(uuid, uuid, text); drop function if exists public._ai_source_set_fetch(uuid, uuid, jsonb);
--   drop function if exists public._ai_source_finish(uuid, uuid, int, int, int, text, text, int);
--   drop function if exists public._ai_job_set_estimate(uuid, jsonb); drop function if exists public._ai_kb_swap(uuid, uuid, int, int, text, text, int);
--   drop function if exists public._ai_kb_check_url(text, text[]); drop function if exists public._ai_kb_cfg();
--   drop function if exists public._ai_kb_job_json(public.ai_processing_jobs);
--   drop function if exists public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text, uuid);
--   drop table if exists public.ai_kb_settings;
--   then re-run, from 20261202150100_ai_knowledge_lectures.sql: ai_sources_list, ai_source_get, ai_kb_course_material,
--   ai_source_import_lesson_file; from 20261202150000_ai_knowledge.sql: _ai_kb_check_object, ai_source_delete, _ai_kb_runtime,
--   _ai_source_claim, _ai_source_stage_chunks, _ai_source_replace_chunks, _ai_source_fail; then:
--   alter table public.ai_processing_jobs drop column if exists claim_token, drop column if exists cursor, drop column if exists seq,
--     drop column if exists lease_id, drop column if exists lease_until, drop column if exists heartbeat_at,
--     drop column if exists batch_attempts, drop column if exists pages_done, drop column if exists pages_total,
--     drop column if exists chunks_done, drop column if exists phase, drop column if exists est_pages,
--     drop column if exists est_chunks, drop column if exists est_tokens, drop column if exists tokens_used;
--   (shrink chunk caps / size check / kind+shape checks back to the 20261202150000 definitions, drop url columns)
--   update storage.buckets set file_size_limit = 10485760 where id = 'ai-knowledge';

-- ============================================================ 1. bucket: 50 MiB
update storage.buckets set file_size_limit = 52428800 where id = 'ai-knowledge';

-- ============================================================ 2. settings row
create table if not exists public.ai_kb_settings (
  id boolean primary key default true check (id),
  url_allowed_domains text[] not null default '{}' check (cardinality(url_allowed_domains) <= 50),
  daily_embed_tokens_per_admin int not null default 3000000 check (daily_embed_tokens_per_admin between 10000 and 100000000),
  max_tokens_per_source int not null default 2000000 check (max_tokens_per_source between 10000 and 20000000),
  max_pages int not null default 1500 check (max_pages between 1 and 1500),
  max_chunks int not null default 5000 check (max_chunks between 1 and 5000),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.ai_kb_settings (id) values (true) on conflict (id) do nothing;
alter table public.ai_kb_settings enable row level security;          -- no policy, no grants: RPC only
revoke all on public.ai_kb_settings from public, anon, authenticated, service_role;

-- ============================================================ 3. sources / chunks / jobs
alter table public.ai_knowledge_sources add column if not exists url text check (url is null or (length(url) between 10 and 2048 and url ~* '^https?://'));
alter table public.ai_knowledge_sources add column if not exists final_url text check (final_url is null or (length(final_url) between 10 and 2048 and final_url ~* '^https?://'));
alter table public.ai_knowledge_sources add column if not exists fetched_at timestamptz;
alter table public.ai_knowledge_sources add column if not exists http_status int check (http_status is null or http_status between 100 and 599);
alter table public.ai_knowledge_sources add column if not exists page_title text check (page_title is null or length(page_title) <= 200);
alter table public.ai_knowledge_sources drop constraint if exists ai_knowledge_sources_kind_check;
alter table public.ai_knowledge_sources add constraint ai_knowledge_sources_kind_check check (kind in ('file', 'text', 'qa', 'lesson_file', 'url'));
alter table public.ai_knowledge_sources drop constraint if exists ai_knowledge_sources_shape;
alter table public.ai_knowledge_sources add constraint ai_knowledge_sources_shape check (
     (kind = 'file' and storage_bucket = 'ai-knowledge' and storage_path is not null and file_name is not null and mime is not null and body is null and question is null and url is null)
  or (kind = 'lesson_file' and storage_bucket = 'lesson-files' and storage_path is not null and file_name is not null and mime is not null and body is null and question is null and url is null)
  or (kind = 'text' and body is not null and storage_path is null and question is null and answer is null and url is null)
  or (kind = 'qa' and question is not null and answer is not null and storage_path is null and body is null and url is null)
  or (kind = 'url' and url is not null and body is null and question is null and answer is null
      and (storage_path is null or (storage_bucket = 'ai-knowledge' and mime is not null))));
alter table public.ai_knowledge_sources drop constraint if exists ai_knowledge_sources_size_bytes_check;
alter table public.ai_knowledge_sources add constraint ai_knowledge_sources_size_bytes_check check (size_bytes is null or size_bytes between 0 and 52428800);
alter table public.ai_knowledge_sources drop constraint if exists ai_knowledge_sources_chunk_count_check;
alter table public.ai_knowledge_sources add constraint ai_knowledge_sources_chunk_count_check check (chunk_count between 0 and 5000);
create index if not exists ai_knowledge_sources_url_idx on public.ai_knowledge_sources (course_id, url) where kind = 'url';

alter table public.ai_knowledge_chunks drop constraint if exists ai_knowledge_chunks_ordinal_check;
alter table public.ai_knowledge_chunks add constraint ai_knowledge_chunks_ordinal_check check (ordinal between 0 and 4999);
alter table public.ai_knowledge_chunk_staging drop constraint if exists ai_knowledge_chunk_staging_ordinal_check;
alter table public.ai_knowledge_chunk_staging add constraint ai_knowledge_chunk_staging_ordinal_check check (ordinal between 0 and 4999);

alter table public.ai_processing_jobs
  add column if not exists claim_token uuid,
  add column if not exists cursor jsonb check (cursor is null or (jsonb_typeof(cursor) = 'object' and pg_column_size(cursor) <= 65536)),
  add column if not exists seq int not null default 0 check (seq between 0 and 100000),
  add column if not exists lease_id uuid,
  add column if not exists lease_until timestamptz,
  add column if not exists heartbeat_at timestamptz,
  add column if not exists batch_attempts int not null default 0 check (batch_attempts between 0 and 1000),
  add column if not exists pages_done int check (pages_done is null or pages_done between 0 and 100000),
  add column if not exists pages_total int check (pages_total is null or pages_total between 0 and 100000),
  add column if not exists chunks_done int check (chunks_done is null or chunks_done between 0 and 100000),
  add column if not exists phase text check (phase is null or phase in ('fetch', 'extract', 'embed', 'finish')),
  add column if not exists est_pages int check (est_pages is null or est_pages between 0 and 100000),
  add column if not exists est_chunks int check (est_chunks is null or est_chunks between 0 and 10000000),
  add column if not exists est_tokens bigint check (est_tokens is null or est_tokens between 0 and 10000000000),
  add column if not exists tokens_used bigint not null default 0 check (tokens_used >= 0);

-- ============================================================ 4. internal helpers
create or replace function public._ai_kb_cfg()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('url_allowed_domains', to_jsonb(s.url_allowed_domains),
                    'daily_embed_tokens_per_admin', s.daily_embed_tokens_per_admin, 'max_tokens_per_source', s.max_tokens_per_source,
                    'max_pages', s.max_pages, 'max_chunks', s.max_chunks, 'updated_at', s.updated_at)
                     from public.ai_kb_settings s where s.id),
                  jsonb_build_object('url_allowed_domains', '[]'::jsonb, 'daily_embed_tokens_per_admin', 3000000, 'max_tokens_per_source', 2000000,
                    'max_pages', 1500, 'max_chunks', 5000, 'updated_at', null));
$$;
revoke execute on function public._ai_kb_cfg() from public, anon, authenticated, service_role;

-- Best-effort URL validation in SQL (the worker re-validates every hop with DNS resolution): http/https, no credentials,
-- no spaces/control characters, <= 2048, port 80/443 only, no private/loopback/link-local/reserved IP literal, no local host
-- names, optional domain allow-list. Returns the trimmed URL.
create or replace function public._ai_kb_check_url(p_url text, p_allow text[])
returns text language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare u text := btrim(coalesce(p_url, '')); auth text; host text; port text; ip inet;
begin
  if length(u) not between 10 and 2048 then raise exception 'invalid input: link must be 10..2048 characters' using errcode = '22023'; end if;
  if u ~ '[\x00-\x20\x7f]' then raise exception 'invalid input: the link contains spaces or control characters' using errcode = '22023'; end if;
  if u !~* '^https?://' then raise exception 'invalid input: only http:// and https:// links are allowed' using errcode = '22023'; end if;
  auth := substring(u from '^[A-Za-z]+://([^/?#]*)');
  if auth is null or auth = '' then raise exception 'invalid input: the link has no host' using errcode = '22023'; end if;
  if strpos(auth, '@') > 0 then raise exception 'invalid input: links with a user name or password are not allowed' using errcode = '22023'; end if;
  if auth ~ '^\[' then
    host := substring(auth from '^\[([^\]]+)\]'); port := substring(auth from '^\[[^\]]+\]:(.*)$');
  else
    host := split_part(auth, ':', 1); port := nullif(substring(auth from ':(.*)$'), '');
  end if;
  host := lower(rtrim(coalesce(host, ''), '.'));
  if port is not null and port not in ('80', '443') then raise exception 'invalid input: only the standard ports 80 and 443 are allowed' using errcode = '22023'; end if;
  if host = '' then raise exception 'invalid input: the link has no host' using errcode = '22023'; end if;
  if host ~ '^[0-9a-fx.:]+$' and (host ~ ':' or host ~ '^[0-9x.]+$') then
    begin ip := host::inet; exception when others then raise exception 'invalid input: unsupported numeric host (use the normal dotted address or a host name)' using errcode = '22023'; end;
    if ip << '0.0.0.0/8' or ip << '10.0.0.0/8' or ip << '100.64.0.0/10' or ip << '127.0.0.0/8' or ip << '169.254.0.0/16' or ip << '172.16.0.0/12'
       or ip << '192.0.0.0/24' or ip << '192.0.2.0/24' or ip << '192.88.99.0/24' or ip << '192.168.0.0/16' or ip << '198.18.0.0/15'
       or ip << '198.51.100.0/24' or ip << '203.0.113.0/24' or ip << '224.0.0.0/3'
       or ip <<= '::/96' or ip << '::ffff:0:0/96' or ip << '64:ff9b::/96' or ip << '100::/64' or ip << '2001::/23' or ip << '2001:db8::/32'
       or ip << '2002::/16' or ip << 'fc00::/7' or ip << 'fe80::/10' or ip << 'fec0::/10' or ip << 'ff00::/8' then
      raise exception 'invalid input: private, local or reserved addresses are not allowed' using errcode = '22023';
    end if;
  else
    if host !~ '^[a-z0-9.-]+$' or strpos(host, '.') = 0 or length(host) > 253 then raise exception 'invalid input: invalid host name' using errcode = '22023'; end if;
    if host ~ '(^|\.)(localhost|local|internal|intranet|corp|lan|home|home\.arpa|localdomain|test|invalid|example|onion)$' then
      raise exception 'invalid input: local or internal host names are not allowed' using errcode = '22023';
    end if;
  end if;
  if cardinality(coalesce(p_allow, '{}')) > 0 and not exists (select 1 from unnest(p_allow) d where host = lower(d) or host like '%.' || lower(d)) then
    raise exception 'invalid input: this site is not in the allowed domain list (AI Settings)' using errcode = '22023';
  end if;
  return u;
end $$;
revoke execute on function public._ai_kb_check_url(text, text[]) from public, anon, authenticated, service_role;

-- 50 MiB (was 10 MiB)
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
  if v_size > 52428800 then raise exception 'invalid input: file larger than 50 MiB' using errcode = '22023'; end if;
  if v_obj_mime is not null and v_obj_mime <> p_mime then raise exception 'invalid input: stored file type does not match' using errcode = '22023'; end if;
  return jsonb_build_object('size', v_size, 'mime', p_mime);
end $$;
revoke execute on function public._ai_kb_check_object(text, text, text, text) from public, anon, authenticated, service_role;

-- Job progress as shown to admins (no claim token, no lease id, no cursor contents).
create or replace function public._ai_kb_job_json(j public.ai_processing_jobs)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select case when j.id is null then null else jsonb_build_object('id', j.id, 'action', j.action, 'status', j.status, 'attempts', j.attempts, 'error', j.error,
    'created_at', j.created_at, 'started_at', j.started_at, 'finished_at', j.finished_at, 'phase', j.phase,
    'pages_done', j.pages_done, 'pages_total', j.pages_total, 'chunks_done', j.chunks_done, 'est_pages', j.est_pages,
    'est_chunks', j.est_chunks, 'est_tokens', j.est_tokens, 'tokens_used', j.tokens_used, 'batches', j.seq,
    'resumable', j.cursor is not null and j.status = 'failed',
    'lease_active', j.lease_id is not null and j.lease_until > now(),
    'idle_secs', case when j.status = 'running' then floor(extract(epoch from now() - coalesce(j.heartbeat_at, j.started_at)))::int end) end;
$$;
revoke execute on function public._ai_kb_job_json(public.ai_processing_jobs) from public, anon, authenticated, service_role;

-- ============================================================ 5. admin RPCs
create or replace function public.ai_kb_settings_get()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return public._ai_kb_cfg() || jsonb_build_object(
    'my_embed_tokens_24h', (select coalesce(sum(input_tokens), 0) from public.ai_usage_logs u where u.kind = 'embed' and u.user_id = auth.uid() and u.created_at > now() - interval '24 hours'),
    'hard_limits', jsonb_build_object('max_file_bytes', 52428800, 'max_pages', 1500, 'max_chunks', 5000, 'url_max_bytes', 5242880, 'url_timeout_s', 10, 'url_max_redirects', 3));
end $$;
revoke execute on function public.ai_kb_settings_get() from public, anon, service_role;
grant execute on function public.ai_kb_settings_get() to authenticated;

-- p: {url_allowed_domains?: [host...], daily_embed_tokens_per_admin?, max_tokens_per_source?, max_pages?, max_chunks?}
create or replace function public.ai_kb_settings_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); o public.ai_kb_settings; n public.ai_kb_settings; k text; d text; doms text[];
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid input: object expected' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k <> all (array['url_allowed_domains', 'daily_embed_tokens_per_admin', 'max_tokens_per_source', 'max_pages', 'max_chunks']) then
      raise exception 'invalid input: field "%" is not allowed', left(k, 40) using errcode = '22023'; end if;
    if k <> 'url_allowed_domains' and jsonb_typeof(p -> k) <> 'number' then raise exception 'invalid input: % must be a number', k using errcode = '22023'; end if;
  end loop;
  select * into o from public.ai_kb_settings where id for update;
  n := o;
  if p ? 'url_allowed_domains' then
    if jsonb_typeof(p -> 'url_allowed_domains') <> 'array' or jsonb_array_length(p -> 'url_allowed_domains') > 50 then raise exception 'invalid input: up to 50 domains' using errcode = '22023'; end if;
    doms := '{}';
    for d in select lower(btrim(x, ' .')) from jsonb_array_elements_text(p -> 'url_allowed_domains') x loop
      if d = '' then continue; end if;
      d := regexp_replace(d, '^\*\.', '');
      if d !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$' or length(d) > 253 then raise exception 'invalid input: "%" is not a domain name (example: pmi.org)', left(d, 60) using errcode = '22023'; end if;
      if not d = any (doms) then doms := doms || d; end if;
    end loop;
    n.url_allowed_domains := doms;
  end if;
  if p ? 'daily_embed_tokens_per_admin' then n.daily_embed_tokens_per_admin := (p ->> 'daily_embed_tokens_per_admin')::numeric::int; end if;
  if p ? 'max_tokens_per_source' then n.max_tokens_per_source := (p ->> 'max_tokens_per_source')::numeric::int; end if;
  if p ? 'max_pages' then n.max_pages := (p ->> 'max_pages')::numeric::int; end if;
  if p ? 'max_chunks' then n.max_chunks := (p ->> 'max_chunks')::numeric::int; end if;
  if n.daily_embed_tokens_per_admin not between 10000 and 100000000 or n.max_tokens_per_source not between 10000 and 20000000
     or n.max_pages not between 1 and 1500 or n.max_chunks not between 1 and 5000 then
    raise exception 'invalid input: limits out of range' using errcode = '22023';
  end if;
  update public.ai_kb_settings set url_allowed_domains = n.url_allowed_domains, daily_embed_tokens_per_admin = n.daily_embed_tokens_per_admin,
         max_tokens_per_source = n.max_tokens_per_source, max_pages = n.max_pages, max_chunks = n.max_chunks, updated_by = uid, updated_at = now()
   where id returning * into n;
  perform public._audit('ai_kb_settings_save', 'system', 'ai_kb_settings', 'ai_kb_settings', 'Knowledge sources settings', null,
    to_jsonb(o) - 'id' - 'updated_at' - 'updated_by', to_jsonb(n) - 'id' - 'updated_at' - 'updated_by');
  return public._ai_kb_cfg();
end $$;
revoke execute on function public.ai_kb_settings_save(jsonb) from public, anon, service_role;
grant execute on function public.ai_kb_settings_save(jsonb) to authenticated;

create or replace function public.ai_source_create_url(p_course text, p_assistant uuid, p_unit_id text, p_lesson_idx int, p_title text, p_url text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; v_url text; v_title text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._ai_kb_check_scope(p_course, p_assistant, p_unit_id, p_lesson_idx);
  v_url := public._ai_kb_check_url(p_url, (select url_allowed_domains from public.ai_kb_settings where id));
  v_title := coalesce(nullif(btrim(coalesce(p_title, '')), ''), left(regexp_replace(v_url, '^[A-Za-z]+://', ''), 200));
  if length(v_title) not between 1 and 200 or v_title ~ '[\x01-\x1f\x7f]' then raise exception 'invalid input: title 1..200 characters' using errcode = '22023'; end if;
  if exists (select 1 from public.ai_knowledge_sources where kind = 'url' and course_id = p_course and url = v_url and assistant_id is not distinct from p_assistant) then
    raise exception 'invalid input: this link is already added for the same scope' using errcode = '23505';
  end if;
  insert into public.ai_knowledge_sources (course_id, assistant_id, unit_id, lesson_idx, kind, title, url, created_by, updated_by)
  values (p_course, p_assistant, p_unit_id, p_lesson_idx, 'url', v_title, v_url, uid, uid) returning * into s;
  perform public._ai_kb_queue(s.id, s.course_id, 'process', uid);
  perform public._audit('ai_source_create', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('kind', 'url', 'course_id', s.course_id, 'assistant_id', s.assistant_id, 'unit_id', s.unit_id, 'lesson_idx', s.lesson_idx, 'url', s.url), null, null);
  return to_jsonb(s) - 'claim_token';
end $$;
revoke execute on function public.ai_source_create_url(text, uuid, text, int, text, text) from public, anon, service_role;
grant execute on function public.ai_source_create_url(text, uuid, text, int, text, text) to authenticated;

create or replace function public.ai_source_cancel_processing(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); s public.ai_knowledge_sources; n public.ai_knowledge_sources;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found' using errcode = 'P0002'; end if;
  if s.status not in ('pending', 'processing', 'updating') then raise exception 'invalid input: nothing to cancel (status: %)', s.status using errcode = '22023'; end if;
  update public.ai_knowledge_sources set status = 'failed', error_code = 'cancelled', error_message = 'processing cancelled by an admin',
         claim_token = null, processing_started_at = null, updated_by = uid, updated_at = now()
   where id = p_id returning * into n;
  delete from public.ai_knowledge_chunk_staging where source_id = p_id;
  update public.ai_processing_jobs set status = 'failed', error = 'cancelled by an admin', finished_at = now(), cursor = null, lease_id = null, lease_until = null
   where source_id = p_id and action in ('process', 'reindex') and status in ('queued', 'running', 'failed');
  perform public._audit('ai_source_cancel', 'system', 'ai_source', s.id::text, s.title, jsonb_build_object('course_id', s.course_id, 'from_status', s.status), null, null);
  return to_jsonb(n) - 'claim_token' - 'body';
end $$;
revoke execute on function public.ai_source_cancel_processing(uuid) from public, anon, service_role;
grant execute on function public.ai_source_cancel_processing(uuid) to authenticated;

-- list: + p_usable_by (sources an assistant can use: its own + course-wide of its course), url search, job progress
drop function if exists public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text);
create or replace function public.ai_sources_list(p_course text default null, p_assistant uuid default null, p_status text default null,
  p_approved boolean default null, p_q text default null, p_limit int default 50, p_before_at timestamptz default null,
  p_before_id uuid default null, p_scope text default null, p_usable_by uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int := least(greatest(coalesce(p_limit, 50), 1), 200); pat text; rows jsonb; n int; v_last record; v_ucourse text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'processing', 'indexed', 'failed', 'updating') then raise exception 'invalid input: status' using errcode = '22023'; end if;
  if p_scope is not null and p_scope not in ('course_wide', 'assistant') then raise exception 'invalid input: scope' using errcode = '22023'; end if;
  if p_usable_by is not null then
    select course_id into v_ucourse from public.ai_assistants where id = p_usable_by;
    if v_ucourse is null then raise exception 'invalid input: assistant not found' using errcode = '22023'; end if;
  end if;
  pat := case when nullif(btrim(p_q), '') is null then null
              else '%' || replace(replace(replace(left(btrim(p_q), 200), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  with x as (
    select s.* from public.ai_knowledge_sources s
     where (p_course is null or s.course_id = p_course)
       and (p_assistant is null or s.assistant_id = p_assistant)
       and (p_usable_by is null or (s.course_id = v_ucourse and (s.assistant_id = p_usable_by or s.assistant_id is null)))
       and (p_scope is null or (p_scope = 'course_wide' and s.assistant_id is null) or (p_scope = 'assistant' and s.assistant_id is not null))
       and (p_status is null or s.status = p_status)
       and (p_approved is null or s.approved = p_approved)
       and (pat is null or s.title ilike pat or s.file_name ilike pat or s.question ilike pat or s.url ilike pat)
       and (p_before_at is null or (s.created_at, s.id) < (p_before_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
     order by s.created_at desc, s.id desc
     limit lim)
  select coalesce(jsonb_agg((to_jsonb(x) - 'body' - 'claim_token' - 'answer') || jsonb_build_object(
           'body_len', length(coalesce(x.body, x.answer, '')),
           'course_title_ar', c.title_ar, 'course_title_en', c.title_en,
           'assistant_name', a.name, 'unit_title', cu.title, 'lecture_title', lo.title,
           'stale', x.status = 'processing' and x.processing_started_at < now() - interval '10 minutes',
           'last_job', (select public._ai_kb_job_json(j) from public.ai_processing_jobs j where j.source_id = x.id and j.action <> 'delete' order by j.created_at desc limit 1))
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
revoke execute on function public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text, uuid) from public, anon, service_role;
grant execute on function public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text, uuid) to authenticated;

create or replace function public.ai_source_get(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select (to_jsonb(s) - 'claim_token') || jsonb_build_object(
           'course_title_ar', c.title_ar, 'course_title_en', c.title_en, 'assistant_name', a.name, 'unit_title', cu.title, 'lecture_title', lo.title,
           'stale', s.status = 'processing' and s.processing_started_at < now() - interval '10 minutes',
           'current_embedding_model', public._ai_kb_embed_model(),
           'last_job', (select public._ai_kb_job_json(j) from public.ai_processing_jobs j where j.source_id = s.id and j.action <> 'delete' order by j.created_at desc limit 1),
           'jobs', coalesce((select jsonb_agg(public._ai_kb_job_json(j) order by j.created_at desc) from public.ai_processing_jobs j
                      where j.id in (select id from public.ai_processing_jobs where source_id = s.id order by created_at desc limit 20)), '[]'::jsonb),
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

-- delete: url snapshots are queued for storage cleanup like uploads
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
  update public.ai_processing_jobs set status = 'failed', error = 'source deleted', finished_at = now(), cursor = null, lease_id = null, lease_until = null
   where source_id = p_id and action <> 'delete' and status in ('queued', 'running', 'failed');
  if (s.kind = 'file' or s.kind = 'url') and s.storage_bucket = 'ai-knowledge' and s.storage_path is not null then
    v_job := public._ai_kb_queue(s.id, s.course_id, 'delete', uid, 'ai-knowledge', s.storage_path);
  end if;
  perform public._audit('ai_source_delete', 'system', 'ai_source', s.id::text, s.title,
    jsonb_build_object('course_id', s.course_id, 'kind', s.kind, 'chunks_removed', v_chunks, 'storage_cleanup_job', v_job),
    to_jsonb(s) - 'claim_token' - 'body' - 'answer', null);
  return jsonb_build_object('ok', true, 'id', p_id, 'chunks_removed', v_chunks, 'cleanup_job', v_job);
end $$;
revoke execute on function public.ai_source_delete(uuid) from public, anon, service_role;
grant execute on function public.ai_source_delete(uuid) to authenticated;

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
  if lf.size_bytes > 52428800 then raise exception 'invalid input: file larger than 50 MiB' using errcode = '22023'; end if;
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
                                       or f.file_name ~* '\.(pdf|docx|txt|md|markdown)$') and f.size_bytes <= 52428800,
                         'imported', coalesce((select jsonb_agg(jsonb_build_object('source_id', s.id, 'assistant_id', s.assistant_id, 'status', s.status))
                                                 from public.ai_knowledge_sources s where s.lesson_file_id = f.id and s.course_id = p_course), '[]'::jsonb))
                         order by pc.sort, f.lesson_idx, f.sort_order, f.file_name)
                        from public.lesson_files f join public.program_courses pc on pc.course_id = f.unit and pc.program_id = p_course
                        left join public.lesson_outline lo on lo.course_id = f.unit and lo.lesson_idx = f.lesson_idx), '[]'::jsonb));
end $$;
revoke execute on function public.ai_kb_course_material(text) from public, anon, service_role;
grant execute on function public.ai_kb_course_material(text) to authenticated;

-- ============================================================ 6. service-role RPCs (ai-process-source)
create or replace function public._ai_kb_runtime(p_actor uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('supported', c.supported, 'enabled', c.enabled, 'embedding_model', public._ai_kb_embed_model(),
           'embeds_last_minute', (select count(*) from public.ai_usage_logs u where u.kind = 'embed' and u.user_id = p_actor and u.created_at > now() - interval '1 minute'),
           'embed_tokens_24h', (select coalesce(sum(u.input_tokens), 0) from public.ai_usage_logs u where u.kind = 'embed' and u.user_id = p_actor and u.created_at > now() - interval '24 hours'),
           'process_last_minute', (select count(*) from public.ai_system_logs l where l.source = 'ai-knowledge' and l.event = 'source_processing'
                                    and l.actor_id = p_actor and l.created_at > now() - interval '1 minute'),
           'cfg', public._ai_kb_cfg())
    from public.ai_provider_configs c where c.provider = 'google';
$$;
revoke execute on function public._ai_kb_runtime(uuid) from public, anon, authenticated;
grant execute on function public._ai_kb_runtime(uuid) to service_role;

-- Atomic claim (pending|failed|updating or processing stale > 10 min -> processing, new claim token). If the latest job
-- holds a resumable cursor (running+stale or failed with a transient error), the run RESUMES: staged chunks beyond the
-- cursor are dropped, the rest is re-keyed to the new token, and the cursor is kept. Otherwise it starts fresh.
create or replace function public._ai_source_claim(p_id uuid, p_actor uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.ai_knowledge_sources; tok uuid := gen_random_uuid(); j public.ai_processing_jobs; v_status text; v_resume boolean := false; v_next int;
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
  select * into j from public.ai_processing_jobs where source_id = p_id and action in ('process', 'reindex') order by created_at desc limit 1 for update;
  v_resume := j.id is not null and j.status in ('running', 'failed') and j.cursor is not null;
  update public.ai_processing_jobs set status = 'failed', error = 'superseded by a new run', finished_at = now(), lease_id = null, lease_until = null
   where source_id = p_id and action in ('process', 'reindex') and status in ('running', 'queued') and id is distinct from j.id;
  if v_resume then
    v_next := greatest(coalesce((j.cursor ->> 'next_ordinal')::int, 0), 0);
    delete from public.ai_knowledge_chunk_staging where source_id = p_id and ordinal >= v_next;
    update public.ai_knowledge_chunk_staging set claim_token = tok where source_id = p_id;
    update public.ai_processing_jobs set status = 'running', claim_token = tok, finished_at = null, error = null, attempts = least(attempts + 1, 1000),
           lease_id = null, lease_until = null, batch_attempts = 0, heartbeat_at = now()
     where id = j.id returning * into j;
  else
    delete from public.ai_knowledge_chunk_staging where source_id = p_id;
    if j.id is not null and j.status in ('queued', 'failed', 'running') then
      update public.ai_processing_jobs set status = 'running', claim_token = tok, started_at = now(), finished_at = null, error = null,
             attempts = least(attempts + 1, 1000), cursor = null, seq = 0, lease_id = null, lease_until = null, batch_attempts = 0, heartbeat_at = now(),
             pages_done = null, pages_total = null, chunks_done = null, phase = null, tokens_used = 0
       where id = j.id returning * into j;
    else
      insert into public.ai_processing_jobs (source_id, course_id, action, status, attempts, started_at, created_by, claim_token, heartbeat_at)
      values (p_id, s.course_id, 'process', 'running', 1, now(), p_actor, tok, now()) returning * into j;
    end if;
  end if;
  perform public._ai_kb_log('info', 'source_processing', s.title, jsonb_build_object('source_id', s.id, 'kind', s.kind, 'resumed', v_resume), s.assistant_id, s.course_id, p_actor);
  return jsonb_build_object('ok', true, 'claim_token', tok, 'job_id', j.id, 'resumed', v_resume, 'id', s.id, 'kind', s.kind, 'title', s.title,
    'course_id', s.course_id, 'assistant_id', s.assistant_id, 'lesson_idx', s.lesson_idx, 'storage_bucket', s.storage_bucket,
    'storage_path', s.storage_path, 'file_name', s.file_name, 'mime', s.mime, 'size_bytes', s.size_bytes, 'url', s.url,
    'previous_hash', s.content_hash, 'est_tokens', j.est_tokens, 'est_pages', j.est_pages);
end $$;
revoke execute on function public._ai_source_claim(uuid, uuid) from public, anon, authenticated;
grant execute on function public._ai_source_claim(uuid, uuid) to service_role;

-- One batch at a time: grants a lease (default 420 s, above the 400 s edge wall clock) on the running job of a processing
-- source. A second caller gets {ok:false, code:'busy'}. More than 6 leases without progress fail the run (resumable).
create or replace function public._ai_job_lease(p_id uuid, p_secs int default 420)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.ai_knowledge_sources; j public.ai_processing_jobs; lid uuid := gen_random_uuid();
begin
  select * into s from public.ai_knowledge_sources where id = p_id;
  if s.id is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if s.status <> 'processing' or s.claim_token is null then return jsonb_build_object('ok', false, 'code', 'not_processing', 'status', s.status); end if;
  update public.ai_processing_jobs
     set lease_id = lid, lease_until = now() + make_interval(secs => least(greatest(coalesce(p_secs, 420), 30), 900)), heartbeat_at = now(),
         batch_attempts = least(batch_attempts + 1, 1000)
   where id = (select id from public.ai_processing_jobs where source_id = p_id and action in ('process', 'reindex') and status = 'running'
                 and claim_token = s.claim_token order by created_at desc limit 1)
     and (lease_id is null or lease_until < now())
  returning * into j;
  if j.id is null then return jsonb_build_object('ok', false, 'code', 'busy'); end if;
  if j.batch_attempts > 6 then
    perform public._ai_source_fail(p_id, s.claim_token, 'batch_retries_exhausted', 'the same batch failed 6 times; retry later (progress is kept)');
    return jsonb_build_object('ok', false, 'code', 'retries_exhausted');
  end if;
  update public.ai_knowledge_sources set processing_started_at = now() where id = p_id;   -- heartbeat (stale = no batch for 10 min)
  return jsonb_build_object('ok', true, 'lease', lid, 'claim_token', s.claim_token, 'seq', j.seq, 'cursor', j.cursor, 'job_id', j.id,
    'est_tokens', j.est_tokens, 'tokens_used', j.tokens_used, 'id', s.id, 'kind', s.kind, 'title', s.title, 'course_id', s.course_id,
    'assistant_id', s.assistant_id, 'storage_bucket', s.storage_bucket, 'storage_path', s.storage_path, 'mime', s.mime, 'size_bytes', s.size_bytes,
    'body', s.body, 'question', s.question, 'answer', s.answer, 'url', s.url, 'previous_hash', s.content_hash);
end $$;
revoke execute on function public._ai_job_lease(uuid, int) from public, anon, authenticated;
grant execute on function public._ai_job_lease(uuid, int) to service_role;

-- Compare-and-set progress: only the lease holder at the expected seq may move the cursor; the lease is released.
-- p_progress: {pages_done?, pages_total?, chunks_done?, phase?, tokens?}
create or replace function public._ai_job_advance(p_id uuid, p_lease uuid, p_seq int, p_cursor jsonb, p_progress jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid; v_seq int;
begin
  if p_cursor is null or jsonb_typeof(p_cursor) <> 'object' or pg_column_size(p_cursor) > 65536 then raise exception 'invalid input: cursor' using errcode = '22023'; end if;
  update public.ai_processing_jobs j
     set cursor = p_cursor, seq = j.seq + 1, lease_id = null, lease_until = null, batch_attempts = 0, heartbeat_at = now(),
         pages_done = coalesce((p_progress ->> 'pages_done')::int, j.pages_done), pages_total = coalesce((p_progress ->> 'pages_total')::int, j.pages_total),
         chunks_done = coalesce((p_progress ->> 'chunks_done')::int, j.chunks_done), phase = coalesce(p_progress ->> 'phase', j.phase),
         tokens_used = j.tokens_used + greatest(coalesce((p_progress ->> 'tokens')::bigint, 0), 0)
    from public.ai_knowledge_sources s
   where j.source_id = p_id and j.lease_id = p_lease and j.seq = p_seq and j.status = 'running'
     and s.id = p_id and s.status = 'processing' and s.claim_token = j.claim_token
  returning j.id, j.seq into v, v_seq;
  if v is null then raise exception 'claim lost: the source is no longer processed by this run' using errcode = '55000'; end if;
  update public.ai_knowledge_sources set processing_started_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'seq', v_seq);
end $$;
revoke execute on function public._ai_job_advance(uuid, uuid, int, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public._ai_job_advance(uuid, uuid, int, jsonb, jsonb) to service_role;

-- Release a lease without progress (transient provider error / back-off); the next continue retries the same batch.
create or replace function public._ai_job_release(p_id uuid, p_lease uuid, p_note text default null)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  update public.ai_processing_jobs set lease_id = null, lease_until = null, heartbeat_at = now(), error = left(nullif(public._ai_sanitize_text(p_note), ''), 300)
   where source_id = p_id and lease_id = p_lease and status = 'running' returning id into v;
  return v is not null;
end $$;
revoke execute on function public._ai_job_release(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public._ai_job_release(uuid, uuid, text) to service_role;

-- Records a link fetch (lease holder only): snapshot object (written by the worker) + final URL, HTTP status, type, size.
-- The previous snapshot object is queued for storage cleanup. p: {path, mime, size, final_url, http_status, page_title?}
create or replace function public._ai_source_set_fetch(p_id uuid, p_lease uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.ai_knowledge_sources; v_path text := p ->> 'path'; v_mime text := p ->> 'mime'; v_size bigint; v_final text; v_status int; o record;
begin
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null or s.kind <> 'url' or s.status <> 'processing' then raise exception 'claim lost: the source is no longer processed by this run' using errcode = '55000'; end if;
  if not exists (select 1 from public.ai_processing_jobs where source_id = p_id and lease_id = p_lease and status = 'running' and claim_token = s.claim_token) then
    raise exception 'claim lost: the source is no longer processed by this run' using errcode = '55000';
  end if;
  if v_path is null or v_path !~ ('^' || s.course_id || '/' || s.id::text || '/url-[0-9a-f]{8}\.(txt|md|pdf)$') then raise exception 'invalid input: snapshot path' using errcode = '22023'; end if;
  if v_mime is distinct from (case substring(v_path from '\.([a-z]+)$') when 'txt' then 'text/plain' when 'md' then 'text/markdown' when 'pdf' then 'application/pdf' end) then
    raise exception 'invalid input: snapshot type' using errcode = '22023';
  end if;
  select so.metadata into o from storage.objects so where so.bucket_id = 'ai-knowledge' and so.name = v_path;
  if not found then raise exception 'invalid input: snapshot not found in storage' using errcode = '22023'; end if;
  v_size := nullif(o.metadata ->> 'size', '')::bigint;
  v_final := public._ai_kb_check_url(p ->> 'final_url', null);
  v_status := (p ->> 'http_status')::int;
  if s.storage_path is not null and s.storage_path <> v_path then perform public._ai_kb_queue(s.id, s.course_id, 'delete', null, 'ai-knowledge', s.storage_path); end if;
  update public.ai_knowledge_sources
     set storage_bucket = 'ai-knowledge', storage_path = v_path, mime = v_mime, size_bytes = v_size, final_url = v_final, http_status = v_status,
         fetched_at = now(), page_title = nullif(left(btrim(coalesce(p ->> 'page_title', '')), 200), ''), updated_at = now()
   where id = p_id;
  return jsonb_build_object('ok', true, 'path', v_path, 'size', v_size);
end $$;
revoke execute on function public._ai_source_set_fetch(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public._ai_source_set_fetch(uuid, uuid, jsonb) to service_role;

-- Pre-processing estimate of the latest queued/failed job (shown to the admin before a big file is processed).
create or replace function public._ai_job_set_estimate(p_id uuid, p jsonb)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  update public.ai_processing_jobs set est_pages = (p ->> 'est_pages')::int, est_chunks = (p ->> 'est_chunks')::int, est_tokens = (p ->> 'est_tokens')::bigint
   where id = (select id from public.ai_processing_jobs where source_id = p_id and action in ('process', 'reindex') order by created_at desc limit 1)
  returning id into v;
  return v is not null;
end $$;
revoke execute on function public._ai_job_set_estimate(uuid, jsonb) from public, anon, authenticated;
grant execute on function public._ai_job_set_estimate(uuid, jsonb) to service_role;

-- staging: idempotent upsert (a re-run batch re-stages the same ordinals), cap 5000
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
    from jsonb_array_elements(p_chunks) e
  on conflict (claim_token, ordinal) do update set page = excluded.page, content = excluded.content, token_estimate = excluded.token_estimate,
         embedding = excluded.embedding, source_id = excluded.source_id;
  select count(*) into n from public.ai_knowledge_chunk_staging where claim_token = p_token;
  if n > 5000 then raise exception 'too many chunks (max 5000 per source)' using errcode = '22023'; end if;
  return n;
end $$;
revoke execute on function public._ai_source_stage_chunks(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public._ai_source_stage_chunks(uuid, uuid, jsonb) to service_role;

-- The atomic swap (internal): old chunks deleted, the n staged ones inserted, source -> indexed, approval reset on hash change.
create or replace function public._ai_kb_swap(p_id uuid, p_token uuid, p_n int, p_page_count int, p_content_hash text, p_embedding_model text, p_char_count int)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s public.ai_knowledge_sources; v_reset boolean;
begin
  select * into s from public.ai_knowledge_sources where id = p_id;
  if p_content_hash is null or p_content_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid input: content hash' using errcode = '22023'; end if;
  if p_embedding_model is null or p_embedding_model !~ '^[A-Za-z0-9._:-]{1,80}$' then raise exception 'invalid input: embedding model' using errcode = '22023'; end if;
  if p_page_count is not null and p_page_count not between 0 and 100000 then raise exception 'invalid input: page count' using errcode = '22023'; end if;
  if p_n < 1 then raise exception 'no chunks to index' using errcode = '22023'; end if;
  if p_n > 5000 then raise exception 'too many chunks (max 5000 per source)' using errcode = '22023'; end if;
  delete from public.ai_knowledge_chunks where source_id = p_id;
  insert into public.ai_knowledge_chunks (source_id, course_id, ordinal, page, content, token_estimate, embedding, embedding_model)
  select p_id, s.course_id, st.ordinal, st.page, st.content, st.token_estimate, st.embedding, p_embedding_model
    from public.ai_knowledge_chunk_staging st where st.claim_token = p_token order by st.ordinal;
  delete from public.ai_knowledge_chunk_staging where claim_token = p_token or source_id = p_id;
  v_reset := s.content_hash is not null and s.content_hash <> p_content_hash and s.approved;
  update public.ai_knowledge_sources
     set status = 'indexed', chunk_count = p_n, page_count = p_page_count, char_count = coalesce(p_char_count, char_count),
         content_hash = p_content_hash, embedding_model = p_embedding_model, indexed_at = now(), claim_token = null, processing_started_at = null,
         error_code = null, error_message = null,
         approved = case when s.content_hash is distinct from p_content_hash then false else approved end,
         approved_by = case when s.content_hash is distinct from p_content_hash then null else approved_by end,
         approved_at = case when s.content_hash is distinct from p_content_hash then null else approved_at end,
         approval_note = case when v_reset then 'approval reset: content changed' when s.content_hash is distinct from p_content_hash then null else approval_note end,
         updated_at = now()
   where id = p_id;
  update public.ai_processing_jobs set status = 'done', error = null, finished_at = now(), cursor = null, lease_id = null, lease_until = null,
         chunks_done = p_n, phase = 'finish'
   where source_id = p_id and action in ('process', 'reindex') and status = 'running';
  perform public._ai_kb_log(case when v_reset then 'warn' else 'info' end, 'source_indexed', s.title,
    jsonb_build_object('source_id', s.id, 'chunks', p_n, 'pages', p_page_count, 'approval_reset', v_reset, 'model', p_embedding_model), s.assistant_id, s.course_id, null);
  return jsonb_build_object('ok', true, 'chunk_count', p_n, 'approval_reset', v_reset, 'hash_changed', s.content_hash is distinct from p_content_hash);
end $$;
revoke execute on function public._ai_kb_swap(uuid, uuid, int, int, text, text, int) from public, anon, authenticated, service_role;

-- Final batch: lease + seq checked, staging must hold exactly ordinals 0..p_total-1, then the atomic swap.
create or replace function public._ai_source_finish(p_id uuid, p_lease uuid, p_seq int, p_total int, p_page_count int, p_content_hash text,
  p_embedding_model text, p_char_count int)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s public.ai_knowledge_sources; n int;
begin
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found (deleted during processing)' using errcode = 'P0002'; end if;
  if s.status <> 'processing' or not exists (select 1 from public.ai_processing_jobs where source_id = p_id and lease_id = p_lease and seq = p_seq
                                               and status = 'running' and claim_token = s.claim_token) then
    raise exception 'claim lost: the source is no longer processed by this run' using errcode = '55000';
  end if;
  delete from public.ai_knowledge_chunk_staging where claim_token = s.claim_token and ordinal >= p_total;
  select count(*) into n from public.ai_knowledge_chunk_staging where claim_token = s.claim_token and ordinal between 0 and p_total - 1;
  if n <> p_total then raise exception 'incomplete staging: % of % chunks', n, p_total using errcode = '22023'; end if;
  return public._ai_kb_swap(p_id, s.claim_token, n, p_page_count, p_content_hash, p_embedding_model, p_char_count);
end $$;
revoke execute on function public._ai_source_finish(uuid, uuid, int, int, int, text, text, int) from public, anon, authenticated;
grant execute on function public._ai_source_finish(uuid, uuid, int, int, int, text, text, int) to service_role;

-- kept for compatibility (single-call path), cap 5000, same swap
create or replace function public._ai_source_replace_chunks(p_id uuid, p_token uuid, p_chunks jsonb, p_page_count int, p_content_hash text,
  p_embedding_model text, p_char_count int default null)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s public.ai_knowledge_sources; n int;
begin
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null then raise exception 'source not found (deleted during processing)' using errcode = 'P0002'; end if;
  if s.status <> 'processing' or s.claim_token is distinct from p_token then raise exception 'claim lost: the source is no longer processed by this run' using errcode = '55000'; end if;
  if p_chunks is not null and jsonb_array_length(p_chunks) > 0 then perform public._ai_source_stage_chunks(p_id, p_token, p_chunks); end if;
  select count(*) into n from public.ai_knowledge_chunk_staging where claim_token = p_token;
  return public._ai_kb_swap(p_id, p_token, n, p_page_count, p_content_hash, p_embedding_model, p_char_count);
end $$;
revoke execute on function public._ai_source_replace_chunks(uuid, uuid, jsonb, int, text, text, int) from public, anon, authenticated;
grant execute on function public._ai_source_replace_chunks(uuid, uuid, jsonb, int, text, text, int) to service_role;

-- Failure: transient codes keep the cursor + staged chunks (a retry resumes); all other codes reset them.
create or replace function public._ai_source_fail(p_id uuid, p_token uuid, p_code text, p_message text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.ai_knowledge_sources; v_code text := case when p_code ~ '^[a-z][a-z0-9_]{1,39}$' then p_code else 'processing_failed' end;
        v_msg text := left(nullif(public._ai_sanitize_text(p_message), ''), 300);
        v_keep boolean := v_code in ('timeout', 'network_error', 'rate_limited', 'quota_exceeded', 'upstream_unavailable', 'store_failed',
                                     'daily_budget_exceeded', 'batch_retries_exhausted', 'processing_failed', 'auth_failed', 'key_missing', 'provider_disabled');
begin
  select * into s from public.ai_knowledge_sources where id = p_id for update;
  if s.id is null or s.status <> 'processing' or s.claim_token is distinct from p_token then return false; end if;
  update public.ai_knowledge_sources set status = 'failed', error_code = v_code, error_message = v_msg, claim_token = null, processing_started_at = null, updated_at = now()
   where id = p_id;
  if not v_keep then delete from public.ai_knowledge_chunk_staging where source_id = p_id; end if;
  update public.ai_processing_jobs set status = 'failed', error = left(v_code || coalesce(': ' || v_msg, ''), 300), finished_at = now(),
         lease_id = null, lease_until = null, cursor = case when v_keep then cursor end
   where source_id = p_id and action in ('process', 'reindex') and status = 'running';
  perform public._ai_kb_log('warn', 'source_failed', coalesce(v_msg, v_code), jsonb_build_object('source_id', s.id, 'error_code', v_code, 'resumable', v_keep), s.assistant_id, s.course_id, null);
  return true;
end $$;
revoke execute on function public._ai_source_fail(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public._ai_source_fail(uuid, uuid, text, text) to service_role;

-- ===== migrations/20261203100100_ai_sources_list_cursor_fix.sql
-- Fix (found while testing phase 2b): ai_sources_list referenced the record variable v_last inside its RETURN expression even
-- when it was never assigned (fewer rows than p_limit, e.g. an empty list), which raises 55000 "record v_last is not assigned
-- yet". The bug existed since 20261202150000 (no source existed in production, so it never surfaced). Same signature and
-- behaviour; the keyset cursor now lives in two scalar variables.
-- Rollback: re-run the ai_sources_list definition from 20261203100000_ai_knowledge_links_large.sql (it has the bug).

create or replace function public.ai_sources_list(p_course text default null, p_assistant uuid default null, p_status text default null,
  p_approved boolean default null, p_q text default null, p_limit int default 50, p_before_at timestamptz default null,
  p_before_id uuid default null, p_scope text default null, p_usable_by uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lim int := least(greatest(coalesce(p_limit, 50), 1), 200); pat text; rows jsonb; n int; v_at timestamptz; v_id uuid; v_ucourse text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'processing', 'indexed', 'failed', 'updating') then raise exception 'invalid input: status' using errcode = '22023'; end if;
  if p_scope is not null and p_scope not in ('course_wide', 'assistant') then raise exception 'invalid input: scope' using errcode = '22023'; end if;
  if p_usable_by is not null then
    select course_id into v_ucourse from public.ai_assistants where id = p_usable_by;
    if v_ucourse is null then raise exception 'invalid input: assistant not found' using errcode = '22023'; end if;
  end if;
  pat := case when nullif(btrim(p_q), '') is null then null
              else '%' || replace(replace(replace(left(btrim(p_q), 200), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  with x as (
    select s.* from public.ai_knowledge_sources s
     where (p_course is null or s.course_id = p_course)
       and (p_assistant is null or s.assistant_id = p_assistant)
       and (p_usable_by is null or (s.course_id = v_ucourse and (s.assistant_id = p_usable_by or s.assistant_id is null)))
       and (p_scope is null or (p_scope = 'course_wide' and s.assistant_id is null) or (p_scope = 'assistant' and s.assistant_id is not null))
       and (p_status is null or s.status = p_status)
       and (p_approved is null or s.approved = p_approved)
       and (pat is null or s.title ilike pat or s.file_name ilike pat or s.question ilike pat or s.url ilike pat)
       and (p_before_at is null or (s.created_at, s.id) < (p_before_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
     order by s.created_at desc, s.id desc
     limit lim)
  select coalesce(jsonb_agg((to_jsonb(x) - 'body' - 'claim_token' - 'answer') || jsonb_build_object(
           'body_len', length(coalesce(x.body, x.answer, '')),
           'course_title_ar', c.title_ar, 'course_title_en', c.title_en,
           'assistant_name', a.name, 'unit_title', cu.title, 'lecture_title', lo.title,
           'stale', x.status = 'processing' and x.processing_started_at < now() - interval '10 minutes',
           'last_job', (select public._ai_kb_job_json(j) from public.ai_processing_jobs j where j.source_id = x.id and j.action <> 'delete' order by j.created_at desc limit 1))
         order by x.created_at desc, x.id desc), '[]'::jsonb), count(*)
    into rows, n
    from x join public.courses c on c.id = x.course_id
    left join public.ai_assistants a on a.id = x.assistant_id
    left join public.course_units cu on cu.course_id = x.unit_id
    left join public.lesson_outline lo on lo.course_id = x.unit_id and lo.lesson_idx = x.lesson_idx;
  if n = lim then
    select (r ->> 'created_at')::timestamptz, (r ->> 'id')::uuid into v_at, v_id from jsonb_array_elements(rows) r offset n - 1 limit 1;
  end if;
  return jsonb_build_object('rows', rows,
    'next', case when n = lim then jsonb_build_object('before_at', v_at, 'before_id', v_id) end,
    'embedding_model', public._ai_kb_embed_model());
end $$;
revoke execute on function public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text, uuid) from public, anon, service_role;
grant execute on function public.ai_sources_list(text, uuid, text, boolean, text, int, timestamptz, uuid, text, uuid) to authenticated;

-- ===== migrations/20261203100200_ai_jobs_created_clock.sql
-- ai_processing_jobs.created_at: now() -> clock_timestamp(). Several functions pick "the latest job of a source" with
-- ORDER BY created_at DESC; two jobs created in the same transaction (now() = transaction start) tied, so the pick was
-- arbitrary (seen in the rolled-back phase 2b test). clock_timestamp() gives each row its own time. No data change.
-- Rollback: alter table public.ai_processing_jobs alter column created_at set default now();
alter table public.ai_processing_jobs alter column created_at set default clock_timestamp();
