-- إدارة إشعارات المدير + تنبيهات انتهاء اشتراك المتدرب (30 يومًا / 7 أيام / يوم)
-- إضافي فقط: جدول تفضيلات جديد، دالة مساعدة، مشغّلات AFTER INSERT لا تفشل عملية الإدراج الأصلية، وتحديث دالة notif_queue_expiry.

-- 1) تفضيلات إشعارات المدير (مفتاح تشغيل/إيقاف لكل نوع)
create table if not exists public.admin_alert_prefs (
  key text primary key,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.admin_alert_prefs enable row level security;
drop policy if exists admin_alert_prefs_select on public.admin_alert_prefs;
drop policy if exists admin_alert_prefs_insert on public.admin_alert_prefs;
drop policy if exists admin_alert_prefs_update on public.admin_alert_prefs;
create policy admin_alert_prefs_select on public.admin_alert_prefs for select to authenticated using ((select public.is_admin()));
create policy admin_alert_prefs_insert on public.admin_alert_prefs for insert to authenticated with check ((select public.is_admin()));
create policy admin_alert_prefs_update on public.admin_alert_prefs for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.admin_alert_prefs from anon;
insert into public.admin_alert_prefs (key) values ('new_user'), ('contact'), ('review'), ('sub_request'), ('feedback'), ('sub_expiring'), ('certificate')
  on conflict (key) do nothing;

-- 2) إدراج إشعار لكل مدير إن كان النوع مفعّلًا (في الجرس فقط: pushed_at معبّأ فلا يُرسل Push)
create or replace function public._admin_alert(p_key text, p_title text, p_body text, p_url text, p_ref text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce((select enabled from public.admin_alert_prefs where key = p_key), true) is not true then return; end if;
  insert into public.user_notifications (user_id, title, body, url, ref, pushed_at)
  select p.id, p_title, left(coalesce(p_body, ''), 300), p_url, p_ref, now()
    from public.profiles p where p.role = 'admin'
  on conflict do nothing;
exception when others then raise warning 'admin alert % failed: %', p_key, sqlerrm;
end $$;
revoke execute on function public._admin_alert(text, text, text, text, text) from public, anon, authenticated;

-- 3) المشغّلات
create or replace function public._aa_new_user() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce(new.role, 'learner') <> 'admin' then
    perform public._admin_alert('new_user', 'مستخدم جديد انضم للمنصة', coalesce(nullif(new.full_name, ''), '—') || ' · ' || coalesce(new.email, ''), '#/admin/users', 'aa:user:' || new.id);
  end if;
  return null;
exception when others then return null;
end $$;
create or replace function public._aa_review() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._admin_alert('review', 'تقييم جديد للدورة', upper(coalesce(new.program_id, '')) || ' · ' || coalesce(new.rating::text, '?') || '/5' || case when coalesce(new.comment, '') <> '' then ' · ' || left(new.comment, 120) else '' end, '#/admin/system/engage/reviews', 'aa:review:' || new.id);
  return null;
exception when others then return null;
end $$;
create or replace function public._aa_sub_request() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._admin_alert('sub_request', 'طلب اشتراك جديد', coalesce(new.name, '') || ' · ' || coalesce(new.program_label, new.program_id, ''), '#/admin/subs', 'aa:subreq:' || new.id);
  return null;
exception when others then return null;
end $$;
create or replace function public._aa_feedback() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._admin_alert('feedback', 'ملاحظة جديدة من متدرب', left(coalesce(new.body, ''), 150), '#/admin/system/engage/feedback', 'aa:feedback:' || new.id);
  return null;
exception when others then return null;
end $$;
create or replace function public._aa_certificate() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._admin_alert('certificate', 'تم إصدار شهادة', coalesce(new.holder_name, '') || ' · ' || upper(coalesce(new.course_id, '')), '#/admin/certs', 'aa:cert:' || new.id);
  return null;
