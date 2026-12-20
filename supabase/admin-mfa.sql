-- التحقق بخطوتين للمدير: مدير فعّل عاملًا موثَّقًا (TOTP) لا تُقبل منه جلسة aal1.
-- من لم يفعّل بعد يبقى كما هو (لا قفل ذاتي)، فيُفرض الشرط تلقائيًا فور تفعيله.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
      and (
        coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
        or not exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified')
      )
  );
$function$;

-- مراجعة الأمان (المرحلة 1): تثبيت مسار البحث لدالة الحماية من التعديل.
alter function public._security_events_immutable() set search_path = '';
