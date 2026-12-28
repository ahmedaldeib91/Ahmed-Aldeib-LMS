-- شهادات الشركة: تصدرها الشركة برقمها الخاص وترسلها للمدرب، وهو من يقرر وصولها للمتدرب (مباشرة أو بعد إكمال الدروس).
-- لا يرى المتدرب شيئًا منها قبل قرار المدير: الجدول للمدير فقط، والملف لا يُقرأ إلا بعد إنشاء سجل الشهادة له.
create table if not exists public.company_certificates (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  trainee_ref text not null check (length(trainee_ref) between 1 and 60),
  trainee_name text not null check (length(trainee_name) between 1 and 120),
  email text not null default '' check (length(email) <= 200),
  cert_no text not null check (length(cert_no) between 1 and 60),
  issued_on date not null,
  pdf_path text not null,
  user_id uuid references public.profiles(id) on delete set null,
  status text not null default 'received' check (status in ('received', 'waiting', 'sent')),
  certificate_id uuid references public.certificates(id) on delete set null,
  received_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (course_id, trainee_ref),
  unique (cert_no)
);
alter table public.company_certificates enable row level security;
drop policy if exists company_certificates_admin on public.company_certificates;
create policy company_certificates_admin on public.company_certificates for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.company_certificates from anon, authenticated;
grant select, delete on public.company_certificates to authenticated;

-- المتدرب يقرأ ملف الشركة فقط إذا صارت له شهادة سارية تشير إليه.
drop policy if exists cert_pdfs_own_company on storage.objects;
create policy cert_pdfs_own_company on storage.objects for select to authenticated
  using (bucket_id = 'cert-pdfs' and exists (select 1 from public.certificates c
    where c.pdf_path = storage.objects.name and c.user_id = (select auth.uid()) and c.status = 'valid'));

insert into public.admin_alert_prefs (key) values ('company_certificate') on conflict (key) do nothing;

