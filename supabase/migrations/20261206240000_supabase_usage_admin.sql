-- Admin "Supabase" tab: usage overview + editable bucket upload limits + plan quotas (admin-only RPCs).
create table if not exists public.supabase_quotas (
  id int primary key default 1 check (id = 1),
  plan text not null default 'free',
  quotas jsonb not null default '{"db_bytes":524288000,"storage_bytes":1073741824,"mau":50000,"egress_bytes":5368709120,"fn_invocations":500000}',
  updated_at timestamptz not null default now()
);
alter table public.supabase_quotas enable row level security;
insert into public.supabase_quotas (id) values (1) on conflict do nothing;

create or replace function public.admin_supabase_usage() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'at', now(),
    'version', version(),
    'db_size_bytes', pg_database_size(current_database()),
    'tables', coalesce((select jsonb_agg(t) from (
        select c.relname as name, pg_total_relation_size(c.oid) as bytes, c.reltuples::bigint as rows
        from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
        order by pg_total_relation_size(c.oid) desc limit 10) t), '[]'::jsonb),
    'buckets', coalesce((select jsonb_agg(x order by x.bytes desc) from (
        select b.id, b.public, b.file_size_limit as "limit",
               (select count(*) from storage.objects o where o.bucket_id = b.id) as files,
               coalesce((select sum((o.metadata->>'size')::bigint) from storage.objects o where o.bucket_id = b.id), 0) as bytes
        from storage.buckets b) x), '[]'::jsonb),
    'auth_users', (select count(*) from auth.users),
    'auth_active_30d', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'sessions_live', (select count(*) from auth.sessions),
    'quota', (select jsonb_build_object('plan', plan, 'quotas', quotas, 'updated_at', updated_at) from public.supabase_quotas where id = 1));
end $$;

create or replace function public.admin_set_bucket_limit(p_bucket text, p_bytes bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old bigint;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_bytes is null or p_bytes < 1048576 or p_bytes > 5368709120 then raise exception 'limit must be between 1 MB and 5 GB'; end if;
  select file_size_limit into v_old from storage.buckets where id = p_bucket;
  if not found then raise exception 'bucket not found'; end if;
  update storage.buckets set file_size_limit = p_bytes where id = p_bucket;
  if p_bucket = 'lesson-files' then
    alter table public.lesson_files drop constraint if exists lesson_files_size_bytes_check;
    execute format('alter table public.lesson_files add constraint lesson_files_size_bytes_check check (size_bytes >= 1 and size_bytes <= %s)', p_bytes);
  end if;
  perform public._audit('update', 'system', 'bucket', p_bucket, p_bucket, null, jsonb_build_object('file_size_limit', v_old), jsonb_build_object('file_size_limit', p_bytes));
  return jsonb_build_object('bucket', p_bucket, 'limit', p_bytes);
end $$;

create or replace function public.admin_set_supabase_quotas(p_plan text, p_quotas jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_plan not in ('free','pro','team','enterprise','custom') then raise exception 'bad plan'; end if;
  update public.supabase_quotas set plan = p_plan, quotas = p_quotas, updated_at = now() where id = 1;
  perform public._audit('update', 'system', 'supabase_quotas', '1', p_plan, null, null, jsonb_build_object('plan', p_plan, 'quotas', p_quotas));
  return jsonb_build_object('plan', p_plan);
end $$;

revoke all on function public.admin_supabase_usage(), public.admin_set_bucket_limit(text,bigint), public.admin_set_supabase_quotas(text,jsonb) from public, anon;
grant execute on function public.admin_supabase_usage(), public.admin_set_bucket_limit(text,bigint), public.admin_set_supabase_quotas(text,jsonb) to authenticated;
