-- Fix: _setting_validate used a regex repetition {0,300}; PostgreSQL caps repetition counts at 255, so any
-- non-https URL value raised "invalid regular expression" instead of a clean validation message.
-- The function definition is patched in place (only that quantifier changes). The file
-- 20261202120100_platform_settings.sql already contains the corrected text for fresh replays.
-- Rollback: not needed (the previous text was broken for that branch).
do $$
declare def text;
begin
  def := pg_get_functiondef('public._setting_validate(text, jsonb)'::regprocedure);
  if position('{0,300}' in def) = 0 then return; end if;
  execute replace(def, '{0,300}', '{0,255}');
end $$;
revoke execute on function public._setting_validate(text, jsonb) from public, anon, authenticated, service_role;
