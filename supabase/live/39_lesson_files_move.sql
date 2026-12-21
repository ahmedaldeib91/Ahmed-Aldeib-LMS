-- نقل ملف مرفوع إلى وحدة/درس آخر من لوحة الإدارة (زر «نقل» في تبويب «الملفات»).
-- كان التحديث مسموحًا لعمودي file_name و sort_order فقط؛ يُضاف عمودا الموضع.
-- سياسة RLS lesson_files_admin_upd (is_admin) تبقى كما هي، فلا يستطيع غير المدير التعديل.
grant update (unit, lesson_idx) on public.lesson_files to authenticated;
