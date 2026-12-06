-- Study Journey: unit learning resources (mind map + flashcards) configured by admins, per-learner review tracking, and the study_plan RPC extension.
-- Nothing is fabricated: a unit shows a mind-map / flashcards milestone only when a PUBLISHED resource row exists for that unit.
-- Rollback: drop trigger if exists exam_attempts_unit_gate on public.exam_attempts; (re-create from 20261206140000) ; drop function if exists public.unit_resource_get(uuid), public.unit_resource_complete(uuid), public._unit_ready(uuid,text), public._unit_program(text); drop table if exists public.unit_resource_progress, public.unit_resources;

create table if not exists public.unit_resources (
  id uuid primary key default gen_random_uuid(),
  unit_id text not null references public.course_units(course_id) on delete cascade,
  kind text not null check (kind in ('mindmap', 'flashcards')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  url text check (url is null or (url ~* '^https://[^[:space:]<>"]+$' and char_length(url) <= 1000)),
  cards jsonb not null default '[]'::jsonb check (jsonb_typeof(cards) = 'array' and jsonb_array_length(cards) <= 300),
  required boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint unit_resources_one_per_kind unique (unit_id, kind),
  constraint unit_resources_mm_url check (kind <> 'mindmap' or status = 'draft' or url is not null),
  constraint unit_resources_fc_cards check (kind <> 'flashcards' or status = 'draft' or jsonb_array_length(cards) >= 1)
);
create table if not exists public.unit_resource_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  resource_id uuid not null references public.unit_resources(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, resource_id)
);
alter table public.unit_resources enable row level security;
alter table public.unit_resource_progress enable row level security;
drop policy if exists unit_resources_admin on public.unit_resources;
create policy unit_resources_admin on public.unit_resources for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists unit_resource_progress_own on public.unit_resource_progress;
create policy unit_resource_progress_own on public.unit_resource_progress for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.unit_resources, public.unit_resource_progress from anon;
grant select, insert, update, delete on public.unit_resources to authenticated;
grant select on public.unit_resource_progress to authenticated;

create or replace function public._unit_program(p_unit text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select pc.program_id from public.program_courses pc where pc.course_id = p_unit and public.has_program_access(pc.program_id) order by pc.sort limit 1;
$$;
create or replace function public._unit_ready(p_uid uuid, p_unit text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public._unit_lessons_done(p_uid, p_unit) and not exists (
    select 1 from public.unit_resources ur where ur.unit_id = p_unit and ur.status = 'published' and ur.required
      and not exists (select 1 from public.unit_resource_progress pr where pr.resource_id = ur.id and pr.user_id = p_uid));
$$;
revoke execute on function public._unit_program(text), public._unit_ready(uuid, text) from public, anon, authenticated;

-- Trainee access goes ONLY through these RPCs (full-scope subscription + unit lessons done); cards/URLs are never readable by direct table access.
create or replace function public.unit_resource_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); r public.unit_resources; prog text; u public.course_units;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not public.is_active() then raise exception 'account suspended' using errcode = '42501'; end if;
  select * into r from public.unit_resources where id = p_id;
  if r.id is null or (r.status <> 'published' and not public.is_admin()) then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into u from public.course_units where course_id = r.unit_id;
  prog := public._unit_program(r.unit_id);
  if not public.is_admin() then
    if prog is null or not public._has_full_scope(uid, prog) then raise exception 'no access' using errcode = '42501'; end if;
    if not public._unit_lessons_done(uid, r.unit_id) then raise exception 'complete unit lessons first' using errcode = '42501'; end if;
  end if;
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'title', r.title, 'url', r.url, 'cards', r.cards, 'required', r.required, 'unit_id', r.unit_id, 'unit_title', u.title, 'program', prog,
    'done', exists (select 1 from public.unit_resource_progress pr where pr.resource_id = r.id and pr.user_id = uid));
end $$;
create or replace function public.unit_resource_complete(p_id uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); r public.unit_resources; prog text;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not public.is_active() then raise exception 'account suspended' using errcode = '42501'; end if;
  select * into r from public.unit_resources where id = p_id and status = 'published';
  if r.id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  prog := public._unit_program(r.unit_id);
  if prog is null or not public._has_full_scope(uid, prog) then raise exception 'no access' using errcode = '42501'; end if;
  if not public._unit_lessons_done(uid, r.unit_id) then raise exception 'complete unit lessons first' using errcode = '42501'; end if;
  insert into public.unit_resource_progress(user_id, resource_id) values (uid, r.id) on conflict do nothing;
  return true;
