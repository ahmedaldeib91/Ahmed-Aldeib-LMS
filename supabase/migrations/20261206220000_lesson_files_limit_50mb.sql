-- حد رفع ملفات الدروس 50MB (كان 25MB): الحاوية + قيد الجدول (يقابله FILE_MAX في js/cloud.js و MAX_BYTES في pdf-deliver)
update storage.buckets set file_size_limit = 52428800 where id = 'lesson-files';
alter table public.lesson_files drop constraint lesson_files_size_bytes_check;
alter table public.lesson_files add constraint lesson_files_size_bytes_check check (size_bytes >= 1 and size_bytes <= 52428800);
