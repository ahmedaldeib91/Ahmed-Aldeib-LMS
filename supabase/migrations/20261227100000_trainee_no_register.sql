-- سجل دائم لكل رقم متدرب خُصّص: لا يُعاد استخدامه لغير صاحبه (ولو أُلغي التسجيل أو حُذف الحساب أو عُدّل الرقم).
create table if not exists public.course_trainee_issued (
  program_id text not null,
  trainee_no integer not null,
  user_id uuid not null, -- بلا مفتاح أجنبي عمدًا: يبقى السجل بعد حذف الحساب
  issued_at timestamptz not null default now(),
  primary key (program_id, trainee_no)
);
alter table public.course_trainee_issued enable row level security;
revoke all on public.course_trainee_issued from anon, authenticated;

insert into public.course_trainee_issued (program_id, trainee_no, user_id)
  select program_id, trainee_no, user_id from public.course_trainees
  on conflict do nothing;

-- يغطي كل طرق الكتابة: التوزيع التلقائي والتعديل اليدوي
create or replace function public._register_trainee_no() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  insert into public.course_trainee_issued (program_id, trainee_no, user_id)
    values (new.program_id, new.trainee_no, new.user_id) on conflict do nothing;
  if exists (select 1 from public.course_trainee_issued
             where program_id = new.program_id and trainee_no = new.trainee_no and user_id <> new.user_id) then
    raise exception 'trainee number taken';
  end if;
  return new;
end $$;
revoke all on function public._register_trainee_no() from public, anon, authenticated;

drop trigger if exists course_trainee_register on public.course_trainees;
create trigger course_trainee_register before insert or update of trainee_no, program_id on public.course_trainees
for each row execute function public._register_trainee_no();

create or replace function public._assign_course_trainee(p_user uuid, p_program text) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_program, 0));
  if exists (select 1 from public.course_trainees where user_id = p_user and program_id = p_program) then return; end if;
  if not exists (select 1 from public.profiles where id = p_user and coalesce(role, 'learner') <> 'admin') then return; end if;
  loop
    insert into public.course_trainee_counters as c (program_id, last_no) values (p_program, 1)
      on conflict (program_id) do update set last_no = c.last_no + 1
      returning last_no into n;
    exit when not exists (select 1 from public.course_trainee_issued where program_id = p_program and trainee_no = n);
  end loop;
  insert into public.course_trainees (user_id, program_id, trainee_no) values (p_user, p_program, n);
end $$;
revoke all on function public._assign_course_trainee(uuid, text) from public, anon, authenticated;