end $$;
revoke execute on function public.unit_resource_get(uuid), public.unit_resource_complete(uuid) from public, anon;
grant execute on function public.unit_resource_get(uuid), public.unit_resource_complete(uuid) to authenticated;

-- the unit gate now also requires the unit's REQUIRED resources (explicit unit_id links only, as before)
create or replace function public._exam_attempt_unit_gate() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.exams;
begin
  select * into e from public.exams where id = new.exam_id;
  if e.id is null or e.kind <> 'domain' or e.unit_id is null then return new; end if;
  if public.is_admin() then return new; end if;
  if not exists (select 1 from public.program_courses pc where pc.program_id = e.course_id and pc.course_id = e.unit_id) then return new; end if;
  if public._has_full_scope(new.user_id, e.course_id) and not public._unit_ready(new.user_id, e.unit_id) then
    raise exception 'complete unit lessons first' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.study_plan(p_program text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid(); v_full boolean; u record; l record; ej jsonb; ex jsonb; ux jsonb := '[]'::jsonb; exo jsonb := '[]'::jsonb; ls jsonb; ucomp jsonb := '{}'::jsonb;
  tot_l int := 0; done_l int := 0; units_tot int := 0; units_done int := 0; dom_tot int := 0; dom_pass int := 0; full_tot int := 0; full_pass int := 0;
  ud int; ut int; req_ok boolean; r record; res_ok boolean; res_tot int; res_done int; rs jsonb; unit_done boolean; res_all int := 0; res_all_done int := 0; st text; nxt jsonb := null; all_dom boolean; lock_r text; unit_of text; stage int; pct_v int; one_unit_first boolean;
  firstpend jsonb;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not public.is_active() then raise exception 'account suspended' using errcode = '42501'; end if;
  if not public.has_program_access(p_program) then raise exception 'no access' using errcode = '42501'; end if;
  v_full := public._has_full_scope(uid, p_program);

  -- exams (published domain + full tests of this program) with the trainee's own attempt stats and the effective unit link
  select coalesce(jsonb_agg(q.x order by q.ord), '[]'::jsonb) into ex from (
    select e.created_at ord, jsonb_build_object(
      'id', e.id, 'kind', e.kind, 'title', e.title, 'domain', e.domain, 'pass_pct', e.pass_pct, 'max_attempts', e.max_attempts, 'required', e.required,
      'duration_min', e.duration_min, 'available_from', e.available_from, 'available_to', e.available_to,
      'unit_id', coalesce(case when e.unit_id is not null and exists (select 1 from public.program_courses pc where pc.program_id = e.course_id and pc.course_id = e.unit_id) then e.unit_id end,
                          (select pc.course_id from public.program_courses pc join public.course_units cu on cu.course_id = pc.course_id
                           where pc.program_id = e.course_id and e.kind = 'domain' and length(btrim(e.domain)) >= 4 and position(btrim(e.domain) in cu.title) > 0 order by pc.sort limit 1)),
      'link', case when e.unit_id is not null and exists (select 1 from public.program_courses pc where pc.program_id = e.course_id and pc.course_id = e.unit_id) then 'explicit'
                   when e.kind = 'domain' and length(btrim(e.domain)) >= 4 and exists (select 1 from public.program_courses pc join public.course_units cu on cu.course_id = pc.course_id where pc.program_id = e.course_id and position(btrim(e.domain) in cu.title) > 0) then 'matched' end,
      'attempts_used', (select count(*) from public.exam_attempts a where a.exam_id = e.id and a.user_id = uid and a.status in ('submitted', 'expired')),
      'best_pct', (select max(a.pct) from public.exam_attempts a where a.exam_id = e.id and a.user_id = uid and a.status in ('submitted', 'expired')),
      'last_pct', (select a.pct from public.exam_attempts a where a.exam_id = e.id and a.user_id = uid and a.status in ('submitted', 'expired') order by a.submitted_at desc limit 1),
      'last_at', (select max(a.submitted_at) from public.exam_attempts a where a.exam_id = e.id and a.user_id = uid and a.status in ('submitted', 'expired')),
      'passed', exists (select 1 from public.exam_attempts a where a.exam_id = e.id and a.user_id = uid and a.status in ('submitted', 'expired') and a.passed),
      'passed_at', (select min(a.submitted_at) from public.exam_attempts a where a.exam_id = e.id and a.user_id = uid and a.status in ('submitted', 'expired') and a.passed),
      'in_progress', exists (select 1 from public.exam_attempts a where a.exam_id = e.id and a.user_id = uid and a.status = 'in_progress' and (a.deadline is null or a.deadline > now()))
    ) x from public.exams e where e.course_id = p_program and e.status = 'published' and e.kind in ('domain', 'full')
  ) q;

  -- stage 1: units and lessons (full-scope subscribers only; exam-only plans have no lessons)
  if v_full then
    for u in select pc.course_id id, cu.title, pc.sort from public.program_courses pc join public.course_units cu on cu.course_id = pc.course_id
             where pc.program_id = p_program and not cu.hidden order by pc.sort, pc.course_id loop
      ud := 0; ut := 0; req_ok := true; ls := '[]'::jsonb; rs := '[]'::jsonb; res_ok := true; res_tot := 0; res_done := 0;
      for l in select o.lesson_idx idx, o.title, o.mins, o.lesson_type, o.lvl, o.required, o.pages,
                      (o.lvl = 0 and coalesce(lead(o.lvl) over (order by o.sort, o.lesson_idx), 0) = 1) grp,
                      (select lp.completed_at from public.lesson_progress lp where lp.user_id = uid and lp.course_id = o.course_id and lp.lesson_idx = o.lesson_idx) done_at,
                      (select lo.opened_at from public.lesson_opens lo where lo.user_id = uid and lo.course_id = o.course_id and lo.lesson_idx = o.lesson_idx) opened_at
               from public.lesson_outline o where o.course_id = u.id and o.status = 'published' and not o.hidden order by o.sort, o.lesson_idx loop
        st := case when l.grp then 'group' when l.done_at is not null then 'done' when l.opened_at is not null then 'progress' else 'new' end;
        if not l.grp then
          ut := ut + 1; if st = 'done' then ud := ud + 1; end if;
          if l.required and st <> 'done' then req_ok := false; end if;
        end if;
        ls := ls || jsonb_build_object('idx', l.idx, 'title', l.title, 'mins', l.mins, 'type', l.lesson_type, 'lvl', l.lvl, 'required', l.required, 'pages', l.pages, 'state', st, 'completed_at', l.done_at);
      end loop;
      for r in select ur.id, ur.kind, ur.title, ur.required, pr.completed_at from public.unit_resources ur
               left join public.unit_resource_progress pr on pr.resource_id = ur.id and pr.user_id = uid
               where ur.unit_id = u.id and ur.status = 'published' order by case ur.kind when 'mindmap' then 0 else 1 end, ur.sort loop
        st := case when r.completed_at is not null then 'done' when not req_ok then 'locked' else 'new' end;
        res_tot := res_tot + 1; if st = 'done' then res_done := res_done + 1; end if;
        if r.required and st <> 'done' then res_ok := false; end if;
        rs := rs || jsonb_build_object('id', r.id, 'kind', r.kind, 'title', r.title, 'required', r.required, 'state', st, 'completed_at', r.completed_at);
      end loop;
      unit_done := req_ok and res_ok and (ut > 0 or res_tot > 0);
      tot_l := tot_l + ut; done_l := done_l + ud; res_all := res_all + res_tot; res_all_done := res_all_done + res_done; units_tot := units_tot + 1; if unit_done then units_done := units_done + 1; end if;
      ucomp := ucomp || jsonb_build_object(u.id, req_ok and res_ok);
      ux := ux || jsonb_build_object('id', u.id, 'title', u.title, 'sort', u.sort, 'lessons', ls, 'lessons_total', ut, 'lessons_done', ud, 'complete', unit_done, 'lessons_complete', req_ok and ut > 0, 'resources', rs,
                                     'state', case when ut = 0 and res_tot = 0 then 'empty' when unit_done then 'done' when ud > 0 or res_done > 0 then 'progress' else 'new' end);
    end loop;
  end if;

  -- stage 2 + 3: assessment states and locks
  select not exists (select 1 from jsonb_array_elements(ex) z where z ->> 'kind' = 'domain' and not (z ->> 'passed')::boolean) into all_dom;
  for ej in select value from jsonb_array_elements(ex) loop
    lock_r := null;
    if ej ->> 'kind' = 'full' then
      if not all_dom then lock_r := 'domain_tests'; end if;
    elsif v_full and ej ->> 'link' = 'explicit' and not coalesce((ucomp ->> (ej ->> 'unit_id'))::boolean, true) then lock_r := 'lessons';
    end if;
    st := case when (ej ->> 'passed')::boolean then 'passed' when lock_r is not null then 'locked' when (ej ->> 'in_progress')::boolean then 'progress'
               when (ej ->> 'attempts_used')::int > 0 then 'attempted' else 'new' end;
    if ej ->> 'kind' = 'domain' then dom_tot := dom_tot + 1; if st = 'passed' then dom_pass := dom_pass + 1; end if;
    else full_tot := full_tot + 1; if st = 'passed' then full_pass := full_pass + 1; end if; end if;
    exo := exo || (ej || jsonb_build_object('status', st, 'lock_reason', lock_r,
      'attempts_left', case when ej ->> 'max_attempts' is null then null else greatest(0, (ej ->> 'max_attempts')::int - (ej ->> 'attempts_used')::int) end,
      'closed', ((ej ->> 'available_to') is not null and (ej ->> 'available_to')::timestamptz < now()),
      'not_open', ((ej ->> 'available_from') is not null and (ej ->> 'available_from')::timestamptz > now())));
  end loop;

  -- next recommended activity, in roadmap order: unit lessons, the unit's tests, then unlinked domain tests, then full exams
  for u in select value ->> 'id' id from jsonb_array_elements(ux) loop
    exit when nxt is not null;
    for l in select (x ->> 'idx')::int idx, x ->> 'title' title, x ->> 'state' state from jsonb_array_elements((select y -> 'lessons' from jsonb_array_elements(ux) y where y ->> 'id' = u.id)) x loop
      if l.state in ('new', 'progress') then nxt := jsonb_build_object('type', 'lesson', 'unit', u.id, 'idx', l.idx, 'title', l.title, 'resume', l.state = 'progress'); exit; end if;
    end loop;
    if nxt is null then
      select jsonb_build_object('type', 'resource', 'id', z ->> 'id', 'kind', z ->> 'kind', 'title', z ->> 'title') into nxt
        from jsonb_array_elements((select y -> 'resources' from jsonb_array_elements(ux) y where y ->> 'id' = u.id)) z where z ->> 'state' = 'new' limit 1;
    end if;
    if nxt is null then
      select jsonb_build_object('type', 'exam', 'id', z ->> 'id', 'title', z ->> 'title', 'resume', z ->> 'status' = 'progress') into nxt
        from jsonb_array_elements(exo) z where z ->> 'unit_id' = u.id and z ->> 'kind' = 'domain' and z ->> 'status' in ('new', 'attempted', 'progress') limit 1;
    end if;
  end loop;
  if nxt is null then
    select jsonb_build_object('type', 'exam', 'id', z ->> 'id', 'title', z ->> 'title', 'resume', z ->> 'status' = 'progress') into nxt
      from jsonb_array_elements(exo) z where z ->> 'kind' = 'domain' and z ->> 'status' in ('new', 'attempted', 'progress') order by (z ->> 'status' = 'progress') desc limit 1;
  end if;
  if nxt is null then
    select jsonb_build_object('type', 'exam', 'id', z ->> 'id', 'title', z ->> 'title', 'resume', z ->> 'status' = 'progress') into nxt
      from jsonb_array_elements(exo) z where z ->> 'kind' = 'full' and z ->> 'status' in ('new', 'attempted', 'progress') limit 1;
  end if;

  -- progress = completed ACTIVITIES (lessons + passed domain tests + passed full exams) / all activities; opened lessons never count
  pct_v := case when tot_l + res_all + dom_tot + full_tot = 0 then 0 else round(100.0 * (done_l + res_all_done + dom_pass + full_pass) / (tot_l + res_all + dom_tot + full_tot)) end;
  stage := case when v_full and ((tot_l > 0 and done_l < tot_l) or exists (select 1 from jsonb_array_elements(ux) q2, jsonb_array_elements(q2 -> 'resources') q3 where (q3 ->> 'required')::boolean and q3 ->> 'state' <> 'done')) then 1 when dom_tot > 0 and dom_pass < dom_tot then 2 when full_tot > 0 and full_pass < full_tot then 3 when tot_l + res_all + dom_tot + full_tot > 0 then 4 else 1 end;

  return jsonb_build_object('program', p_program, 'lessons_enabled', v_full, 'units', ux, 'exams', exo, 'next', nxt, 'stage', stage,
    'totals', jsonb_build_object('pct', pct_v, 'units_total', units_tot, 'units_done', units_done, 'lessons_total', tot_l, 'lessons_done', done_l, 'resources_total', res_all, 'resources_done', res_all_done,
      'domain_total', dom_tot, 'domain_passed', dom_pass, 'full_total', full_tot, 'full_passed', full_pass));
end $$;
revoke execute on function public.study_plan(text) from public, anon, service_role;
grant execute on function public.study_plan(text) to authenticated;
