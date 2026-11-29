-- مساحة عمل إدارة المستخدمين: حالة الحساب + دوال إدارية آمنة (security definer تتحقق من is_admin()).
-- شغّل هذا الملف مرة واحدة بعد admin.sql.

alter table public.profiles add column if not exists status text not null default 'active';
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check check (status in ('active', 'suspended'));

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $fn$
  select coalesce((select status = 'active' from public.profiles where id = auth.uid()), true);
$fn$;
revoke execute on function public.is_active() from public, anon;
grant execute on function public.is_active() to authenticated;

-- الحساب الموقوف لا يستطيع كتابة تقدمه أو نتائجه
drop policy if exists "progress_own" on public.lesson_progress;
create policy "progress_own" on public.lesson_progress for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id and public.is_active());
drop policy if exists "quiz_own" on public.quiz_results;
create policy "quiz_own" on public.quiz_results for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id and public.is_active());

create or replace function public.admin_set_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if new_role not in ('learner', 'admin') then raise exception 'invalid role'; end if;
  if target = auth.uid() and new_role <> 'admin' then raise exception 'cannot demote yourself'; end if;
  update public.profiles set role = new_role where id = target;
end
$fn$;

create or replace function public.admin_set_status(target uuid, new_status text) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if new_status not in ('active', 'suspended') then raise exception 'invalid status'; end if;
  if target = auth.uid() then raise exception 'cannot change your own status'; end if;
  update public.profiles set status = new_status where id = target;
end
$fn$;

create or replace function public.admin_update_profile(target uuid, new_name text) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.profiles set full_name = nullif(btrim(new_name), '') where id = target;
end
$fn$;

create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if target = auth.uid() then raise exception 'cannot delete yourself'; end if;
  if exists (select 1 from public.profiles where id = target and role = 'admin') then raise exception 'demote the admin first'; end if;
  delete from auth.users where id = target;
end
$fn$;

revoke execute on function public.admin_set_role(uuid, text), public.admin_set_status(uuid, text),
  public.admin_update_profile(uuid, text), public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_set_role(uuid, text), public.admin_set_status(uuid, text),
  public.admin_update_profile(uuid, text), public.admin_delete_user(uuid) to authenticated;
