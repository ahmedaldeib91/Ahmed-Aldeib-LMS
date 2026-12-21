-- SEB لكل دورة: تشغيل/إيقاف لبدء الاختبار وللمراجعة، استثناء متدربين (دائم أو مؤقت)، وسجل محاولات المنع.
-- الأولوية عند بدء الاختبار: استثناء المتدرب، ثم إعداد الاختبار (seb_mode)، ثم إعداد الدورة، ثم الإعداد العام.
-- المراجعة: تُشترط SEB فقط إن فعّلها المدير للدورة. لا يتغير شيء للمتدربين ما لم يُفعَّل خيار.

create table if not exists public.seb_course (
  course_id text primary key references public.courses(id) on delete cascade,
  start_mode text check (start_mode in ('on', 'off')),
  review_on boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.seb_exemptions (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null check (scope in ('start', 'review')),
  until timestamptz,
  created_at timestamptz not null default now(),
  unique (course_id, user_id, scope)
);
create table if not exists public.seb_denials (
  id bigint generated always as identity primary key,
  course_id text not null,
  exam_title text,
  user_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null check (scope in ('start', 'review')),
  ua text,
  created_at timestamptz not null default now()
);
create index if not exists seb_denials_course on public.seb_denials (course_id, created_at desc);

alter table public.seb_course enable row level security;
alter table public.seb_exemptions enable row level security;
alter table public.seb_denials enable row level security;
drop policy if exists seb_course_admin on public.seb_course;
drop policy if exists seb_exemptions_admin on public.seb_exemptions;
drop policy if exists seb_denials_admin on public.seb_denials;
create policy seb_course_admin on public.seb_course for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy seb_exemptions_admin on public.seb_exemptions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy seb_denials_admin on public.seb_denials for select to authenticated using (public.is_admin());
revoke all on public.seb_course, public.seb_exemptions, public.seb_denials from anon, authenticated;
grant select, insert, update, delete on public.seb_course, public.seb_exemptions to authenticated;
grant select on public.seb_denials to authenticated;

drop trigger if exists audit_row on public.seb_course;
create trigger audit_row after insert or delete or update on public.seb_course for each row execute function public._audit_row('exams', 'seb_course', 'course_id');
drop trigger if exists audit_row on public.seb_exemptions;
create trigger audit_row after insert or delete or update on public.seb_exemptions for each row execute function public._audit_row('exams', 'seb_exemption', 'course_id', 'user_id');

create or replace function public._seb_exempt(p_course text, p_scope text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.seb_exemptions x where x.course_id = p_course and x.user_id = auth.uid() and x.scope = p_scope and (x.until is null or x.until > now()));
$$;

create or replace function public._seb_required(e public.exams)
returns boolean language sql stable security definer set search_path = public as $$
  select e.kind is not null and not public._seb_exempt(e.course_id, 'start') and
    case coalesce(e.seb_mode, (select start_mode from public.seb_course c where c.course_id = e.course_id))
      when 'on' then true when 'off' then false
      else coalesce((select enabled from public.seb_settings where id = 1), false) end;
$$;

-- يتحقق أن الطلب صادر من SEB (بالمفاتيح إن أُدخلت، وإلا بعلامة المتصفح)
create or replace function public._seb_verify(p jsonb)
returns void language plpgsql stable security definer set search_path = public as $$
declare s public.seb_settings; k text; url text := coalesce(p ->> 'url', ''); ok boolean := false; ch text := lower(coalesce(p ->> 'config', '')); bh text := lower(coalesce(p ->> 'bek', ''));
begin
  if public.is_admin() then return; end if;
  select * into s from public.seb_settings where id = 1;
  if coalesce(array_length(s.config_keys, 1), 0) + coalesce(array_length(s.exam_keys, 1), 0) > 0 then
    foreach k in array coalesce(s.config_keys, '{}') loop
      if ch <> '' and ch = encode(extensions.digest(url || lower(btrim(k)), 'sha256'), 'hex') then ok := true; end if;
    end loop;
    foreach k in array coalesce(s.exam_keys, '{}') loop
      if bh <> '' and bh = encode(extensions.digest(url || lower(btrim(k)), 'sha256'), 'hex') then ok := true; end if;
    end loop;
    if not ok then raise exception 'seb invalid'; end if;
  else
    if not (coalesce(p ->> 'ua', '') ~* 'SEB[/_ ]' or coalesce(p ->> 'api', '') = 'true') then raise exception 'seb required'; end if;
  end if;
end $$;

create or replace function public._seb_check(e public.exams, p jsonb)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if public._seb_required(e) then perform public._seb_verify(p); end if;
end $$;

revoke all on function public._seb_exempt(text, text), public._seb_verify(jsonb) from public, anon, authenticated;

-- المراجعة: نفس الدالة السابقة مع معامل p_seb وشرط SEB للدورة
drop function if exists public.exam_review(uuid);
create or replace function public.exam_review(p_attempt uuid, p_seb jsonb default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.exam_attempts; sa boolean; se boolean;
begin
  select * into a from public.exam_attempts where id = p_attempt and user_id = auth.uid();
  if not found or a.status = 'in_progress' then raise exception 'attempt not available'; end if;
  sa := coalesce((a.settings ->> 'show_answers')::boolean, false); se := coalesce((a.settings ->> 'show_explanations')::boolean, false);
  if not sa and not se then raise exception 'review disabled'; end if;
  if coalesce((select review_on from public.seb_course c where c.course_id = a.course_id), false) and not public._seb_exempt(a.course_id, 'review') then
    perform public._seb_verify(p_seb);
  end if;
  return (select jsonb_agg(jsonb_build_object('id', q ->> 'id', 'qtype', q ->> 'qtype', 'stem', q ->> 'stem', 'options', q -> 'options', 'stem_en', q ->> 'stem_en', 'options_en', q -> 'options_en', 'image_url', q ->> 'image_url', 'scenario', q -> 'scenario',
      'user_answer', a.answers -> (q ->> 'id'), 'points', q -> 'points',
      'got', (select pq -> 'got' from jsonb_array_elements(a.per_q) pq where pq ->> 'id' = q ->> 'id' limit 1))
      || case when sa then jsonb_build_object('correct', q -> 'correct') else '{}'::jsonb end
      || case when se then jsonb_build_object('explanation', q ->> 'explanation', 'explanation_en', q ->> 'explanation_en', 'explanation_image', q ->> 'explanation_image') else '{}'::jsonb end order by ord)
    from jsonb_array_elements(a.questions) with ordinality as t(q, ord));
end $$;
revoke all on function public.exam_review(uuid, jsonb) from public, anon;
grant execute on function public.exam_review(uuid, jsonb) to authenticated;

-- يسجّل منع متدرب (تبلّغ به الواجهة)؛ مرة كل 10 دقائق لنفس المتدرب والدورة والنوع
create or replace function public.seb_log_denied(p_course text, p_scope text, p_title text, p_ua text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null or p_scope not in ('start', 'review') or not public.has_program_access(p_course) then return; end if;
  if exists (select 1 from public.seb_denials where user_id = uid and course_id = p_course and scope = p_scope and created_at > now() - interval '10 minutes') then return; end if;
  insert into public.seb_denials (course_id, exam_title, user_id, scope, ua) values (p_course, left(p_title, 200), uid, p_scope, left(p_ua, 300));
end $$;
revoke all on function public.seb_log_denied(text, text, text, text) from public, anon;
grant execute on function public.seb_log_denied(text, text, text, text) to authenticated;
