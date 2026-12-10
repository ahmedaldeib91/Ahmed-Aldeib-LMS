-- Public (anon) read of the Google Analytics switch + measurement id so the site can load gtag only when
-- the admin turned it on. A GA4 measurement id is public by nature (it ships in every page source).
-- Rollback: drop function if exists public.public_analytics_config();
create or replace function public.public_analytics_config()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when i.enabled and (i.config->>'measurement_id') ~ '^G-[A-Z0-9]{4,20}$'
              then jsonb_build_object('enabled', true, 'measurement_id', i.config->>'measurement_id', 'anonymize_ip', coalesce((i.config->>'anonymize_ip')::boolean, true))
              else jsonb_build_object('enabled', false) end
    from public.integrations i where i.key = 'ga'
  union all select jsonb_build_object('enabled', false) where not exists (select 1 from public.integrations where key = 'ga')
  limit 1;
$$;
revoke all on function public.public_analytics_config() from public;
grant execute on function public.public_analytics_config() to anon, authenticated;
