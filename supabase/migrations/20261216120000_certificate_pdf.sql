-- شهادة PDF جاهزة للمتدرب: ملف خاص في حاوية cert-pdfs (<user_id>/<serial>.pdf).
-- المدير يرفعه ويرسله بالبريد، والمتدرب يقرأ ملفه فقط.
alter table public.certificates add column if not exists pdf_path text;
alter table public.certificates add column if not exists pdf_sent_at timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cert-pdfs', 'cert-pdfs', false, 3145728, array['application/pdf'])
on conflict (id) do nothing;

create policy cert_pdfs_admin_all on storage.objects for all to authenticated
  using (bucket_id = 'cert-pdfs' and (select public.is_admin()))
  with check (bucket_id = 'cert-pdfs' and (select public.is_admin()));
create policy cert_pdfs_own_select on storage.objects for select to authenticated
  using (bucket_id = 'cert-pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text);
