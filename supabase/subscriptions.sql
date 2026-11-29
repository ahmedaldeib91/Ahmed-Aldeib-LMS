-- ملاحظة: الاشتراكات صارت مرتبطة بالبرامج؛ شغّل subscriptions-programs.sql بعد هذا الملف.
-- إدارة الاشتراكات: وصول المتعلمين إلى الدورات يُفرض من قاعدة البيانات.
-- شغّل هذا الملف مرة واحدة بعد admin-workspace.sql.
-- الحالات المخزّنة: active | pending | cancelled. "منتهي" حالة محسوبة (active وتاريخ الانتهاء مضى).

create table if not exists public.course_access (
  course_id text primary key,
  requires_subscription boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.course_access (course_id) values ('pm101'), ('pm201'), ('pm301'), ('pm401')
  on conflict (course_id) do nothing;
alter table public.course_access enable row level security;
drop policy if exists "course_access_read" on public.course_access;
create policy "course_access_read" on public.course_access for select to anon, authenticated using (true);
revoke insert, update, delete on public.course_access from anon, authenticated;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id text not null references public.course_access (course_id),
  plan text not null default 'manual',
  status text not null default 'active' check (status in ('active', 'pending', 'cancelled')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_dates check (expires_at is null or expires_at > starts_at)
);
-- اشتراك واحد غير ملغى لكل (متعلم، دورة): يمنع التكرار، والتجديد يمدّد نفس السجل
create unique index if not exists subscriptions_one_open
  on public.subscriptions (user_id, course_id) where status <> 'cancelled';
create index if not exists subscriptions_course_idx on public.subscriptions (course_id);

create table if not exists public.subscription_events (
  id bigserial primary key,
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  actor uuid,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists subscription_events_sub_idx on public.subscription_events (subscription_id, created_at desc);

alter table public.subscriptions enable row level security;
alter table public.subscription_events enable row level security;
revoke insert, update, delete on public.subscriptions, public.subscription_events from anon, authenticated;
drop policy if exists "subs_read" on public.subscriptions;
create policy "subs_read" on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists "subs_events_read" on public.subscription_events;
create policy "subs_events_read" on public.subscription_events for select to authenticated using (public.is_admin());

-- هل يملك المستخدم الحالي وصولًا لهذه الدورة؟ (المدير دائمًا، والدورة غير المقيّدة للجميع)
create or replace function public.has_course_access(p_course text) returns boolean
language sql stable security definer set search_path = public as $fn$
  select public.is_admin()
    or not coalesce((select requires_subscription from public.course_access where course_id = p_course), false)
    or exists (
      select 1 from public.subscriptions s
      where s.user_id = auth.uid() and s.course_id = p_course and s.status = 'active'
        and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now())
    );
$fn$;
revoke execute on function public.has_course_access(text) from public, anon;
grant execute on function public.has_course_access(text) to authenticated;

-- حالة الوصول لكل الدورات للمستخدم الحالي (تُستخدم لقفل الواجهة فقط؛ الفرض الحقيقي في السياسات)
create or replace function public.course_access_status()
returns table (course_id text, requires_subscription boolean, allowed boolean, expires_at timestamptz)
language sql stable security definer set search_path = public as $fn$
  select c.course_id, c.requires_subscription, public.has_course_access(c.course_id),
    (select max(s.expires_at) from public.subscriptions s
       where s.user_id = auth.uid() and s.course_id = c.course_id and s.status = 'active')
  from public.course_access c order by c.course_id;
$fn$;
revoke execute on function public.course_access_status() from public, anon;
grant execute on function public.course_access_status() to authenticated;

-- الكتابة في التقدم والاختبارات مشروطة بحساب نشط ووصول للدورة
drop policy if exists "progress_own" on public.lesson_progress;
create policy "progress_own" on public.lesson_progress for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and public.is_active() and public.has_course_access(course_id));
drop policy if exists "quiz_own" on public.quiz_results;
create policy "quiz_own" on public.quiz_results for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and public.is_active() and public.has_course_access(course_id));

-- ====== دوال المدير (كلها تتحقق من is_admin() وتسجّل الحدث) ======
create or replace function public.admin_add_subscription(
  p_user uuid, p_course text, p_plan text, p_starts timestamptz, p_expires timestamptz, p_status text, p_notes text
) returns uuid
language plpgsql security definer set search_path = public as $fn$
declare v_id uuid; v_start timestamptz := coalesce(p_starts, now());
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'user not found'; end if;
  if not exists (select 1 from public.course_access where course_id = p_course) then raise exception 'course not found'; end if;
  if coalesce(p_status, 'active') not in ('active', 'pending') then raise exception 'invalid status'; end if;
  if p_expires is not null and p_expires <= v_start then raise exception 'expiry must be after start'; end if;
  if exists (select 1 from public.subscriptions where user_id = p_user and course_id = p_course and status <> 'cancelled') then
    raise exception 'duplicate subscription';
  end if;
  insert into public.subscriptions (user_id, course_id, plan, status, starts_at, expires_at, notes, created_by)
  values (p_user, p_course, coalesce(nullif(btrim(p_plan), ''), 'manual'), coalesce(p_status, 'active'), v_start, p_expires,
          nullif(btrim(p_notes), ''), auth.uid())
  returning id into v_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (v_id, auth.uid(), 'created', jsonb_build_object('course', p_course, 'starts_at', v_start, 'expires_at', p_expires, 'status', coalesce(p_status, 'active')));
  return v_id;
