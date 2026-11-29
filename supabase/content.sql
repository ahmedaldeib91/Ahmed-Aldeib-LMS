-- نص الدروس والأسئلة في قاعدة البيانات ويقرؤه المشتركون والمدير فقط (RLS عبر has_course_access).
-- الجدولان lesson_content وquiz_content أُنشئا وعُبّئا من محتوى data.js القديم (نُفّذ كـ migration).
-- لإضافة درس جديد: insert into public.lesson_content (course_id, lesson_idx, title, mins, html) values (...);
-- ثم أضف { mins } المقابل في js/data.js ليظهر العدد في الواجهة.
-- تفعيل الاشتراك الإلزامي لبرنامجي PMP وCAPM:
update public.course_access set requires_subscription = true where program_id in ('pmp', 'capm');
