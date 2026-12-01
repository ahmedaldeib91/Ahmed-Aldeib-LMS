-- security_hardening_2026_12b  (applied live 2026-12-01)
-- 1) anon/authenticated held TRUNCATE, TRIGGER, REFERENCES and MAINTAIN on public
--    tables (Supabase default ACL). TRUNCATE bypasses RLS entirely; MAINTAIN allows
--    LOCK TABLE / VACUUM. Not reachable through PostgREST today, but one future
--    SECURITY INVOKER function with dynamic SQL would make it a wipe-the-table bug.
--    None of these privileges is used by the site.
-- 2) quiz_content: learners with course access could SELECT the `answer` column
--    (the answer key) straight from REST. Unit quizzes were removed from the learner
--    UI (js/cloud.js loadContent no longer fetches them); only the admin editor and
--    the SECURITY DEFINER quiz_counts() read the table. Restrict to admins.
-- 3) Trigger-only / internal helper functions were EXECUTE-able by anon via RPC.
--    Trigger firing does not check EXECUTE; the helpers are only called from the
--    SECURITY DEFINER _finish_attempt (runs as owner).

-- (1) table privileges
revoke truncate, references, trigger, maintain on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables from anon, authenticated;

-- (2) answer key
drop policy if exists quiz_content_read on public.quiz_content;
create policy quiz_content_read on public.quiz_content
  for select to authenticated using ((select public.is_admin()));

-- (3) internal functions
revoke execute on function public._group_capacity() from public, anon, authenticated;
revoke execute on function public._group_code() from public, anon, authenticated;
revoke execute on function public._group_one_per_course() from public, anon, authenticated;
revoke execute on function public._group_touch() from public, anon, authenticated;

-- ROLLBACK:
-- grant truncate, references, trigger, maintain on all tables in schema public to anon, authenticated;
-- alter default privileges for role postgres in schema public grant truncate, references, trigger, maintain on tables to anon, authenticated;
-- drop policy if exists quiz_content_read on public.quiz_content;
-- create policy quiz_content_read on public.quiz_content for select to authenticated
--   using (has_course_access(course_id) and (is_admin() or unit_public(course_id)));
-- grant execute on function public._group_capacity(), public._group_code(), public._group_one_per_course(), public._group_touch() to public, anon, authenticated;
