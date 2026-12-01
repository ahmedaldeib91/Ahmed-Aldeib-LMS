-- ملفات مرفقة بالدروس: حاوية تخزين خاصة + جدول lesson_files + سياسات RLS.
-- المفتاح (unit, lesson_idx) يشير إلى lesson_content بـ ON UPDATE/DELETE CASCADE:
--   * نقل درس بين الوحدات في admin_save_curriculum يحدّث مفتاح lesson_content فتنتقل ملفاته معه.
--   * حذف درس/دورة يحذف صفوف lesson_files، ويُسجَّل مسار كل ملف في lesson_files_orphans
--     لتحذفه واجهة الإدارة من التخزين (لا يمكن حذف كائنات التخزين من SQL مباشرة).
-- القراءة للمتدرب تطابق سياسة lesson_content حرفيًا: has_course_access(unit) and lesson_visible(unit, idx).
-- anon: لا صلاحية (نص الدروس نفسه غير متاح لـ anon).

-- 1) الحاوية (خاصة، 25MB، أنواع محددة)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-files', 'lesson-files', false, 26214400, array[
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv', 'text/plain', 'application/zip',
  'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2) الجدول
create table if not exists public.lesson_files (
  id uuid primary key default gen_random_uuid(),
  unit text not null,
  lesson_idx integer not null,
  storage_path text not null unique check (length(storage_path) between 3 and 600 and storage_path !~ '(^/|\.\./|\\)'),
  file_name text not null check (length(btrim(file_name)) between 1 and 200),
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv', 'text/plain', 'application/zip', 'image/png', 'image/jpeg', 'image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  constraint lesson_files_lesson_fk foreign key (unit, lesson_idx)
    references public.lesson_content (course_id, lesson_idx) on update cascade on delete cascade
);
create index if not exists lesson_files_lesson_idx on public.lesson_files (unit, lesson_idx, sort_order);
create index if not exists lesson_files_created_by_idx on public.lesson_files (created_by);

alter table public.lesson_files enable row level security;
revoke all on public.lesson_files from anon, public;
revoke all on public.lesson_files from authenticated;
grant select, insert, delete on public.lesson_files to authenticated;
grant update (file_name, sort_order) on public.lesson_files to authenticated;

drop policy if exists lesson_files_read on public.lesson_files;
create policy lesson_files_read on public.lesson_files for select to authenticated
  using (public.has_course_access(unit) and public.lesson_visible(unit, lesson_idx));
drop policy if exists lesson_files_admin_ins on public.lesson_files;
create policy lesson_files_admin_ins on public.lesson_files for insert to authenticated with check (public.is_admin());
drop policy if exists lesson_files_admin_upd on public.lesson_files;
create policy lesson_files_admin_upd on public.lesson_files for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists lesson_files_admin_del on public.lesson_files;
create policy lesson_files_admin_del on public.lesson_files for delete to authenticated using (public.is_admin());

-- 3) طابور الكائنات اليتيمة (تُفرَّغ من واجهة الإدارة)
create table if not exists public.lesson_files_orphans (
  storage_path text primary key,
  queued_at timestamptz not null default now()
);
alter table public.lesson_files_orphans enable row level security;
revoke all on public.lesson_files_orphans from anon, public, authenticated;
grant select, insert, delete on public.lesson_files_orphans to authenticated;
drop policy if exists lesson_files_orphans_admin on public.lesson_files_orphans;
create policy lesson_files_orphans_admin on public.lesson_files_orphans for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.lesson_files_queue_orphan()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  insert into public.lesson_files_orphans (storage_path) values (old.storage_path) on conflict do nothing;
  return old;
end $$;
revoke execute on function public.lesson_files_queue_orphan() from public, anon, authenticated;
drop trigger if exists lesson_files_queue_orphan on public.lesson_files;
create trigger lesson_files_queue_orphan after delete on public.lesson_files
  for each row execute function public.lesson_files_queue_orphan();

-- 4) سياسات التخزين للحاوية lesson-files
drop policy if exists lesson_files_obj_read on storage.objects;
create policy lesson_files_obj_read on storage.objects for select to authenticated
  using (bucket_id = 'lesson-files' and (public.is_admin()
    or exists (select 1 from public.lesson_files f where f.storage_path = objects.name)));  -- يخضع لـ RLS الجدول (اشتراك + ظهور الدرس)
drop policy if exists lesson_files_obj_ins on storage.objects;
create policy lesson_files_obj_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'lesson-files' and public.is_admin());
drop policy if exists lesson_files_obj_upd on storage.objects;
create policy lesson_files_obj_upd on storage.objects for update to authenticated
  using (bucket_id = 'lesson-files' and public.is_admin()) with check (bucket_id = 'lesson-files' and public.is_admin());
drop policy if exists lesson_files_obj_del on storage.objects;
create policy lesson_files_obj_del on storage.objects for delete to authenticated
  using (bucket_id = 'lesson-files' and public.is_admin());

-- Rollback:
-- drop policy if exists lesson_files_obj_read on storage.objects; drop policy if exists lesson_files_obj_ins on storage.objects;
-- drop policy if exists lesson_files_obj_upd on storage.objects; drop policy if exists lesson_files_obj_del on storage.objects;
-- drop table if exists public.lesson_files; drop table if exists public.lesson_files_orphans;
-- drop function if exists public.lesson_files_queue_orphan();
-- (empty the bucket from the dashboard/Storage API first) delete from storage.buckets where id = 'lesson-files';
