-- رمز عضو قصير وفريد لكل حساب (AA-0001) بترتيب التسجيل. المتدرب يقرؤه ولا يعدّله
-- (صلاحية التعديل على profiles عمودية ولا تشمله).
create sequence if not exists public.member_code_seq;
revoke all on sequence public.member_code_seq from anon, authenticated;

create or replace function public._next_member_code() returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n bigint := nextval('public.member_code_seq');
begin
  return 'AA-' || case when n < 10000 then lpad(n::text, 4, '0') else n::text end;
end $$;
revoke all on function public._next_member_code() from public, anon, authenticated;

alter table public.profiles add column if not exists member_code text;

-- الحسابات الحالية بترتيب تاريخ التسجيل
do $$
declare r record;
begin
  for r in select id from public.profiles where member_code is null order by created_at, id loop
    update public.profiles set member_code = public._next_member_code() where id = r.id;
  end loop;
end $$;

alter table public.profiles alter column member_code set default public._next_member_code();
alter table public.profiles alter column member_code set not null;
alter table public.profiles add constraint profiles_member_code_key unique (member_code);
grant select (member_code) on public.profiles to authenticated;
