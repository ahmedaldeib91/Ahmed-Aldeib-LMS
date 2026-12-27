-- ملخص المدير اليومي لانتهاء الاشتراكات: يذكر اسم المتدرب ورقم تسجيله وتاريخ الانتهاء (بلا اشتراكات المدير).
create or replace function public.admin_alert_expiring() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer := 0; more integer := 0; body text := ''; r record; item text;
begin
  for r in
    select coalesce(nullif(p.full_name, ''), p.email, '—') as name, ct.trainee_no as no,
           case when s.program_id = 'pmicp' then 'CP' else upper(s.program_id) end as code,
           to_char(s.expires_at at time zone 'Africa/Tripoli', 'YYYY/MM/DD') as d
      from public.subscriptions s
      join public.profiles p on p.id = s.user_id
      left join public.course_trainees ct on ct.user_id = s.user_id and ct.program_id = s.program_id
     where s.status = 'active' and coalesce(p.role, 'learner') <> 'admin'
       and s.expires_at is not null and s.expires_at > now() and s.expires_at <= now() + interval '7 days'
     order by s.expires_at
  loop
    n := n + 1;
    item := r.name || ' · ' || case when r.no is null then r.code
              else 'REG-' || r.code || '-A-' || case when r.no < 10000 then lpad(r.no::text, 4, '0') else r.no::text end end
            || ' · ينتهي ' || r.d;
    /* نص الإشعار محدود بـ300 حرف: ما لا يتسع يُذكر عدده */
    if more = 0 and length(body) + length(item) <= 270 then
      body := body || case when body = '' then '' else '، ' end || item;
    else
      more := more + 1;
    end if;
  end loop;
  if n > 0 then
    if more > 0 then body := body || ' · و' || more || ' غيرهم'; end if;
    perform public._admin_alert('sub_expiring', 'اشتراكات تنتهي خلال 7 أيام', body, '#/admin/subs', 'aa:subexp:' || to_char(now() at time zone 'Africa/Tripoli', 'YYYYMMDD'));
  end if;
  return n;
exception when others then raise warning 'admin expiring job failed: %', sqlerrm; return 0;
end $$;
revoke execute on function public.admin_alert_expiring() from public, anon, authenticated;
