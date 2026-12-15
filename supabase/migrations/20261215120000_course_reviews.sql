-- تقييمات الدورات: نجوم (1–5) وتعليق من المتدرب المشترك؛ تظهر في الصفحة الرئيسية بعد أن يُظهرها المدير.
-- الكتابة عبر دوال فقط (لا منح كتابة مباشر على الجدول).
create table if not exists public.course_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  program_id text not null references public.course_access(program_id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 600),
  visible boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, program_id)
);
create index if not exists course_reviews_visible_idx on public.course_reviews (visible, created_at desc);
alter table public.course_reviews enable row level security;

revoke all on public.course_reviews from anon, authenticated;
grant select on public.course_reviews to authenticated;
grant select, insert, update, delete on public.course_reviews to service_role;

create policy course_reviews_own_select on public.course_reviews for select to authenticated
  using (user_id = (select auth.uid()));
create policy course_reviews_admin_select on public.course_reviews for select to authenticated
  using ((select public.is_admin()));

-- إرسال/تحديث تقييم المتدرب لدورة مشترك بها. تعديل التعليق يعيد إخفاء التقييم حتى يراجعه المدير.
create or replace function public.submit_course_review(p_program text, p_rating int, p_comment text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_c text := nullif(btrim(coalesce(p_comment, '')), ''); v_old text; v_vis boolean;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'invalid rating' using errcode = '22023'; end if;
  if v_c is not null and char_length(v_c) > 600 then raise exception 'comment too long' using errcode = '22023'; end if;
  if not exists (select 1 from public.subscriptions s where s.user_id = v_uid and s.program_id = p_program and s.scope = 'full') then
    raise exception 'not subscribed' using errcode = '42501'; end if;
  select comment, visible into v_old, v_vis from public.course_reviews where user_id = v_uid and program_id = p_program;
  insert into public.course_reviews (user_id, program_id, rating, comment)
  values (v_uid, p_program, p_rating, v_c)
  on conflict (user_id, program_id) do update
    set rating = excluded.rating, comment = excluded.comment, updated_at = now(),
        visible = case when coalesce(public.course_reviews.comment, '') = coalesce(excluded.comment, '') then public.course_reviews.visible else false end;
  select visible into v_vis from public.course_reviews where user_id = v_uid and program_id = p_program;
  return jsonb_build_object('ok', true, 'visible', v_vis);
end $$;
revoke all on function public.submit_course_review(text, int, text) from public, anon;
grant execute on function public.submit_course_review(text, int, text) to authenticated;

-- الصفحة الرئيسية: التقييمات الظاهرة فقط (بتعليق)، باسم أول + أول حرف من الاسم الأخير
create or replace function public.public_course_reviews(p_limit int default 12)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with v as (
    select r.id, r.program_id, r.rating, r.comment, r.created_at,
           case when array_length(string_to_array(btrim(coalesce(p.full_name, '')), ' '), 1) > 1
                then split_part(btrim(p.full_name), ' ', 1) || ' ' || left(reverse(split_part(reverse(btrim(p.full_name)), ' ', 1)), 1) || '.'
                else nullif(btrim(coalesce(p.full_name, '')), '') end as name
    from public.course_reviews r left join public.profiles p on p.id = r.user_id
    where r.visible and r.comment is not null)
  select jsonb_build_object(
    'avg', coalesce((select round(avg(rating)::numeric, 1) from v), 0),
    'count', (select count(*) from v),
    'items', coalesce((select jsonb_agg(to_jsonb(x)) from (select id, program_id, rating, comment, name, created_at from v order by created_at desc limit greatest(1, least(coalesce(p_limit, 12), 30))) x), '[]'::jsonb));
$$;
revoke all on function public.public_course_reviews(int) from public;
grant execute on function public.public_course_reviews(int) to anon, authenticated;

-- المدير: كل التقييمات
create or replace function public.admin_course_reviews()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select r.id, r.program_id, r.rating, r.comment, r.visible, r.created_at, r.updated_at, p.full_name, p.email
    from public.course_reviews r left join public.profiles p on p.id = r.user_id) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_course_reviews() from public, anon;
grant execute on function public.admin_course_reviews() to authenticated;

-- المدير: إظهار/إخفاء تقييم من الصفحة الرئيسية
create or replace function public.admin_set_review_visible(p_id uuid, p_visible boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.course_reviews set visible = coalesce(p_visible, false) where id = p_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
end $$;
revoke all on function public.admin_set_review_visible(uuid, boolean) from public, anon;
grant execute on function public.admin_set_review_visible(uuid, boolean) to authenticated;
