-- منهج الدورات تُديره لوحة المدير: العناوين عامة، ونص الدروس والأسئلة للمشتركين فقط.
-- شغّل بعد content.sql. البذرة الأولية أُخذت من js/data.js المنشور (عبر امتداد http مؤقت).

alter table public.course_access add column if not exists available boolean not null default false;
update public.course_access set available = true where program_id in ('pmp', 'capm');
alter table public.program_courses add column if not exists sort int not null default 0;
update public.program_courses set sort = case course_id when 'pm101' then 1 when 'pm201' then 2 when 'pm301' then 3 else 4 end where sort = 0;

create table if not exists public.course_units (
  course_id text primary key,
  title text not null,
  level text not null default 'مبتدئ',
  hours numeric not null default 0,
  color text not null default '#1d4ed8',
  summary text not null default '',
  outcomes jsonb not null default '[]'::jsonb,
  sort int not null default 0
);
create table if not exists public.lesson_outline (
  course_id text not null,
  lesson_idx int not null check (lesson_idx >= 0),
  title text not null,
  mins int not null default 10,
  primary key (course_id, lesson_idx)
);
alter table public.course_units enable row level security;
alter table public.lesson_outline enable row level security;
drop policy if exists "course_units_read" on public.course_units;
create policy "course_units_read" on public.course_units for select to anon, authenticated using (true);
drop policy if exists "lesson_outline_read" on public.lesson_outline;
create policy "lesson_outline_read" on public.lesson_outline for select to anon, authenticated using (true);
revoke all on public.course_units, public.lesson_outline from anon, authenticated;
grant select on public.course_units, public.lesson_outline to anon, authenticated;
grant select on public.course_access to anon, authenticated;

-- عدد الأسئلة فقط (عام) دون كشف الأسئلة
create or replace function public.quiz_counts() returns table (course_id text, n bigint)
language sql stable security definer set search_path = public as $fn$
  select q.course_id, count(*) from public.quiz_content q group by q.course_id;
$fn$;
revoke execute on function public.quiz_counts() from public;
grant execute on function public.quiz_counts() to anon, authenticated;

-- بذرة أولية (تُنفَّذ مرة واحدة)
insert into public.lesson_outline (course_id, lesson_idx, title, mins)
  select course_id, lesson_idx, title, mins from public.lesson_content on conflict do nothing;

-- ====== دوال المدير ======
create or replace function public.admin_save_unit(
  p_id text, p_title text, p_level text, p_hours numeric, p_color text, p_summary text, p_outcomes jsonb, p_program text
) returns text
language plpgsql security definer set search_path = public as $fn$
declare v_id text := nullif(btrim(coalesce(p_id, '')), ''); v_sort int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if nullif(btrim(coalesce(p_title, '')), '') is null then raise exception 'title required'; end if;
  if p_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid color'; end if;
  if p_outcomes is null or jsonb_typeof(p_outcomes) <> 'array' then raise exception 'outcomes must be an array'; end if;
  if p_hours < 0 or p_hours > 500 then raise exception 'invalid hours'; end if;
  if v_id is null then v_id := 'u' || substr(md5(random()::text || clock_timestamp()::text), 1, 8); end if;
  if v_id !~ '^[a-z0-9]{3,20}$' then raise exception 'invalid id'; end if;
  insert into public.course_units (course_id, title, level, hours, color, summary, outcomes, sort)
  values (v_id, btrim(p_title), coalesce(nullif(btrim(p_level), ''), 'مبتدئ'), p_hours, p_color, coalesce(p_summary, ''), p_outcomes,
          (select coalesce(max(sort), 0) + 1 from public.course_units))
  on conflict (course_id) do update set title = excluded.title, level = excluded.level, hours = excluded.hours, color = excluded.color,
    summary = excluded.summary, outcomes = excluded.outcomes;
  if p_program is not null then
    if not exists (select 1 from public.course_access where program_id = p_program) then raise exception 'program not found'; end if;
    insert into public.program_courses (program_id, course_id, sort)
    values (p_program, v_id, (select coalesce(max(sort), 0) + 1 from public.program_courses where program_id = p_program))
    on conflict do nothing;
  end if;
  return v_id;
