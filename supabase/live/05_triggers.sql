-- LIVE SNAPSHOT 2026-12-01: triggers (pg_get_triggerdef) and the RLS event trigger.

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER course_groups_code BEFORE INSERT ON public.course_groups FOR EACH ROW EXECUTE FUNCTION _group_code();
CREATE TRIGGER course_groups_touch BEFORE UPDATE ON public.course_groups FOR EACH ROW EXECUTE FUNCTION _group_touch();
CREATE TRIGGER group_members_cap BEFORE INSERT ON public.group_members FOR EACH ROW EXECUTE FUNCTION _group_capacity();
CREATE TRIGGER group_members_one BEFORE INSERT ON public.group_members FOR EACH ROW EXECUTE FUNCTION _group_one_per_course();
CREATE TRIGGER courses_mistakes_exam AFTER INSERT ON public.courses FOR EACH ROW EXECUTE FUNCTION _courses_mistakes_exam();
CREATE TRIGGER cert_set_no BEFORE INSERT ON public.certificates FOR EACH ROW EXECUTE FUNCTION _cert_set_no();
CREATE TRIGGER email_welcome AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION _email_on_profile_insert();
CREATE TRIGGER email_certificate AFTER INSERT ON public.certificates FOR EACH ROW EXECUTE FUNCTION _email_on_certificate_insert();

-- Every new table in schema public gets RLS enabled automatically:
CREATE EVENT TRIGGER ensure_rls ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  EXECUTE FUNCTION public.rls_auto_enable();
