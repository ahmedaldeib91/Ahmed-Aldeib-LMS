-- LIVE SNAPSHOT 2026-12-01: privileges held by anon / authenticated in schema public
-- (from pg_class.relacl, information_schema.column_privileges, pg_proc.proacl).
-- service_role / postgres privileges are Supabase defaults and are not listed.
-- Anything not granted here is denied. Writes for learners go through RLS or
-- SECURITY DEFINER RPCs; every admin_* RPC checks is_admin() internally.

-- Default privileges for new tables created by postgres (after migration 20261201130000):
--   anon/authenticated get SELECT, INSERT, UPDATE, DELETE only (no TRUNCATE/REFERENCES/TRIGGER/MAINTAIN).
--   New tables MUST enable RLS (rls_auto_enable event trigger is present) and REVOKE what they do not need.

-- ===== tables =====
grant delete, insert, select, update on public.articles to authenticated;
grant delete, insert, select, update on public.certificate_settings to authenticated;
grant delete, insert, select, update on public.certificates to authenticated;
grant delete, insert, select, update on public.exam_questions to authenticated;
grant delete, insert, select, update on public.exams to authenticated;
grant select on public.lesson_progress to authenticated;  -- writes only via lesson_complete / lesson_progress_reset (migration 20261202100000)
grant select on public.lesson_opens to authenticated;     -- writes only via lesson_open / lesson_complete
grant delete, insert, select, update on public.qb_questions to authenticated;
grant delete, insert, select, update on public.qb_scenarios to authenticated;
grant delete, insert, select, update on public.quiz_results to authenticated;
grant delete, insert, select, update on public.seb_settings to authenticated;
grant select on public.articles to anon;
grant select on public.course_access to anon;
grant select on public.course_access to authenticated;
grant select on public.course_units to anon;
grant select on public.course_units to authenticated;
grant select on public.courses to anon;
grant select on public.courses to authenticated;
grant select on public.email_log to authenticated;
grant select on public.lesson_content to authenticated;
grant select on public.lesson_outline to anon;
grant select on public.lesson_outline to authenticated;
grant select on public.profiles to authenticated;
grant select on public.program_courses to anon;
grant select on public.program_courses to authenticated;
grant select on public.quiz_content to authenticated;
grant select on public.subscription_events to authenticated;
grant select on public.subscriptions to authenticated;
grant select, usage on public.certificate_seq to authenticated;

-- column-level: the only self-service profile write (js/dashboard.js). role/status/email are NOT writable.
grant update (city, country, full_name, phone) on public.profiles to authenticated;

-- not granted to anon/authenticated at all: exam_attempts, course_groups, group_members
-- (accessed only through SECURITY DEFINER RPCs).

