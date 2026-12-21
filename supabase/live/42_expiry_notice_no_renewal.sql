-- إشعار قرب انتهاء الاشتراك: تنبيه فقط دون أي ذكر للتجديد، وتصحيح الإشعارات المرسلة سابقًا.
create or replace function public.notif_queue_expiry()
returns integer language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare n integer := 0; c integer;
begin
  insert into public.user_notifications (user_id, title, body, url, ref)
  select x.user_id,
         case x.m when 1 then 'اشتراكك ينتهي خلال يوم' when 7 then 'اشتراكك ينتهي خلال أسبوع' else 'اشتراكك ينتهي خلال شهر' end,
         case x.m when 1 then 'ينتهي اشتراكك غدًا (' || x.d || ').' else 'ينتهي اشتراكك بتاريخ ' || x.d || '.' end,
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
end $function$;

-- يقص جملة التجديد من الإشعارات الموجودة (يبقى التاريخ كما هو)
update public.user_notifications
   set body = regexp_replace(body, ' (جدّده الآن لتستمر دون انقطاع|تواصل معنا لتجديده قبل الموعد|يمكنك التجديد مبكرًا لتضمن استمرار وصولك|تواصل معنا لتجديده)\.$', '')
 where body ~ '(جدّده الآن لتستمر دون انقطاع|تواصل معنا لتجديده قبل الموعد|يمكنك التجديد مبكرًا لتضمن استمرار وصولك|تواصل معنا لتجديده)\.$';
