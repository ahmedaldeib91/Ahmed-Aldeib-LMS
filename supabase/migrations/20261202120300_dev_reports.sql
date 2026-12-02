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