-- ===== functions (EXECUTE) =====
-- Functions not listed here are executable only by postgres (and service_role where noted):
--   all _* internal helpers except the three pure helpers below, handle_new_user, rls_auto_enable,
--   email_queue_expiry_reminders; email_claim / email_mark -> service_role only.
grant execute on function public._grade_q(q jsonb, ans jsonb, scoring text) to anon;
grant execute on function public._grade_q(q jsonb, ans jsonb, scoring text) to authenticated;
grant execute on function public._in_region(px numeric, py numeric, r jsonb) to anon;
grant execute on function public._in_region(px numeric, py numeric, r jsonb) to authenticated;
grant execute on function public._ints(j jsonb) to anon;
grant execute on function public._ints(j jsonb) to authenticated;
grant execute on function public.admin_add_subscription(p_user uuid, p_program text, p_plan text, p_starts timestamp with time zone, p_expires timestamp with time zone, p_status text, p_notes text, p_scope text) to authenticated;
grant execute on function public.admin_cancel_subscription(p_id uuid, p_reason text) to authenticated;
grant execute on function public.admin_certificate_candidates(p_course text) to authenticated;
grant execute on function public.admin_create_course(p jsonb) to authenticated;
grant execute on function public.admin_delete_course(p_id text) to authenticated;
grant execute on function public.admin_delete_user(target uuid) to authenticated;
grant execute on function public.admin_duplicate_course(p_id text) to authenticated;
grant execute on function public.admin_exam_results(p_exam uuid) to authenticated;
grant execute on function public.admin_extend_subscription(p_id uuid, p_new_expires timestamp with time zone) to authenticated;
grant execute on function public.admin_learner_exam_results(p_user uuid) to authenticated;
grant execute on function public.admin_reactivate_subscription(p_id uuid, p_expires timestamp with time zone) to authenticated;
grant execute on function public.admin_save_curriculum(p_course text, p_modules jsonb, p_removed text[], p_ver integer) to authenticated;
grant execute on function public.admin_save_lessons(p_course text, p_lessons jsonb) to authenticated;
grant execute on function public.admin_save_quiz(p_course text, p_quiz jsonb) to authenticated;
grant execute on function public.admin_save_unit(p_id text, p_title text, p_level text, p_hours numeric, p_color text, p_summary text, p_outcomes jsonb, p_program text) to authenticated;
grant execute on function public.admin_set_course_status(p_id text, p_status text) to authenticated;
grant execute on function public.admin_set_location(target uuid, new_country text, new_city text) to authenticated;
grant execute on function public.admin_set_phone(target uuid, new_phone text) to authenticated;
grant execute on function public.admin_set_program_access(p_program text, p_required boolean) to authenticated;
grant execute on function public.admin_set_program_available(p_program text, p_available boolean) to authenticated;
grant execute on function public.admin_set_quiz_settings(p_unit text, p_pass integer, p_shuffle boolean) to authenticated;
grant execute on function public.admin_set_registration_date(target uuid, new_date timestamp with time zone) to authenticated;
grant execute on function public.admin_set_role(target uuid, new_role text) to authenticated;
grant execute on function public.admin_set_status(target uuid, new_status text) to authenticated;
grant execute on function public.admin_set_user_password(target uuid, new_password text) to authenticated;
grant execute on function public.admin_unlink_unit(p_program text, p_course text) to authenticated;
grant execute on function public.admin_update_course(p_id text, p jsonb) to authenticated;
grant execute on function public.admin_update_profile(target uuid, new_name text) to authenticated;
grant execute on function public.admin_update_subscription(p_id uuid, p_plan text, p_starts timestamp with time zone, p_expires timestamp with time zone, p_status text, p_notes text, p_scope text) to authenticated;
grant execute on function public.claim_certificate(p_course text, p_name text) to authenticated;
grant execute on function public.course_access_status() to authenticated;
grant execute on function public.course_gated(p_course text) to authenticated;
grant execute on function public.course_publish_issues(p_id text) to authenticated;
grant execute on function public.exam_review(p_attempt uuid) to authenticated;
grant execute on function public.exam_save(p_attempt uuid, p_answers jsonb, p_events jsonb) to authenticated;
grant execute on function public.exam_start(p_exam uuid, p_seb jsonb) to authenticated;
grant execute on function public.exam_submit(p_attempt uuid, p_answers jsonb, p_events jsonb) to authenticated;
grant execute on function public.exams_for_course(p_course text) to authenticated;
grant execute on function public.has_course_access(p_course text) to authenticated;
grant execute on function public.has_program_access(p_program text) to authenticated;
grant execute on function public.is_active() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.lesson_complete(p_unit text, p_idx integer) to authenticated;
grant execute on function public.lesson_open(p_unit text, p_idx integer) to authenticated;
grant execute on function public.lesson_progress_reset(p_units text[]) to authenticated;
grant execute on function public.lesson_visible(p_unit text, p_idx integer) to authenticated;
grant execute on function public.my_exam_attempts(p_course text) to authenticated;
grant execute on function public.quiz_counts() to anon;
grant execute on function public.quiz_counts() to authenticated;
grant execute on function public.seb_requirement(p_exam uuid) to authenticated;
grant execute on function public.unit_public(p_unit text) to anon;
grant execute on function public.unit_public(p_unit text) to authenticated;
grant execute on function public.verify_certificate(p_serial text) to anon;
grant execute on function public.verify_certificate(p_serial text) to authenticated;
grant execute on function public.email_claim to service_role;  -- see 04_functions.sql for signature
grant execute on function public.email_mark to service_role;   -- see 04_functions.sql for signature
