-- ربط متدرب الشركة بحسابه في المنصة: يضيفه لأعضاء المجموعة ويعطيه رقم الشركة نفسه إن كان بصيغة أرقام المنصة.
alter table public.group_external_trainees add column if not exists linked_user uuid references public.profiles(id) on delete set null;

create or replace function public.admin_link_company_trainee(p_group uuid, p_ref text, p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g public.course_groups; v_short text; m text[]; v_no integer; v_cur integer; v_warn jsonb := '[]'::jsonb;
  reserved constant uuid := '00000000-0000-0000-0000-000000000000';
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
  if m is not null then
    v_no := m[1]::integer;
    perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || g.course_id, 0));
    select trainee_no into v_cur from public.course_trainees where user_id = p_user and program_id = g.course_id;
    if found then
      if v_cur <> v_no then v_warn := v_warn || to_jsonb('user_has_other_number'::text); end if;
    elsif exists (select 1 from public.course_trainee_issued where program_id = g.course_id and trainee_no = v_no and user_id not in (reserved, p_user)) then
      v_warn := v_warn || to_jsonb('number_already_used'::text);
    else
      delete from public.course_trainee_issued where program_id = g.course_id and trainee_no = v_no and user_id = reserved;
      insert into public.course_trainees (user_id, program_id, trainee_no) values (p_user, g.course_id, v_no);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'warnings', v_warn);
end $$;
revoke execute on function public.admin_link_company_trainee(uuid, text, uuid) from public, anon;
grant execute on function public.admin_link_company_trainee(uuid, text, uuid) to authenticated;

-- إعادة الإرسال لا تنبّه على رقم صار لصاحبه بعد الربط.
do $do$
declare d text := pg_get_functiondef('public.import_company_group(jsonb)'::regprocedure);
  old text := 'where program_id = v_course and trainee_no = v_no) then';
begin
  if position(old in d) = 0 then raise exception 'pattern not found'; end if;
  execute replace(d, old, 'where program_id = v_course and trainee_no = v_no and user_id is distinct from (select x.linked_user from public.group_external_trainees x where x.group_id = g.id and x.trainee_ref = v_ref)) then');
end $do$;
