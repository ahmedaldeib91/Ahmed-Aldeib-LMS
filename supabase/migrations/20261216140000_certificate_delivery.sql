-- طريقة تسليم الشهادة + إيقاف الإصدار التلقائي: المدير يقرر لكل مستحق (من المنصة أو PDF جاهز).
-- 1) delivery: 'platform' (الافتراضي) أو 'pdf'. شهادة PDF لا تُطلق إشعار/بريد «صدرت شهادتك» التلقائي (يُرسل PDF بدلًا منه).
alter table public.certificates add column if not exists delivery text not null default 'platform';
alter table public.certificates drop constraint if exists certificates_delivery_check;
alter table public.certificates add constraint certificates_delivery_check check (delivery in ('platform', 'pdf'));

create or replace function public._email_on_certificate_insert()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if new.status = 'valid' and new.delivery = 'platform' then
      perform public._email_enqueue('certificate_issued', new.id, new.user_id);
    end if;
  exception when others then
    raise warning 'email: certificate trigger failed: %', sqlerrm;
  end;
  return null;
end $$;

create or replace function public._notif_certificate()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if new.status = 'valid' and new.user_id is not null and new.delivery = 'platform' then
      insert into public.user_notifications (user_id, title, body, url)
      values (new.user_id, 'تم إصدار شهادتك', 'شهادتك جاهزة، يمكنك الاطلاع عليها وتنزيلها من لوحتك.', '#/dashboard');
    end if;
  exception when others then
    raise warning 'notif: certificate trigger failed: %', sqlerrm;
  end;
  return null;
end $$;

-- 2) لا إصدار تلقائي إلا لدورة فعّل مديرها «الإصدار التلقائي» صراحةً (بدون صف إعدادات = يدوي)
create or replace function public.claim_certificate(p_course text, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); st public.certificate_settings; c public.certificates; nm text := nullif(btrim(coalesce(p_name, '')), ''); hrs numeric; exo boolean;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into c from public.certificates where user_id = uid and course_id = p_course;
  if found then return to_jsonb(c); end if;
  select * into st from public.certificate_settings where course_id = p_course;
  if found and not st.enabled then raise exception 'certificates disabled'; end if;
  if not found or not coalesce(st.auto_issue, false) then raise exception 'certificate requires manual issue'; end if;
  exo := not public.has_course_access(p_course) and public._has_exams_sub(uid, p_course);
  if not (public.has_course_access(p_course) or exo) then raise exception 'no active subscription'; end if;
  if exo then
    if not public._cert_exams_ok(uid, p_course) then raise exception 'exams not passed'; end if;
  else
    if not public._cert_complete(uid, p_course) then raise exception 'course not completed'; end if;
    if coalesce(st.require_domain_exams, false) and not public._cert_domain_exams_ok(uid, p_course) then raise exception 'domain exams not passed'; end if;
  end if;
  select coalesce(nm, nullif(btrim(full_name), ''), email) into nm from public.profiles where id = uid;
  select coalesce(co.hours, (select sum(u.hours) from public.program_courses pc join public.course_units u on u.course_id = pc.course_id where pc.program_id = p_course)) into hrs from public.courses co where co.id = p_course;
  insert into public.certificates (user_id, course_id, holder_name, hours, source) values (uid, p_course, coalesce(nm, 'Learner'), hrs, 'auto') on conflict (user_id, course_id) do nothing;
  select * into c from public.certificates where user_id = uid and course_id = p_course;
  return to_jsonb(c);
end $$;

-- 3) الدورتان الحاليتان: إيقاف الإصدار التلقائي (يمكن للمدير إعادة تفعيله من إعدادات الشهادات)
update public.certificate_settings set auto_issue = false where course_id in ('capm', 'pmp');
