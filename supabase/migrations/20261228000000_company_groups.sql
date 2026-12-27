-- استقبال المجموعات التدريبية من منصة الشركة: إضافي فقط، لا يمس التسجيل ولا الاشتراكات ولا أعضاء المجموعات الحاليين.
alter table public.course_groups
  add column if not exists source text not null default 'manual' check (source in ('manual', 'company')),
  add column if not exists external_id text check (external_id is null or length(external_id) between 1 and 100),
  add column if not exists external_course_name text,
  add column if not exists received_at timestamptz;
create unique index if not exists course_groups_external_id_uidx on public.course_groups (external_id) where external_id is not null;

-- متدربو الشركة (لا حساب لهم في المنصة): يقرؤهم المدير فقط، ويكتبهم الخادم فقط.
create table if not exists public.group_external_trainees (
  group_id uuid not null references public.course_groups(id) on delete cascade,
  trainee_ref text not null check (length(trainee_ref) between 1 and 60),
  name text not null check (length(name) between 1 and 200),
  email text not null default '' check (length(email) <= 200),
  phone text not null default '' check (length(phone) <= 40),
  received_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (group_id, trainee_ref)
);
alter table public.group_external_trainees enable row level security;
drop policy if exists group_external_trainees_admin_read on public.group_external_trainees;
create policy group_external_trainees_admin_read on public.group_external_trainees for select to authenticated using ((select public.is_admin()));
revoke all on public.group_external_trainees from anon, authenticated;
grant select on public.group_external_trainees to authenticated;

insert into public.admin_alert_prefs (key) values ('company_group') on conflict (key) do nothing;

-- الاستيراد كله في معاملة واحدة؛ لا تستدعيه إلا دالة الاستقبال (service_role).
create or replace function public.import_company_group(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ext text := btrim(coalesce(p ->> 'group_id', ''));
  v_course text := lower(btrim(coalesce(p ->> 'course_id', '')));
  v_name text := btrim(coalesce(p ->> 'group_name', ''));
  v_code text := upper(btrim(coalesce(p ->> 'group_code', '')));
  v_start date; v_end date;
  g public.course_groups; v_created boolean := false; t jsonb;
  v_ref text; v_tname text; v_email text; v_phone text; m text[]; v_no integer; v_short text;
  v_added integer := 0; v_updated integer := 0; v_total integer; v_seen text[] := '{}'; v_warn jsonb := '[]'::jsonb;
  reserved constant uuid := '00000000-0000-0000-0000-000000000000'; -- رقم محجوز لمتدرب من الشركة
begin
  if length(v_ext) not between 1 and 100 then raise exception 'invalid:group_id'; end if;
  if not exists (select 1 from public.courses where id = v_course) then raise exception 'unknown_course'; end if;
  if length(v_name) not between 1 and 200 then raise exception 'invalid:group_name'; end if;
  begin
    v_start := nullif(p ->> 'starts_at', '')::date; v_end := nullif(p ->> 'ends_at', '')::date;
  exception when others then raise exception 'invalid:dates'; end;
  if v_start is not null and v_end is not null and v_end < v_start then raise exception 'invalid:dates'; end if;
  if jsonb_typeof(p -> 'trainees') is distinct from 'array' or jsonb_array_length(p -> 'trainees') > 1000 then raise exception 'invalid:trainees'; end if;
  v_short := case when v_course = 'pmicp' then 'CP' else upper(v_course) end;

  perform pg_advisory_xact_lock(hashtextextended('company-group:' || v_ext, 0));
  select * into g from public.course_groups where external_id = v_ext;
  if found then
    if g.course_id <> v_course then raise exception 'course_mismatch'; end if;
    update public.course_groups set name = v_name, starts_at = v_start, ends_at = v_end, received_at = now(),
      external_course_name = left(coalesce(p ->> 'course_name', ''), 200) where id = g.id;
  else
    if length(v_code) > 30 or exists (select 1 from public.course_groups where course_id = v_course and code = v_code) then v_code := ''; end if;
    insert into public.course_groups (course_id, code, name, starts_at, ends_at, notes, source, external_id, external_course_name, received_at)
    values (v_course, v_code, v_name, v_start, v_end, left(coalesce(p ->> 'notes', ''), 1000), 'company', v_ext, left(coalesce(p ->> 'course_name', ''), 200), now())
    returning * into g;
    v_created := true;
  end if;

  for t in select * from jsonb_array_elements(p -> 'trainees') loop
    v_ref := btrim(coalesce(t ->> 'trainee_number', ''));
    v_tname := btrim(coalesce(t ->> 'name', ''));
    v_email := btrim(coalesce(t ->> 'email', ''));
    v_phone := btrim(coalesce(t ->> 'phone', ''));
    if length(v_ref) not between 1 and 60 then raise exception 'invalid:trainee_number'; end if;
    if length(v_tname) not between 1 and 200 then raise exception 'invalid:trainee_name'; end if;
    if length(v_email) > 200 or length(v_phone) > 40 then raise exception 'invalid:trainee_contact'; end if;
    if v_ref = any (v_seen) then raise exception 'duplicate_trainee_number'; end if;
    v_seen := v_seen || v_ref;
    if exists (select 1 from public.group_external_trainees where group_id = g.id and trainee_ref = v_ref) then
      update public.group_external_trainees set name = v_tname, email = v_email, phone = v_phone, updated_at = now() where group_id = g.id and trainee_ref = v_ref;
      v_updated := v_updated + 1;
    else
      insert into public.group_external_trainees (group_id, trainee_ref, name, email, phone) values (g.id, v_ref, v_tname, v_email, v_phone);
      v_added := v_added + 1;
    end if;
    /* رقم بصيغة أرقام المنصة: نحجزه حتى لا يُعطى آليًا لمتدرب آخر (الرقم نفسه يُحفظ كما وصل) */
    m := regexp_match(v_ref, '^REG-' || v_short || '-A-0*([1-9][0-9]{0,5})$');
    if m is not null then
      v_no := m[1]::integer;
      if exists (select 1 from public.course_trainees where program_id = v_course and trainee_no = v_no) then
        v_warn := v_warn || jsonb_build_object('trainee_number', v_ref, 'warning', 'number_already_used_on_platform');
      else
        insert into public.course_trainee_issued (program_id, trainee_no, user_id) values (v_course, v_no, reserved) on conflict do nothing;
      end if;
    end if;
  end loop;

  select count(*) into v_total from public.group_external_trainees where group_id = g.id;
  if v_created then
    perform public._admin_alert('company_group', 'مجموعة تدريبية جديدة من الشركة',
      v_name || ' · ' || v_short || ' · ' || v_total || ' متدرب', '#/admin/courses', 'aa:cgroup:' || g.id);
  end if;
  return jsonb_build_object('group_id', v_ext, 'platform_group_code', g.code, 'created', v_created,
    'trainees_added', v_added, 'trainees_updated', v_updated, 'trainees_total', v_total, 'warnings', v_warn);
end $$;
revoke execute on function public.import_company_group(jsonb) from public, anon, authenticated;
grant execute on function public.import_company_group(jsonb) to service_role;
