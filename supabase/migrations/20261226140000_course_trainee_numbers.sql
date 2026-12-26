-- رقم متدرب لكل دورة (PMP-0001، RMP-0001): تسلسل مستقل لكل برنامج، يُمنح عند أول اشتراك مفعّل فيه.
-- لا يُعاد استخدام رقم أبدًا (العدّاد لا يرجع)، ويبقى للمتدرب إن أُلغي اشتراكه أو حُذف ثم أعيد.
-- رمز الدورة تضيفه الواجهة؛ القاعدة تخزّن الرقم فقط. المدير لا يأخذ رقمًا.
create table if not exists public.course_trainee_counters (
  program_id text primary key,
  last_no integer not null
);
create table if not exists public.course_trainees (
  user_id uuid not null references public.profiles(id) on delete cascade,
  program_id text not null,
  trainee_no integer not null,
  created_at timestamptz not null default now(),
  primary key (user_id, program_id),
  unique (program_id, trainee_no)
);
alter table public.course_trainee_counters enable row level security;
alter table public.course_trainees enable row level security;
revoke all on public.course_trainee_counters, public.course_trainees from anon, authenticated;
grant select on public.course_trainees to authenticated;
create policy course_trainees_select on public.course_trainees for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create or replace function public._assign_course_trainee(p_user uuid, p_program text) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n integer;
begin
  -- قفل لكل (متدرب، دورة) حتى لا يُستهلك رقمان عند التسجيل المتزامن
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_program, 0));
  if exists (select 1 from public.course_trainees where user_id = p_user and program_id = p_program) then return; end if;
  if not exists (select 1 from public.profiles where id = p_user and coalesce(role, 'learner') <> 'admin') then return; end if;
  insert into public.course_trainee_counters as c (program_id, last_no) values (p_program, 1)
    on conflict (program_id) do update set last_no = c.last_no + 1
    returning last_no into n;
  insert into public.course_trainees (user_id, program_id, trainee_no) values (p_user, p_program, n);
end $$;
revoke all on function public._assign_course_trainee(uuid, text) from public, anon, authenticated;

create or replace function public._sub_course_trainee() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if new.status = 'active' then
    perform public._assign_course_trainee(new.user_id, new.program_id::text);
  end if;
  return null;
end $$;
revoke all on function public._sub_course_trainee() from public, anon, authenticated;

drop trigger if exists sub_course_trainee on public.subscriptions;
create trigger sub_course_trainee after insert or update of status, program_id on public.subscriptions
for each row execute function public._sub_course_trainee();

-- الحاليون بترتيب أول اشتراك في كل دورة
do $$
declare r record;
begin
  for r in select s.user_id, s.program_id::text as program_id from public.subscriptions s where s.status <> 'pending'
            group by s.user_id, s.program_id order by s.program_id, min(s.created_at), s.user_id loop
    perform public._assign_course_trainee(r.user_id, r.program_id);
  end loop;
end $$;
