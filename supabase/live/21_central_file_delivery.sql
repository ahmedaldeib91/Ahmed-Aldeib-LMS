-- Central file delivery: storage-source independence (supabase | gdrive | future s3/r2), download log, PDF originals no longer
-- readable directly by trainees (they go through the pdf-deliver Edge Function, which watermarks server-side).
-- Rollback: see bottom.

-- 1) lesson_files: where the original lives. Existing rows = 'supabase'. New providers need NO schema change (source is a free slug).
alter table public.lesson_files add column if not exists source text not null default 'supabase';
alter table public.lesson_files add column if not exists external_id text;
alter table public.lesson_files drop constraint if exists lesson_files_source_chk;
alter table public.lesson_files add constraint lesson_files_source_chk check (
  source ~ '^[a-z0-9_]{2,20}$' and ((source = 'supabase' and external_id is null) or (source <> 'supabase' and external_id is not null and external_id ~ '^[A-Za-z0-9_-]{10,100}$')));

-- 2) Download activity log (service_role writes through the two functions below; admins read through the summary RPC).
create table if not exists public.file_download_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text, file_id uuid, source text not null,
  status text not null default 'started' check (status in ('started', 'ok', 'failed')),
  error_code text, watermarked boolean not null default false, bytes int, ms int,
  created_at timestamptz not null default now()
);
create index if not exists file_download_log_created_idx on public.file_download_log (created_at desc);
create index if not exists file_download_log_user_file_idx on public.file_download_log (user_id, file_id, created_at desc);
alter table public.file_download_log enable row level security;
revoke all on public.file_download_log from public, anon, authenticated, service_role;

create or replace function public._file_delivery_begin(p_user uuid, p_file uuid, p_source text, p_email text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id bigint;
begin
  -- duplicate-request guard: same user+file still in flight (started < 20 s ago)
  if exists (select 1 from public.file_download_log where user_id = p_user and file_id = p_file and status = 'started' and created_at > now() - interval '20 seconds') then
    raise exception 'duplicate_request' using errcode = '55P03'; end if;
  -- per-user rate limit: 30 requests / minute
  if (select count(*) from public.file_download_log where user_id = p_user and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'rate_limited' using errcode = '54000'; end if;
  insert into public.file_download_log (user_id, email, file_id, source) values (p_user, left(p_email, 200), p_file, left(p_source, 20)) returning id into v_id;
  return v_id;
end $$;
create or replace function public._file_delivery_end(p_id bigint, p_status text, p_code text, p_bytes int, p_ms int, p_wm boolean) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.file_download_log set status = case when p_status = 'ok' then 'ok' else 'failed' end, error_code = left(p_code, 60), bytes = p_bytes, ms = p_ms, watermarked = coalesce(p_wm, false)
  where id = p_id and status = 'started';
$$;
revoke execute on function public._file_delivery_begin(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public._file_delivery_end(bigint, text, text, int, int, boolean) from public, anon, authenticated;
grant execute on function public._file_delivery_begin(uuid, uuid, text, text) to service_role;
grant execute on function public._file_delivery_end(bigint, text, text, int, int, boolean) to service_role;

-- 3) Admin monitoring: counts + failures by source/code and the latest failures.
create or replace function public.admin_file_delivery_summary(p_days int default 7) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d int := least(90, greatest(1, coalesce(p_days, 7)));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'days', d,
    'by_source', coalesce((select jsonb_agg(x) from (select source, count(*) total, count(*) filter (where status = 'ok') ok, count(*) filter (where status = 'failed') failed, count(*) filter (where watermarked) watermarked, round(avg(ms) filter (where status = 'ok')) avg_ms from public.file_download_log where created_at > now() - make_interval(days => d) group by source) x), '[]'::jsonb),
    'errors', coalesce((select jsonb_agg(x) from (select error_code, source, count(*) n from public.file_download_log where status = 'failed' and created_at > now() - make_interval(days => d) group by 1, 2 order by n desc limit 20) x), '[]'::jsonb),
    'recent_failures', coalesce((select jsonb_agg(x) from (select created_at, email, source, error_code, file_id from public.file_download_log where status = 'failed' order by created_at desc limit 20) x), '[]'::jsonb));
end $$;
revoke execute on function public.admin_file_delivery_summary(int) from public, anon, service_role;
grant execute on function public.admin_file_delivery_summary(int) to authenticated;

-- 4) Admin: register a file that lives in another provider (the Edge Function "probe" has already validated name/type/size).
create or replace function public.admin_lesson_file_link_external(p_unit text, p_idx int, p_source text, p_ref text, p_name text, p_mime text, p_size bigint) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_source is null or p_source = 'supabase' or p_source !~ '^[a-z0-9_]{2,20}$' then raise exception 'invalid source' using errcode = '22023'; end if;
  if not exists (select 1 from public.lesson_content where course_id = p_unit and lesson_idx = p_idx) then raise exception 'lesson not found' using errcode = '22023'; end if;
  insert into public.lesson_files (unit, lesson_idx, storage_path, file_name, mime_type, size_bytes, sort_order, source, external_id)
  values (p_unit, p_idx, p_source || '/' || p_ref, left(btrim(p_name), 200), p_mime, greatest(1, p_size),
          coalesce((select max(sort_order) + 1 from public.lesson_files where unit = p_unit and lesson_idx = p_idx), 0), p_source, p_ref)
  returning id into v_id;
  perform public._audit('lesson_file_link_external', 'courses', 'lesson_file', v_id::text, left(p_name, 120), jsonb_build_object('source', p_source));
  return v_id;
end $$;
revoke execute on function public.admin_lesson_file_link_external(text, int, text, text, text, text, bigint) from public, anon, service_role;
grant execute on function public.admin_lesson_file_link_external(text, int, text, text, text, text, bigint) to authenticated;

-- 5) Trainees can no longer read PDF ORIGINALS straight from storage (signed URLs/direct download); PDFs go through pdf-deliver.
--    Other file types and admins are unchanged. The Edge Function reads with the service role after authorizing.
drop policy if exists lesson_files_obj_read on storage.objects;
create policy lesson_files_obj_read on storage.objects for select to authenticated using (
  bucket_id = 'lesson-files' and (public.is_admin() or exists (select 1 from public.lesson_files f where f.storage_path = objects.name and f.mime_type <> 'application/pdf')));

-- Rollback: drop function admin_lesson_file_link_external, admin_file_delivery_summary, _file_delivery_begin/_end; drop table file_download_log;
--   alter table lesson_files drop constraint lesson_files_source_chk, drop column source, drop column external_id;
--   recreate policy lesson_files_obj_read with: bucket_id='lesson-files' and (is_admin() or exists (select 1 from lesson_files f where f.storage_path = objects.name)).
