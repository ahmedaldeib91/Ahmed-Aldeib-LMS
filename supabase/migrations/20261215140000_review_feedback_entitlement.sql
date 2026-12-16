-- تشديد الصلاحية: التقييم والتوصية لمشترك اشتراكه فعّال وغير منتهٍ وحسابه فعّال (نفس شرط has_program_access).
create or replace function public.has_full_subscription(p_user uuid, p_program text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.subscriptions s join public.profiles p on p.id = s.user_id
    where s.user_id = p_user and s.program_id = p_program and s.scope = 'full'
      and s.status = 'active' and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now())
      and p.status = 'active');
$$;
revoke all on function public.has_full_subscription(uuid, text) from public, anon, authenticated;

create or replace function public.submit_course_review(p_program text, p_rating int, p_comment text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_c text := nullif(btrim(coalesce(p_comment, '')), ''); v_vis boolean;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'invalid rating' using errcode = '22023'; end if;
  if v_c is not null and char_length(v_c) > 600 then raise exception 'comment too long' using errcode = '22023'; end if;
  if not public.has_full_subscription(v_uid, p_program) then raise exception 'not subscribed' using errcode = '42501'; end if;
  insert into public.course_reviews (user_id, program_id, rating, comment)
  values (v_uid, p_program, p_rating, v_c)
  on conflict (user_id, program_id) do update
    set rating = excluded.rating, comment = excluded.comment, updated_at = now(),
        visible = case when coalesce(public.course_reviews.comment, '') = coalesce(excluded.comment, '') then public.course_reviews.visible else false end;
  select visible into v_vis from public.course_reviews where user_id = v_uid and program_id = p_program;
  return jsonb_build_object('ok', true, 'visible', v_vis);
end $$;

create or replace function public.submit_course_feedback(p_program text, p_body text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_b text := btrim(coalesce(p_body, '')); v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if char_length(v_b) < 5 or char_length(v_b) > 1500 then raise exception 'invalid body' using errcode = '22023'; end if;
  if not public.has_full_subscription(v_uid, p_program) then raise exception 'not subscribed' using errcode = '42501'; end if;
  if (select count(*) from public.course_feedback where user_id = v_uid and program_id = p_program and created_at > now() - interval '1 day') >= 5 then
    raise exception 'rate limit' using errcode = '54000'; end if;
  insert into public.course_feedback (user_id, program_id, body) values (v_uid, p_program, v_b) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
