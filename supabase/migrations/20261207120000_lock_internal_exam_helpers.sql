-- إغلاق دالتين داخليتين كانتا قابلتين للاستدعاء من أي زائر بمعرّف أي مستخدم؛ تستدعيهما exam_start و exams_for_course فقط.
revoke execute on function public._mistake_ids(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public._full_taken(uuid, text) from public, anon, authenticated;
