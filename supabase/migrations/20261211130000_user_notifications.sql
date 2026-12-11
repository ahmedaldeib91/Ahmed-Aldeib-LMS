-- In-app notification inbox (the bell). One row per learner per notification.
-- Learners can only READ their own rows, mark them read (read_at only) and delete them; rows are CREATED only by the push-send Edge Function (service role).
-- Texts are generic by design (no scores, answers or questions).
-- Rollback: drop table if exists public.user_notifications;
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 80),
  body text not null check (length(body) between 1 and 200),
  url text not null default '#/dashboard' check (url ~ '^#/[A-Za-z0-9/_?=&.-]{0,118}$'),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists user_notifications_user_idx on public.user_notifications(user_id, created_at desc);
alter table public.user_notifications enable row level security;

drop policy if exists "notif_own_select" on public.user_notifications;
drop policy if exists "notif_own_update" on public.user_notifications;
drop policy if exists "notif_own_delete" on public.user_notifications;
create policy "notif_own_select" on public.user_notifications for select to authenticated using (auth.uid() = user_id);
create policy "notif_own_update" on public.user_notifications for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "notif_own_delete" on public.user_notifications for delete to authenticated using (auth.uid() = user_id);

revoke all on public.user_notifications from anon, authenticated;
grant select, delete on public.user_notifications to authenticated;
grant update (read_at) on public.user_notifications to authenticated;
grant select, insert, delete on public.user_notifications to service_role;
