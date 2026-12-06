-- الأنشطة: خريطة ذهنية منظّمة (map jsonb) + قائمة أنشطة الدورة للمتدرب
alter table public.unit_resources add column if not exists map jsonb;
alter table public.unit_resources drop constraint if exists unit_resources_map_check;
alter table public.unit_resources add constraint unit_resources_map_check check (map is null or (jsonb_typeof(map) = 'object' and pg_column_size(map) <= 60000));
alter table public.unit_resources drop constraint if exists unit_resources_mm_url;
alter table public.unit_resources add constraint unit_resources_mm_url check (kind <> 'mindmap' or status = 'draft' or url is not null or map is not null);

create or replace function public.unit_resource_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public','pg_temp' as $f$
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
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'title', r.title, 'url', r.url, 'cards', r.cards, 'map', r.map, 'required', r.required, 'unit_id', r.unit_id, 'unit_title', u.title, 'program', prog,
    'done', exists (select 1 from public.unit_resource_progress pr where pr.resource_id = r.id and pr.user_id = uid));
end $f$;

create or replace function public.course_activities(p_program text) returns jsonb
language plpgsql stable security definer set search_path to 'public','pg_temp' as $f$
declare uid uuid := auth.uid(); adm boolean;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not public.is_active() then raise exception 'account suspended' using errcode = '42501'; end if;
  adm := public.is_admin();
  if not adm and not public._has_full_scope(uid, p_program) then raise exception 'no access' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('unit_id', cu.course_id, 'title', cu.title,
      'resources', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'title', r.title, 'required', r.required,
          'ready', adm or public._unit_lessons_done(uid, cu.course_id),
          'done', exists (select 1 from public.unit_resource_progress pr where pr.resource_id = r.id and pr.user_id = uid)) order by r.sort)
        from public.unit_resources r where r.unit_id = cu.course_id and r.status = 'published'), '[]'::jsonb)) order by pc.sort)
    from public.program_courses pc join public.course_units cu on cu.course_id = pc.course_id
    where pc.program_id = p_program and not cu.hidden), '[]'::jsonb);
end $f$;
revoke all on function public.course_activities(text) from public, anon;
grant execute on function public.course_activities(text) to authenticated;
