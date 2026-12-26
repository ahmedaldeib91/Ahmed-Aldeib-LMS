-- رقم المتدرب (AA-0001) يُعطى عند أول اشتراك مفعّل، بترتيب الاشتراك، ولا يتغير بعدها.
-- member_code يبقى رقم المستخدم منذ التسجيل (تعرضه الواجهة USER-0001). المدير لا يأخذ رقم متدرب.
create sequence if not exists public.trainee_code_seq;
revoke all on sequence public.trainee_code_seq from anon, authenticated;

alter table public.profiles add column if not exists trainee_code text;
alter table public.profiles add constraint profiles_trainee_code_key unique (trainee_code);
grant select (trainee_code) on public.profiles to authenticated;

create or replace function public._assign_trainee_code(p_user uuid) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  update public.profiles
     set trainee_code = (select 'AA-' || case when n < 10000 then lpad(n::text, 4, '0') else n::text end
                           from (select nextval('public.trainee_code_seq') as n where profiles.id is not null) s)
   where id = p_user and trainee_code is null and coalesce(role, 'learner') <> 'admin';
end $$;
revoke all on function public._assign_trainee_code(uuid) from public, anon, authenticated;

create or replace function public._sub_trainee_code() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if new.status = 'active' then
    perform public._assign_trainee_code(new.user_id);
  end if;
  return null;
exception when others then
  raise warning 'trainee_code: %', sqlerrm;
  return null;
end $$;
revoke all on function public._sub_trainee_code() from public, anon, authenticated;

drop trigger if exists sub_trainee_code on public.subscriptions;
create trigger sub_trainee_code after insert or update of status on public.subscriptions
for each row execute function public._sub_trainee_code();

-- المتدربون الحاليون بترتيب أول اشتراك مفعّل
do $$
declare r record;
begin
  for r in select s.user_id from public.subscriptions s where s.status <> 'pending'
            group by s.user_id order by min(s.created_at), s.user_id loop
    perform public._assign_trainee_code(r.user_id);
  end loop;
end $$;
