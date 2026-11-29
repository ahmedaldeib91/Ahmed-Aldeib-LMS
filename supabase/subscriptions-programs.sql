-- الاشتراكات مرتبطة بالبرامج (PMP, CAPM, ...) وليس بالدورات القديمة.
-- شغّل بعد subscriptions.sql. آمن لأن جدول الاشتراكات كان فارغًا عند التنفيذ.

-- 1) من course_id إلى program_id
alter table public.subscriptions drop constraint if exists subscriptions_course_id_fkey;
delete from public.subscription_events;
delete from public.subscriptions;
do $m$ begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='course_access' and column_name='course_id') then
    alter table public.course_access rename column course_id to program_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='subscriptions' and column_name='course_id') then
    alter table public.subscriptions rename column course_id to program_id;
  end if;
end $m$;
delete from public.course_access;
insert into public.course_access (program_id) values ('pmp'), ('capm'), ('rmp'), ('acp'), ('pmicp'), ('pmocp');
alter table public.subscriptions add constraint subscriptions_program_id_fkey foreign key (program_id) references public.course_access (program_id);

-- 2) أي دورات (محتوى) يتضمنها كل برنامج
create table if not exists public.program_courses (
  program_id text not null references public.course_access (program_id) on delete cascade,
  course_id text not null,
  primary key (program_id, course_id)
);
delete from public.program_courses;
insert into public.program_courses (program_id, course_id) values
  ('pmp', 'pm101'), ('pmp', 'pm201'), ('pmp', 'pm301'), ('pmp', 'pm401'),
  ('capm', 'pm101'), ('capm', 'pm201');
alter table public.program_courses enable row level security;
drop policy if exists "program_courses_read" on public.program_courses;
create policy "program_courses_read" on public.program_courses for select to anon, authenticated using (true);
revoke all on public.program_courses from anon, authenticated;
grant select on public.program_courses to anon, authenticated;

-- 3) الدورة مقيّدة فقط إذا كانت كل البرامج التي تتضمنها تتطلب اشتراكًا
create or replace function public.course_gated(p_course text) returns boolean
language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.program_courses where course_id = p_course)
    and not exists (
      select 1 from public.program_courses pc join public.course_access ca on ca.program_id = pc.program_id
      where pc.course_id = p_course and not ca.requires_subscription);
$fn$;
revoke execute on function public.course_gated(text) from public, anon;
grant execute on function public.course_gated(text) to authenticated;

create or replace function public.has_course_access(p_course text) returns boolean
language sql stable security definer set search_path = public as $fn$
  select public.is_admin()
    or not public.course_gated(p_course)
    or exists (
      select 1 from public.subscriptions s join public.program_courses pc on pc.program_id = s.program_id
      where s.user_id = auth.uid() and pc.course_id = p_course and s.status = 'active'
        and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now()));
$fn$;
revoke execute on function public.has_course_access(text) from public, anon;
grant execute on function public.has_course_access(text) to authenticated;

create or replace function public.course_access_status()
returns table (course_id text, requires_subscription boolean, allowed boolean, expires_at timestamptz)
language sql stable security definer set search_path = public as $fn$
  select c.course_id, public.course_gated(c.course_id), public.has_course_access(c.course_id),
    (select max(s.expires_at) from public.subscriptions s join public.program_courses pc on pc.program_id = s.program_id
       where s.user_id = auth.uid() and pc.course_id = c.course_id and s.status = 'active')
  from (select distinct course_id from public.program_courses) c order by c.course_id;
$fn$;
revoke execute on function public.course_access_status() from public, anon;
grant execute on function public.course_access_status() to authenticated;

-- 4) دوال المدير بأسماء program
drop function if exists public.admin_add_subscription(uuid, text, text, timestamptz, timestamptz, text, text);
drop function if exists public.admin_set_course_access(text, boolean);

create or replace function public.admin_add_subscription(
  p_user uuid, p_program text, p_plan text, p_starts timestamptz, p_expires timestamptz, p_status text, p_notes text
) returns uuid
language plpgsql security definer set search_path = public as $fn$
declare v_id uuid; v_start timestamptz := coalesce(p_starts, now());
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'user not found'; end if;
  if not exists (select 1 from public.course_access where program_id = p_program) then raise exception 'program not found'; end if;
  if coalesce(p_status, 'active') not in ('active', 'pending') then raise exception 'invalid status'; end if;
  if p_expires is not null and p_expires <= v_start then raise exception 'expiry must be after start'; end if;
  if exists (select 1 from public.subscriptions where user_id = p_user and program_id = p_program and status <> 'cancelled') then
    raise exception 'duplicate subscription';
  end if;
  insert into public.subscriptions (user_id, program_id, plan, status, starts_at, expires_at, notes, created_by)
  values (p_user, p_program, coalesce(nullif(btrim(p_plan), ''), 'manual'), coalesce(p_status, 'active'), v_start, p_expires,
          nullif(btrim(p_notes), ''), auth.uid())
  returning id into v_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (v_id, auth.uid(), 'created', jsonb_build_object('program', p_program, 'starts_at', v_start, 'expires_at', p_expires, 'status', coalesce(p_status, 'active')));
  return v_id;
end
$fn$;

create or replace function public.admin_reactivate_subscription(p_id uuid, p_expires timestamptz) returns void
language plpgsql security definer set search_path = public as $fn$
declare s public.subscriptions; v_exp timestamptz;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.status <> 'cancelled' then raise exception 'not cancelled'; end if;
  if exists (select 1 from public.subscriptions where user_id = s.user_id and program_id = s.program_id and status <> 'cancelled' and id <> p_id) then
    raise exception 'duplicate subscription';
  end if;
  v_exp := coalesce(p_expires, s.expires_at);
  if v_exp is not null and v_exp <= now() then raise exception 'new expiry must be later'; end if;
  update public.subscriptions set status = 'active', expires_at = v_exp, updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), 'reactivated', jsonb_build_object('expires_at', v_exp));
end
$fn$;

create or replace function public.admin_set_program_access(p_program text, p_required boolean) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.course_access set requires_subscription = p_required, updated_at = now() where program_id = p_program;
  if not found then raise exception 'program not found'; end if;
end
$fn$;

revoke execute on function public.admin_add_subscription(uuid, text, text, timestamptz, timestamptz, text, text),
  public.admin_set_program_access(text, boolean) from public, anon;
grant execute on function public.admin_add_subscription(uuid, text, text, timestamptz, timestamptz, text, text),
  public.admin_set_program_access(text, boolean) to authenticated;