exception when others then return null;
end $$;
revoke execute on function public._aa_new_user(), public._aa_review(), public._aa_sub_request(), public._aa_feedback(), public._aa_certificate() from public, anon, authenticated;

drop trigger if exists aa_new_user on public.profiles;
create trigger aa_new_user after insert on public.profiles for each row execute function public._aa_new_user();
drop trigger if exists aa_review on public.course_reviews;
create trigger aa_review after insert on public.course_reviews for each row execute function public._aa_review();
drop trigger if exists aa_sub_request on public.subscription_requests;
create trigger aa_sub_request after insert on public.subscription_requests for each row execute function public._aa_sub_request();
drop trigger if exists aa_feedback on public.course_feedback;
create trigger aa_feedback after insert on public.course_feedback for each row execute function public._aa_feedback();
drop trigger if exists aa_certificate on public.certificates;
create trigger aa_certificate after insert on public.certificates for each row execute function public._aa_certificate();

-- 4) ملخص يومي للمدير: اشتراكات تنتهي خلال 7 أيام
create or replace function public.admin_alert_expiring() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  select count(*) into n from public.subscriptions s where s.status = 'active' and s.expires_at is not null and s.expires_at > now() and s.expires_at <= now() + interval '7 days';
  if n > 0 then
    perform public._admin_alert('sub_expiring', 'اشتراكات تنتهي خلال 7 أيام', n || ' اشتراك ينتهي قريبًا؛ تواصل مع أصحابها للتجديد.', '#/admin/subs', 'aa:subexp:' || to_char(now() at time zone 'Africa/Tripoli', 'YYYYMMDD'));
  end if;
  return coalesce(n, 0);
exception when others then raise warning 'admin expiring job failed: %', sqlerrm; return 0;
end $$;
revoke execute on function public.admin_alert_expiring() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and not exists (select 1 from cron.job where jobname = 'admin-alert-expiring') then
    perform cron.schedule('admin-alert-expiring', '15 7 * * *', 'select public.admin_alert_expiring();');
  end if;
end $$;

-- 5) تنبيه المتدرب قبل انتهاء الاشتراك: شهر ثم أسبوع ثم يوم (الأقرب فقط، مرة لكل مرحلة)
create or replace function public.notif_queue_expiry() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer := 0; c integer;
begin
  insert into public.user_notifications (user_id, title, body, url, ref)
  select x.user_id,
         case x.m when 1 then 'اشتراكك ينتهي خلال يوم' when 7 then 'اشتراكك ينتهي خلال أسبوع' else 'اشتراكك ينتهي خلال شهر' end,
         case x.m when 1 then 'ينتهي اشتراكك غدًا (' || x.d || '). جدّده الآن لتستمر دون انقطاع.' when 7 then 'ينتهي اشتراكك بتاريخ ' || x.d || '. تواصل معنا لتجديده قبل الموعد.' else 'ينتهي اشتراكك بتاريخ ' || x.d || '. يمكنك التجديد مبكرًا لتضمن استمرار وصولك.' end,
         '#/dashboard', 'exp' || x.m || ':' || x.id || ':' || x.ymd
    from (
      select s.id, s.user_id, to_char(s.expires_at at time zone 'utc', 'YYYYMMDD') ymd, to_char(s.expires_at at time zone 'Africa/Tripoli', 'YYYY/MM/DD') d,
             case when s.expires_at <= now() + interval '1 day' then 1 when s.expires_at <= now() + interval '7 days' then 7 else 30 end m
        from public.subscriptions s join public.profiles p on p.id = s.user_id
       where s.status = 'active' and p.status = 'active' and s.expires_at is not null
         and s.expires_at > now() and s.expires_at <= now() + interval '30 days'
    ) x
  on conflict do nothing;
  get diagnostics c = row_count; n := c;
  return n;
exception when others then raise warning 'notif: expiry job failed: %', sqlerrm; return n;
end $$;
