-- Admin-controlled display settings of a course study plan (map). Display only: access/locking rules are unchanged.
create table if not exists public.study_plan_settings (
  program_id text primary key,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.study_plan_settings enable row level security;

create or replace function public.study_plan_settings_get(p_program text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select settings from public.study_plan_settings where program_id = p_program), '{}'::jsonb);
$$;

create or replace function public.admin_set_study_plan_settings(p_program text, p_settings jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.courses where id = p_program) then raise exception 'course not found'; end if;
  if jsonb_typeof(p_settings) <> 'object' or length(p_settings::text) > 20000 then raise exception 'bad settings'; end if;
  select settings into v_old from public.study_plan_settings where program_id = p_program;
  insert into public.study_plan_settings (program_id, settings) values (p_program, p_settings)
    on conflict (program_id) do update set settings = excluded.settings, updated_at = now();
  perform public._audit('update', 'courses', 'study_plan', p_program, p_program, null, v_old, p_settings);
  return p_settings;
end $$;

revoke all on function public.study_plan_settings_get(text), public.admin_set_study_plan_settings(text, jsonb) from public, anon;
grant execute on function public.study_plan_settings_get(text), public.admin_set_study_plan_settings(text, jsonb) to authenticated;
