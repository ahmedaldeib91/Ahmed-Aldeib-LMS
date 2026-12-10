-- Permanently deletes ONE subscription row (admin only). Its subscription_events rows go with it (ON DELETE CASCADE).
-- The learner's account, lesson progress, quiz results and certificates are NOT touched.
-- Rollback: drop function if exists public.admin_delete_subscription(uuid);
create or replace function public.admin_delete_subscription(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare s public.subscriptions;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'subscription not found'; end if;
  delete from public.subscriptions where id = p_id;
end $$;
revoke execute on function public.admin_delete_subscription(uuid) from public, anon;
grant execute on function public.admin_delete_subscription(uuid) to authenticated;