end
$fn$;

create or replace function public.admin_unlink_unit(p_program text, p_course text) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  delete from public.program_courses where program_id = p_program and course_id = p_course;
end
$fn$;

create or replace function public.admin_save_lessons(p_course text, p_lessons jsonb) returns void
language plpgsql security definer set search_path = public as $fn$
declare e jsonb; i int := 0;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.course_units where course_id = p_course) then raise exception 'unit not found'; end if;
  if p_lessons is null or jsonb_typeof(p_lessons) <> 'array' or jsonb_array_length(p_lessons) > 100 then raise exception 'invalid lessons'; end if;
  for e in select * from jsonb_array_elements(p_lessons) loop
    if nullif(btrim(coalesce(e ->> 'title', '')), '') is null or length(e ->> 'title') > 200 then raise exception 'lesson title invalid'; end if;
    if length(coalesce(e ->> 'html', '')) > 200000 then raise exception 'lesson too large'; end if;
    if coalesce((e ->> 'mins')::int, 0) not between 1 and 600 then raise exception 'invalid minutes'; end if;
  end loop;
  delete from public.lesson_outline where course_id = p_course;
  delete from public.lesson_content where course_id = p_course;
  for e in select * from jsonb_array_elements(p_lessons) loop
    insert into public.lesson_outline (course_id, lesson_idx, title, mins) values (p_course, i, btrim(e ->> 'title'), (e ->> 'mins')::int);
    insert into public.lesson_content (course_id, lesson_idx, title, mins, html) values (p_course, i, btrim(e ->> 'title'), (e ->> 'mins')::int, coalesce(e ->> 'html', ''));
    i := i + 1;
  end loop;
end
$fn$;

create or replace function public.admin_save_quiz(p_course text, p_quiz jsonb) returns void
language plpgsql security definer set search_path = public as $fn$
declare e jsonb; i int := 0; n int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.course_units where course_id = p_course) then raise exception 'unit not found'; end if;
  if p_quiz is null or jsonb_typeof(p_quiz) <> 'array' or jsonb_array_length(p_quiz) > 100 then raise exception 'invalid quiz'; end if;
  for e in select * from jsonb_array_elements(p_quiz) loop
    if nullif(btrim(coalesce(e ->> 'q', '')), '') is null then raise exception 'question text required'; end if;
    if jsonb_typeof(e -> 'options') <> 'array' then raise exception 'options required'; end if;
    n := jsonb_array_length(e -> 'options');
    if n < 2 or n > 6 then raise exception 'options must be 2-6'; end if;
    if coalesce((e ->> 'answer')::int, -1) not between 0 and n - 1 then raise exception 'invalid answer'; end if;
  end loop;
  delete from public.quiz_content where course_id = p_course;
  for e in select * from jsonb_array_elements(p_quiz) loop
    insert into public.quiz_content (course_id, q_idx, q, options, answer, why)
    values (p_course, i, btrim(e ->> 'q'), e -> 'options', (e ->> 'answer')::int, coalesce(e ->> 'why', ''));
    i := i + 1;
  end loop;
end
$fn$;

create or replace function public.admin_set_program_available(p_program text, p_available boolean) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.course_access set available = p_available, updated_at = now() where program_id = p_program;
  if not found then raise exception 'program not found'; end if;
end
$fn$;

revoke execute on function public.admin_save_unit(text, text, text, numeric, text, text, jsonb, text),
  public.admin_unlink_unit(text, text), public.admin_save_lessons(text, jsonb), public.admin_save_quiz(text, jsonb),
  public.admin_set_program_available(text, boolean) from public, anon;
grant execute on function public.admin_save_unit(text, text, text, numeric, text, text, jsonb, text),
  public.admin_unlink_unit(text, text), public.admin_save_lessons(text, jsonb), public.admin_save_quiz(text, jsonb),
  public.admin_set_program_available(text, boolean) to authenticated;
