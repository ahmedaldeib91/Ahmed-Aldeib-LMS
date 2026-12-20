-- الحد الأدنى لكلمة المرور 10 أحرف عند تعيينها من لوحة الإدارة.
-- (حد Supabase Auth نفسه يُضبط من اللوحة: Authentication > Sign In / Providers > Email > Minimum password length)
do $$
declare d text;
begin
  d := pg_get_functiondef('public.admin_set_user_password(uuid,text)'::regprocedure);
  d := replace(d, 'char_length(new_password) < 8', 'char_length(new_password) < 10');
  execute d;
end $$;
