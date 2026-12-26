-- تعديل رقم المتدرب يدويًا عند الحاجة (المدير فقط). الرقم لا يتكرر داخل الدورة.
-- التوزيع التلقائي يتخطّى الأرقام المشغولة يدويًا، ولا يقفز العدّاد بسبب رقم كبير.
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
    exit when not exists (select 1 from public.course_trainees where program_id = p_program and trainee_no = n);
  end loop;
  insert into public.course_trainees (user_id, program_id, trainee_no) values (p_user, p_program, n);
end $$;
revoke all on function public._assign_course_trainee(uuid, text) from public, anon, authenticated;

create or replace function public.admin_set_trainee_no(p_user uuid, p_program text, p_no integer) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_no is null or p_no < 1 or p_no > 999999 then raise exception 'invalid trainee number'; end if;
  -- يشترط أن يكون للمستخدم رقم سابق في هذه الدورة
  begin
    update public.course_trainees set trainee_no = p_no where user_id = p_user and program_id = p_program;
    if not found then raise exception 'no trainee record'; end if;
  exception when unique_violation then
    raise exception 'trainee number taken';
  end;
end $$;
revoke all on function public.admin_set_trainee_no(uuid, text, integer) from public, anon;
grant execute on function public.admin_set_trainee_no(uuid, text, integer) to authenticated;
