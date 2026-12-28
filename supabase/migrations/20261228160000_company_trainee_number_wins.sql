-- رقم المتدرب لمتدربي الشركة هو رقم الشركة نفسه.
-- السبب: أرقام حسابات محذوفة تبقى في course_trainee_issued فيُرفض رقم الشركة ويُعطى المتدرب رقمًا آخر.
-- الرقم «مشغول» فقط إن كان لمتدرب قائم في course_trainees؛ المحذوف والمحجوز يُحرَّران لرقم الشركة.

create or replace function public._apply_company_trainee_no(p_user uuid, p_course text, p_no integer) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_course, 0));
  if exists (select 1 from public.course_trainees where program_id = p_course and trainee_no = p_no and user_id <> p_user) then return false; end if;
  delete from public.course_trainee_issued where program_id = p_course and trainee_no = p_no and user_id <> p_user;
  insert into public.course_trainees (user_id, program_id, trainee_no) values (p_user, p_course, p_no)
  on conflict (user_id, program_id) do update set trainee_no = excluded.trainee_no;
  return true;
end $$;
revoke execute on function public._apply_company_trainee_no(uuid, text, integer) from public, anon, authenticated;

create or replace function public.admin_link_company_trainee(p_group uuid, p_ref text, p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.course_groups; v_short text; m text[]; v_warn jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into g from public.course_groups where id = p_group and source = 'company';
  if not found then raise exception 'group not found'; end if;
  if not exists (select 1 from public.profiles where id = p_user and coalesce(role, 'learner') <> 'admin') then raise exception 'user not found'; end if;
  update public.group_external_trainees set linked_user = p_user, updated_at = now() where group_id = p_group and trainee_ref = p_ref;
  if not found then raise exception 'trainee not found'; end if;
  begin
    insert into public.group_members (group_id, user_id) values (p_group, p_user) on conflict do nothing;
  exception when others then v_warn := v_warn || to_jsonb('not_added_to_group'::text);
  end;
  v_short := case when g.course_id = 'pmicp' then 'CP' else upper(g.course_id) end;
  m := regexp_match(p_ref, '^REG-' || v_short || '-A-0*([1-9][0-9]{0,5})$');
  if m is not null and not public._apply_company_trainee_no(p_user, g.course_id, m[1]::integer) then
    v_warn := v_warn || to_jsonb('number_already_used'::text);
  end if;
  return jsonb_build_object('ok', true, 'warnings', v_warn);
end $$;

-- تصحيح المربوطين حاليًا
do $$
declare r record; m text[];
begin
  for r in select x.linked_user as u, g.course_id as c, x.trainee_ref as ref
    from public.group_external_trainees x join public.course_groups g on g.id = x.group_id
    where x.linked_user is not null order by x.updated_at loop
    m := regexp_match(r.ref, '^REG-' || (case when r.c = 'pmicp' then 'CP' else upper(r.c) end) || '-A-0*([1-9][0-9]{0,5})$');
    if m is not null and not public._apply_company_trainee_no(r.u, r.c, m[1]::integer) then
      raise warning 'company trainee number % is held by another trainee', r.ref;
    end if;
  end loop;
end $$;
