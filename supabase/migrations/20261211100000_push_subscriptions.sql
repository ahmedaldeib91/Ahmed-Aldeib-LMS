-- Web Push device subscriptions (PWA phase 5). One row per browser/device endpoint.
-- Learners can only see/insert/delete THEIR OWN rows; admins can read counts. Sending is done by the push-send Edge Function (service role).
-- Rollback: drop table if exists public.push_subscriptions;
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  lang text not null default 'ar' check (lang in ('ar','en')),
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;

drop policy if exists "push_own_select" on public.push_subscriptions;
drop policy if exists "push_own_insert" on public.push_subscriptions;
drop policy if exists "push_own_update" on public.push_subscriptions;
drop policy if exists "push_own_delete" on public.push_subscriptions;
drop policy if exists "push_admin_select" on public.push_subscriptions;
create policy "push_own_select" on public.push_subscriptions for select to authenticated using (auth.uid() = user_id);
create policy "push_own_insert" on public.push_subscriptions for insert to authenticated with check (auth.uid() = user_id);
create policy "push_own_update" on public.push_subscriptions for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "push_own_delete" on public.push_subscriptions for delete to authenticated using (auth.uid() = user_id);
create policy "push_admin_select" on public.push_subscriptions for select to authenticated using (public.is_admin());

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