end
$fn$;

create or replace function public.admin_update_subscription(
  p_id uuid, p_plan text, p_starts timestamptz, p_expires timestamptz, p_status text, p_notes text
) returns void
language plpgsql security definer set search_path = public as $fn$
declare s public.subscriptions;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.status = 'cancelled' then raise exception 'subscription is cancelled'; end if;
  if p_status not in ('active', 'pending') then raise exception 'invalid status'; end if;
  if p_starts is null then raise exception 'start required'; end if;
  if p_expires is not null and p_expires <= p_starts then raise exception 'expiry must be after start'; end if;
  update public.subscriptions set plan = coalesce(nullif(btrim(p_plan), ''), plan), starts_at = p_starts, expires_at = p_expires,
    status = p_status, notes = nullif(btrim(p_notes), ''), updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), 'updated', jsonb_build_object(
    'from', jsonb_build_object('starts_at', s.starts_at, 'expires_at', s.expires_at, 'status', s.status),
    'to', jsonb_build_object('starts_at', p_starts, 'expires_at', p_expires, 'status', p_status)));
end
$fn$;

-- تمديد/تجديد: يغيّر تاريخ الانتهاء في نفس السجل (لا سجل مكرّر) ويحافظ على التقدم
create or replace function public.admin_extend_subscription(p_id uuid, p_new_expires timestamptz) returns void
language plpgsql security definer set search_path = public as $fn$
declare s public.subscriptions; v_renew boolean;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.status = 'cancelled' then raise exception 'subscription is cancelled'; end if;
  if p_new_expires is null then raise exception 'expiry required'; end if;
  v_renew := s.expires_at is not null and s.expires_at <= now();
  if p_new_expires <= now() or (s.expires_at is not null and p_new_expires <= s.expires_at and not v_renew) then
    raise exception 'new expiry must be later';
  end if;
  update public.subscriptions set expires_at = p_new_expires, status = case when s.status = 'pending' then 'pending' else 'active' end,
    updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), case when v_renew then 'renewed' else 'extended' end,
          jsonb_build_object('from', s.expires_at, 'to', p_new_expires));
end
$fn$;

create or replace function public.admin_cancel_subscription(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $fn$
declare s public.subscriptions;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  if s.status = 'cancelled' then raise exception 'already cancelled'; end if;
  update public.subscriptions set status = 'cancelled', updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), 'cancelled', jsonb_build_object('reason', nullif(btrim(p_reason), ''), 'from', s.status));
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
  if exists (select 1 from public.subscriptions where user_id = s.user_id and course_id = s.course_id and status <> 'cancelled' and id <> p_id) then
    raise exception 'duplicate subscription';
  end if;
  v_exp := coalesce(p_expires, s.expires_at);
  if v_exp is not null and v_exp <= now() then raise exception 'new expiry must be later'; end if;
  update public.subscriptions set status = 'active', expires_at = v_exp, updated_at = now() where id = p_id;
  insert into public.subscription_events (subscription_id, actor, action, details)
  values (p_id, auth.uid(), 'reactivated', jsonb_build_object('expires_at', v_exp));
end
$fn$;

create or replace function public.admin_set_course_access(p_course text, p_required boolean) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.course_access set requires_subscription = p_required, updated_at = now() where course_id = p_course;
  if not found then raise exception 'course not found'; end if;
end
$fn$;

revoke execute on function
  public.admin_add_subscription(uuid, text, text, timestamptz, timestamptz, text, text),
  public.admin_update_subscription(uuid, text, timestamptz, timestamptz, text, text),
  public.admin_extend_subscription(uuid, timestamptz),
  public.admin_cancel_subscription(uuid, text),
  public.admin_reactivate_subscription(uuid, timestamptz),
  public.admin_set_course_access(text, boolean)
  from public, anon;
grant execute on function
  public.admin_add_subscription(uuid, text, text, timestamptz, timestamptz, text, text),
  public.admin_update_subscription(uuid, text, timestamptz, timestamptz, text, text),
  public.admin_extend_subscription(uuid, timestamptz),
  public.admin_cancel_subscription(uuid, text),
  public.admin_reactivate_subscription(uuid, timestamptz),
  public.admin_set_course_access(text, boolean)
  to authenticated;

-- صلاحيات الجداول: قراءة فقط (الكتابة عبر الدوال أعلاه حصرًا)
revoke all on public.subscriptions, public.subscription_events, public.course_access from anon, authenticated;
grant select on public.subscriptions, public.subscription_events to authenticated;
grant select on public.course_access to anon, authenticated;
