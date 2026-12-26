-- المدير خارج التسلسل (يظهر ADMIN في الواجهة)، وأرقام المستخدمين متتابعة من USR-0001 بترتيب التسجيل.
-- رمز المدير المخزَّن AA-0000 ولا يُعرض.
update public.profiles set member_code = 'AA-0000' where role = 'admin' and member_code = 'AA-0001';

-- صعودًا واحدًا واحدًا: كل رقم يُحرَّر قبل أن يأخذه التالي (قيد التفرّد)
do $$
declare r record; n bigint := 0;
begin
  for r in select id from public.profiles where role <> 'admin' order by created_at, id loop
    n := n + 1;
    update public.profiles set member_code = 'AA-' || lpad(n::text, 4, '0') where id = r.id;
  end loop;
  perform setval('public.member_code_seq', greatest(n, 1), n > 0);
end $$;
