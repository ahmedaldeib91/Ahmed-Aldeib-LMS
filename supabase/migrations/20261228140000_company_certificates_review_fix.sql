-- إصلاح: إعادة إرسال الشركة تُلغي قرار المدير السابق، والشهادة الملغاة لا تعود تلقائيًا.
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
      pdf_path = v_path, user_id = coalesce(r.user_id, v_user), received_at = now(), status = 'received' where id = r.id returning * into r;
    -- ملف أو بيانات جديدة: قرار المدير السابق لا يسري عليها
    perform public._admin_alert('company_certificate', 'أعادت الشركة إرسال شهادة',
      v_name || ' · ' || upper(v_course) || ' · ' || v_no, '#/admin/courses', 'aa:ccert:' || r.id || ':' || extract(epoch from r.received_at));
  else
    insert into public.company_certificates (course_id, trainee_ref, trainee_name, email, cert_no, issued_on, pdf_path, user_id)
    values (v_course, v_ref, v_name, v_email, v_no, v_date, v_path, v_user) returning * into r;
    v_created := true;
    perform public._admin_alert('company_certificate', 'شهادة جديدة من الشركة',
      v_name || ' · ' || upper(v_course) || ' · ' || v_no, '#/admin/courses', 'aa:ccert:' || r.id);
  end if;
  return jsonb_build_object('id', r.id, 'created', v_created, 'matched_account', r.user_id is not null, 'old_path', v_old);
end $$;

create or replace function public._deliver_company_certificate(p_id uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.company_certificates; v_cert uuid;
begin
  select * into r from public.company_certificates where id = p_id for update;
  if not found or r.user_id is null then raise exception 'no account'; end if;
  if r.status = 'sent' and r.certificate_id is not null then return r.certificate_id; end if;
  -- الملغاة لا تعود إلا باستعادة صريحة من المدير
  if exists (select 1 from public.certificates where user_id = r.user_id and course_id = r.course_id and status = 'revoked' for update) then
    raise exception 'لهذا المتدرب شهادة ملغاة في هذه الدورة؛ استعدها أولًا من «المرسلة للمتدربين».';
  end if;
  insert into public.certificates (user_id, course_id, holder_name, serial, issued_at, source, delivery, pdf_path)
  values (r.user_id, r.course_id, r.trainee_name, r.cert_no, r.issued_on + time '12:00', 'manual', 'pdf', r.pdf_path)
  on conflict (user_id, course_id) do update set holder_name = excluded.holder_name, serial = excluded.serial,
    issued_at = excluded.issued_at, delivery = 'pdf', pdf_path = excluded.pdf_path, pdf_sent_at = null
  returning id into v_cert;
  update public.certificates set cert_no = null where id = v_cert; -- لا رقم من المنصة لشهادة الشركة
  update public.company_certificates set status = 'sent', certificate_id = v_cert, sent_at = now() where id = p_id;
  return v_cert;
end $$;

drop function if exists public.admin_release_company_certificate(uuid, uuid, text);
create or replace function public.admin_release_company_certificate(p_id uuid, p_user uuid, p_mode text, p_received_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.company_certificates;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_mode not in ('now', 'after_lessons') then raise exception 'bad mode'; end if;
  if not exists (select 1 from public.profiles where id = p_user and coalesce(role, 'learner') <> 'admin') then raise exception 'user not found'; end if;
  if exists (select 1 from public.company_certificates where id = p_id and p_received_at is not null and received_at <> p_received_at) then
    raise exception 'أعادت الشركة إرسال هذه الشهادة؛ حدّث الصفحة وراجع الملف الجديد.';
  end if;
  update public.company_certificates set user_id = p_user where id = p_id and status <> 'sent' returning * into r;
  if not found then raise exception 'not found or already sent'; end if;
  if p_mode = 'after_lessons' and not public._cert_complete(p_user, r.course_id) then
    update public.company_certificates set status = 'waiting' where id = p_id;
    return jsonb_build_object('status', 'waiting');
  end if;
  return jsonb_build_object('status', 'sent', 'certificate_id', public._deliver_company_certificate(p_id));
end $$;
revoke execute on function public.admin_release_company_certificate(uuid, uuid, text, timestamptz) from public, anon;
grant execute on function public.admin_release_company_certificate(uuid, uuid, text, timestamptz) to authenticated;

-- عند إلغاء شهادة تعود المنتظرة لصاحبها في الدورة إلى «جديدة» لقرار جديد.
create or replace function public._company_cert_on_revoke() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.company_certificates set status = 'received' where user_id = new.user_id and course_id = new.course_id and status = 'waiting';
  return null;
end $$;
revoke execute on function public._company_cert_on_revoke() from public, anon, authenticated;
drop trigger if exists company_cert_revoke on public.certificates;
create trigger company_cert_revoke after update of status on public.certificates
for each row when (new.status = 'revoked') execute function public._company_cert_on_revoke();
