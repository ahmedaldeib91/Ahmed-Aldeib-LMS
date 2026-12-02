-- LIVE SNAPSHOT addendum 2026-12-02: System Administration phase 3 (Integrations page).
-- Exact DDL applied to production as migration `integrations_ui` (file migrations/20261202130000_integrations_ui.sql).

-- System Administration, phase 3 (Integrations page) — backend additions.
--
-- 1. _integration_validate_config: MyPay gets one more allowed NON-secret key, "endpoint_url" (https only, same
--    rule as callback_url). Patched in place (only the mypay rule text changes; idempotent).
-- 2. admin_integration_events(p_key, p_limit, p_kind)  admin-only reader of integration_events (newest first,
--    1..200 rows, optional kind filter). SECURITY DEFINER, search_path pinned, EXECUTE: authenticated only.
-- 3. _integration_brevo_config()  service_role only. Returns the NON-secret Brevo settings that send-email may use
--    (sender_email, sender_name, reply_to_email, enabled). send-email prefers them and falls back to its env /
--    defaults when a value is null.
-- 4. Data: the brevo row was seeded with sender_email "no-reply@ahmedaldeib.ly" taken from project notes; it was
--    never used by send-email and is not confirmed as an active Brevo sender. Because send-email now prefers the
--    config value, keeping it would silently switch the production sender. It is removed ONLY if no admin has
--    edited the row yet (updated_by is null), so the effective sender stays exactly what it is today
--    (env BREVO_SENDER_EMAIL or the send-email default) until an admin sets one on the Integrations page.
--
-- Rollback:
--   drop function if exists public._integration_brevo_config();
--   drop function if exists public.admin_integration_events(text, int, text);
--   -- validate_config: re-run with replace('"endpoint_url":"https","callback_url":"https"', '"callback_url":"https"')
--   -- data: update public.integrations set config = config || '{"sender_email":"no-reply@ahmedaldeib.ly"}' where key = 'brevo';

-- ============================================================ 1. mypay endpoint_url
do $$
declare def text;
begin
  def := pg_get_functiondef('public._integration_validate_config(text, jsonb)'::regprocedure);
  if position('"endpoint_url":"https","callback_url":"https"' in def) > 0 then return; end if;
  if position('"callback_url":"https"' in def) = 0 then raise exception 'unexpected _integration_validate_config body'; end if;
  execute replace(def, '"callback_url":"https"', '"endpoint_url":"https","callback_url":"https"');
end $$;
revoke execute on function public._integration_validate_config(text, jsonb) from public, anon, authenticated, service_role;

-- ============================================================ 2. admin events reader
create or replace function public.admin_integration_events(p_key text, p_limit int default 50, p_kind text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.integrations where key = p_key) then raise exception 'unknown integration' using errcode = '22023'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(e) - 'integration_key' order by e.at desc)
      from (select * from public.integration_events e0
             where e0.integration_key = p_key and (p_kind is null or e0.kind = p_kind)
             order by e0.at desc
             limit greatest(1, least(coalesce(p_limit, 50), 200))) e), '[]'::jsonb);
end $$;
revoke execute on function public.admin_integration_events(text, int, text) from public, anon, service_role;
grant execute on function public.admin_integration_events(text, int, text) to authenticated;

-- ============================================================ 3. brevo settings for send-email (service role)
create or replace function public._integration_brevo_config()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('enabled', i.enabled,
                            'sender_email', i.config ->> 'sender_email',
                            'sender_name', i.config ->> 'sender_name',
                            'reply_to_email', i.config ->> 'reply_to_email')
    from public.integrations i where i.key = 'brevo';
$$;
revoke execute on function public._integration_brevo_config() from public, anon, authenticated;
grant execute on function public._integration_brevo_config() to service_role;

-- ============================================================ 4. drop the unconfirmed seeded sender
update public.integrations
   set config = (config - 'sender_email') || jsonb_build_object('notes',
         'Sender: set sender_email here only after it is an active Brevo sender; empty = send-email uses env BREVO_SENDER_EMAIL or its default'),
       updated_at = now()
 where key = 'brevo' and updated_by is null and config ->> 'sender_email' = 'no-reply@ahmedaldeib.ly';
