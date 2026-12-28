-- رقم المستخدم متسلسل بلا فجوات دائمة: الحساب الجديد يأخذ أصغر رقم غير مستعمل،
-- فرقم المستخدم المحذوف يذهب لمن يسجّل بعده. أرقام الحسابات الحالية لا تتغير.
-- القفل يمنع تسجيلين متزامنين من أخذ الرقم نفسه، ويُفك بنهاية المعاملة.
create or replace function public._next_member_code() returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n bigint;
begin
  perform pg_advisory_xact_lock(hashtext('public.member_code'));
  with used as (
    select nullif(regexp_replace(member_code, '^\D+', ''), '')::bigint as k from public.profiles
  )
  select min(c.k) into n
    from (select 1::bigint as k union all select k + 1 from used where k > 0) c
   where not exists (select 1 from used u where u.k = c.k);
  return 'AA-' || case when n < 10000 then lpad(n::text, 4, '0') else n::text end;
end $$;
revoke all on function public._next_member_code() from public, anon, authenticated;
