-- The push-send Edge Function reads and prunes subscriptions with the service role; this project's default privileges do not grant it on new tables.
-- Rollback: revoke select, delete on public.push_subscriptions from service_role;
grant select, delete on public.push_subscriptions to service_role;
