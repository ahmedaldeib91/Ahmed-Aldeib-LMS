-- Retention: delete in-app notifications older than 90 days (the bell shows only the latest 20, so nothing visible is lost).
-- Runs daily 07:10 UTC (10:10 Libya). Rollback: select cron.unschedule('notif-purge'); drop function public.notif_purge_old();
create or replace function public.notif_purge_old()
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare c integer := 0;
begin
  delete from public.user_notifications where created_at < now() - interval '90 days';
  get diagnostics c = row_count;
  return c;
exception when others then raise warning 'notif: purge failed: %', sqlerrm; return 0;
end $$;
revoke all on function public.notif_purge_old() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from cron.job where jobname = 'notif-purge') then perform cron.unschedule('notif-purge'); end if;
  perform cron.schedule('notif-purge', '10 7 * * *', 'select public.notif_purge_old();');
end $$;
