-- LIVE SNAPSHOT 2026-12-01: RLS enablement and every policy in schema public (from pg_policies).
-- Includes the quiz_content_read change from migration 20261201130000
-- and the lesson_progress / lesson_opens changes from migration 20261202100000.
-- System Administration tables (RLS on, admin-read-only SELECT policies, no write policies) are in 06_sysadmin.sql:
--   audit_logs_admin_read, platform_settings_admin_read, platform_settings_history_admin_read,
--   integrations_admin_read, integration_events_admin_read, dev_versions_admin_read, dev_reports_admin_read.

alter table public.articles enable row level security;
alter table public.certificate_settings enable row level security;
alter table public.certificates enable row level security;
alter table public.course_access enable row level security;
alter table public.course_groups enable row level security;
alter table public.course_units enable row level security;
alter table public.courses enable row level security;
alter table public.email_log enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exams enable row level security;
alter table public.group_members enable row level security;
alter table public.lesson_content enable row level security;
alter table public.lesson_opens enable row level security;
alter table public.lesson_outline enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.profiles enable row level security;
alter table public.program_courses enable row level security;
alter table public.qb_questions enable row level security;
alter table public.qb_scenarios enable row level security;
alter table public.quiz_content enable row level security;
alter table public.quiz_results enable row level security;
alter table public.seb_settings enable row level security;
alter table public.subscription_events enable row level security;
alter table public.subscriptions enable row level security;

create policy admin_articles_all on public.articles as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());
create policy articles_public_read on public.articles as permissive for select to anon, authenticated
  using (is_published);
create policy cs_admin on public.certificate_settings as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());
create policy cs_read on public.certificate_settings as permissive for select to authenticated
  using (true);
create policy cert_admin on public.certificates as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());
create policy cert_own on public.certificates as permissive for select to authenticated
  using ((user_id = auth.uid()));
create policy course_access_read on public.course_access as permissive for select to anon, authenticated
  using (true);
create policy groups_admin on public.course_groups as permissive for all to public
  using (is_admin())
  with check (is_admin());
create policy groups_member_read on public.course_groups as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM group_members m
  WHERE ((m.group_id = course_groups.id) AND (m.user_id = auth.uid())))));
create policy course_units_auth on public.course_units as permissive for select to authenticated
  using ((is_admin() OR unit_public(course_id)));
create policy course_units_public on public.course_units as permissive for select to anon
  using (unit_public(course_id));
create policy courses_auth on public.courses as permissive for select to authenticated
  using (((status = 'published'::text) OR is_admin()));
create policy courses_public on public.courses as permissive for select to anon
  using ((status = 'published'::text));
create policy email_log_admin_read on public.email_log as permissive for select to authenticated
  using (( SELECT is_admin() AS is_admin));
create policy exam_attempts_admin_read on public.exam_attempts as permissive for select to authenticated
  using (is_admin());
create policy exam_q_admin on public.exam_questions as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());
create policy exams_admin on public.exams as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());
create policy gmembers_admin on public.group_members as permissive for all to public
  using (is_admin())
  with check (is_admin());
create policy gmembers_own on public.group_members as permissive for select to public
  using ((user_id = auth.uid()));
create policy lesson_content_read on public.lesson_content as permissive for select to authenticated
  using ((has_course_access(course_id) AND lesson_visible(course_id, lesson_idx)));
create policy lesson_outline_auth on public.lesson_outline as permissive for select to authenticated
  using ((is_admin() OR ((status = 'published'::text) AND (NOT hidden) AND unit_public(course_id))));
create policy lesson_outline_public on public.lesson_outline as permissive for select to anon
  using (((status = 'published'::text) AND (NOT hidden) AND unit_public(course_id)));
create policy admin_read_progress on public.lesson_progress as permissive for select to authenticated
  using (is_admin());
create policy progress_own_read on public.lesson_progress as permissive for select to authenticated
  using ((auth.uid() = user_id));
create policy lesson_opens_own_read on public.lesson_opens as permissive for select to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin)));
create policy admin_read_profiles on public.profiles as permissive for select to authenticated
  using (is_admin());
create policy profiles_select_own on public.profiles as permissive for select to authenticated
  using ((auth.uid() = id));
create policy profiles_update_own on public.profiles as permissive for update to authenticated
  using ((auth.uid() = id))
  with check ((auth.uid() = id));
create policy program_courses_read on public.program_courses as permissive for select to anon, authenticated
  using (true);
create policy qb_q_admin on public.qb_questions as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());
create policy qb_scen_admin on public.qb_scenarios as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());
create policy quiz_content_read on public.quiz_content as permissive for select to authenticated
  using (( SELECT is_admin() AS is_admin));
create policy admin_read_quiz on public.quiz_results as permissive for select to authenticated
  using (is_admin());
create policy quiz_own on public.quiz_results as permissive for all to authenticated
  using ((auth.uid() = user_id))
  with check (((auth.uid() = user_id) AND is_active() AND has_course_access(course_id)));
create policy seb_admin on public.seb_settings as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());
create policy subs_events_read on public.subscription_events as permissive for select to authenticated
  using (is_admin());
create policy subs_read on public.subscriptions as permissive for select to authenticated
  using (((user_id = auth.uid()) OR is_admin()));