-- الاستقبال: لا تستدعيه إلا دالة company-certificates (service_role).
create or replace function public.import_company_certificate(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_course text := lower(btrim(coalesce(p ->> 'course_id', '')));
  v_ref text := btrim(coalesce(p ->> 'trainee_number', ''));
  v_name text := btrim(coalesce(p ->> 'trainee_name', ''));
  v_email text := lower(btrim(coalesce(p ->> 'email', '')));
  v_no text := btrim(coalesce(p ->> 'certificate_number', ''));
  v_path text := coalesce(p ->> 'pdf_path', '');
  v_date date; v_user uuid; v_short text; m text[];
  r public.company_certificates; v_old text; v_created boolean := false;
begin
  if not exists (select 1 from public.courses where id = v_course) then raise exception 'unknown_course'; end if;
  if length(v_ref) not between 1 and 60 then raise exception 'invalid:trainee_number'; end if;
  if length(v_name) not between 1 and 120 then raise exception 'invalid:trainee_name'; end if;
  if length(v_email) > 200 then raise exception 'invalid:email'; end if;
  if length(v_no) not between 1 and 60 then raise exception 'invalid:certificate_number'; end if;
  begin v_date := (p ->> 'issued_at')::date; exception when others then raise exception 'invalid:issued_at'; end;
  if v_date is null then raise exception 'invalid:issued_at'; end if;
  if v_path not like 'company/external-%.pdf' then raise exception 'invalid:pdf'; end if;

  perform pg_advisory_xact_lock(hashtextextended('company-cert:' || v_course || ':' || v_ref, 0));
  if exists (select 1 from public.company_certificates where cert_no = v_no and not (course_id = v_course and trainee_ref = v_ref))
     or exists (select 1 from public.certificates c where upper(c.serial) = upper(v_no)
       and not exists (select 1 from public.company_certificates x where x.certificate_id = c.id and x.course_id = v_course and x.trainee_ref = v_ref))
  then raise exception 'number_used'; end if;

  -- حساب المتدرب: من ربط المجموعة، ثم رقم المتدرب، ثم البريد. يستطيع المدير تغييره عند الإرسال.
  select x.linked_user into v_user from public.group_external_trainees x join public.course_groups g on g.id = x.group_id
    where g.course_id = v_course and x.trainee_ref = v_ref and x.linked_user is not null limit 1;
  if v_user is null then
    v_short := case when v_course = 'pmicp' then 'CP' else upper(v_course) end;
    m := regexp_match(v_ref, '^REG-' || v_short || '-A-0*([1-9][0-9]{0,5})$');
    if m is not null then select user_id into v_user from public.course_trainees where program_id = v_course and trainee_no = m[1]::integer; end if;
  end if;
  if v_user is null and v_email <> '' then
    select id into v_user from public.profiles where lower(email) = v_email and coalesce(role, 'learner') <> 'admin' limit 1;
  end if;

  select * into r from public.company_certificates where course_id = v_course and trainee_ref = v_ref;
  if found then
    if r.status = 'sent' then raise exception 'already_delivered'; end if;
    v_old := r.pdf_path;
    update public.company_certificates set trainee_name = v_name, email = v_email, cert_no = v_no, issued_on = v_date,
      pdf_path = v_path, user_id = coalesce(r.user_id, v_user), received_at = now() where id = r.id returning * into r;
  else
    insert into public.company_certificates (course_id, trainee_ref, trainee_name, email, cert_no, issued_on, pdf_path, user_id)
    values (v_course, v_ref, v_name, v_email, v_no, v_date, v_path, v_user) returning * into r;
    v_created := true;
    perform public._admin_alert('company_certificate', 'شهادة جديدة من الشركة',
      v_name || ' · ' || upper(v_course) || ' · ' || v_no, '#/admin/courses', 'aa:ccert:' || r.id);
  end if;
  return jsonb_build_object('id', r.id, 'created', v_created, 'matched_account', r.user_id is not null, 'old_path', v_old);
end $$;
revoke execute on function public.import_company_certificate(jsonb) from public, anon, authenticated;
grant execute on function public.import_company_certificate(jsonb) to service_role;

-- إيصالها للمتدرب: تسجيلها في certificates برقم الشركة نفسه. داخلية.
create or replace function public._deliver_company_certificate(p_id uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.company_certificates; v_cert uuid;
begin
  select * into r from public.company_certificates where id = p_id for update;
  if not found or r.user_id is null then raise exception 'no account'; end if;
  if r.status = 'sent' and r.certificate_id is not null then return r.certificate_id; end if;
  insert into public.certificates (user_id, course_id, holder_name, serial, issued_at, source, delivery, pdf_path)
  values (r.user_id, r.course_id, r.trainee_name, r.cert_no, r.issued_on + time '12:00', 'manual', 'pdf', r.pdf_path)
  on conflict (user_id, course_id) do update set holder_name = excluded.holder_name, serial = excluded.serial,
    issued_at = excluded.issued_at, delivery = 'pdf', pdf_path = excluded.pdf_path, pdf_sent_at = null,
    status = 'valid', revoked_at = null, revoke_reason = null
  returning id into v_cert;
  update public.certificates set cert_no = null where id = v_cert; -- لا رقم من المنصة لشهادة الشركة
  update public.company_certificates set status = 'sent', certificate_id = v_cert, sent_at = now() where id = p_id;
  return v_cert;
end $$;
revoke execute on function public._deliver_company_certificate(uuid) from public, anon, authenticated;

-- قرار المدير: p_mode = 'now' (مباشرة) أو 'after_lessons' (تصل عند إكمال كل الدروس).
create or replace function public.admin_release_company_certificate(p_id uuid, p_user uuid, p_mode text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.company_certificates;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_mode not in ('now', 'after_lessons') then raise exception 'bad mode'; end if;
  if not exists (select 1 from public.profiles where id = p_user and coalesce(role, 'learner') <> 'admin') then raise exception 'user not found'; end if;
  update public.company_certificates set user_id = p_user where id = p_id and status <> 'sent' returning * into r;
  if not found then raise exception 'not found or already sent'; end if;
  if p_mode = 'after_lessons' and not public._cert_complete(p_user, r.course_id) then
    update public.company_certificates set status = 'waiting' where id = p_id;
    return jsonb_build_object('status', 'waiting');
  end if;
  return jsonb_build_object('status', 'sent', 'certificate_id', public._deliver_company_certificate(p_id));
end $$;
revoke execute on function public.admin_release_company_certificate(uuid, uuid, text) from public, anon;
grant execute on function public.admin_release_company_certificate(uuid, uuid, text) to authenticated;

-- المنتظرة تصل تلقائيًا عند تسجيل آخر درس، مع إشعار وبريد.
create or replace function public._company_cert_on_progress() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_cert uuid;
begin
  for r in select c.id, c.course_id from public.company_certificates c
    join public.program_courses pc on pc.program_id = c.course_id and pc.course_id = new.course_id
    where c.user_id = new.user_id and c.status = 'waiting' loop
    if public._cert_complete(new.user_id, r.course_id) then
      v_cert := public._deliver_company_certificate(r.id);
      insert into public.user_notifications (user_id, title, body, url)
      values (new.user_id, 'وصلتك شهادتك', 'أتممت الدروس، وشهادتك جاهزة في لوحتك.', '#/dashboard');
      perform public._email_enqueue('certificate_issued', v_cert, new.user_id);
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'company certificate delivery: %', sqlerrm;
  return null;
end $$;
revoke execute on function public._company_cert_on_progress() from public, anon, authenticated;
drop trigger if exists company_cert_progress on public.lesson_progress;
create trigger company_cert_progress after insert or update on public.lesson_progress
for each row execute function public._company_cert_on_progress();
