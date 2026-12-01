-- 20261202100000_lesson_progress_rpcs
-- Close the "forged lesson progress -> certificate" hole.
-- Before: learners wrote public.lesson_progress directly over REST (policy progress_own, FOR ALL),
-- so a learner could insert every lesson of a course and then call claim_certificate.
-- After: lesson_progress is read-only for learners; writes go through SECURITY DEFINER RPCs that
-- check auth, account status, subscription access, lesson visibility and a server-side dwell time.
--
--   lesson_open(p_unit, p_idx)           records the first time the learner opened the lesson
--   lesson_complete(p_unit, p_idx)       marks it done if opened >= dwell ago and the learner's
--                                        previous completion is >= dwell ago (idempotent)
--   lesson_progress_reset(p_units text[]) "ابدأ من جديد": deletes the caller's own progress/opens
--
-- Dwell time: change it in ONE place, public._lesson_min_dwell() (default 20 seconds).
-- Existing lesson_progress rows are untouched except the new opened_at column, backfilled to completed_at.
--
-- ROLLBACK (run as one transaction):
--   begin;
--   drop function if exists public.lesson_open(text, integer);
--   drop function if exists public.lesson_complete(text, integer);
--   drop function if exists public.lesson_progress_reset(text[]);
--   drop function if exists public._lesson_min_dwell();
--   drop policy if exists progress_own_read on public.lesson_progress;
--   create policy progress_own on public.lesson_progress as permissive for all to authenticated
--     using ((auth.uid() = user_id))
--     with check (((auth.uid() = user_id) AND is_active() AND has_course_access(course_id)));
--   grant insert, update, delete on public.lesson_progress to authenticated;
--   alter table public.lesson_progress drop column if exists opened_at;
--   drop table if exists public.lesson_opens;
--   commit;
--   (and redeploy the previous js/cloud.js + js/app.js, ?v=078040)

-- ---------- 1. schema ----------
create table if not exists public.lesson_opens (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  lesson_idx integer not null check (lesson_idx >= 0),
  opened_at timestamptz not null default now(),
  constraint lesson_opens_pkey primary key (user_id, course_id, lesson_idx)
);
alter table public.lesson_opens enable row level security;
revoke all on public.lesson_opens from public, anon, authenticated;
grant select on public.lesson_opens to authenticated;
drop policy if exists lesson_opens_own_read on public.lesson_opens;
create policy lesson_opens_own_read on public.lesson_opens as permissive for select to authenticated
  using ((user_id = (select auth.uid())) or (select public.is_admin()));

alter table public.lesson_progress add column if not exists opened_at timestamptz;
update public.lesson_progress set opened_at = completed_at where opened_at is null;

-- ---------- 2. dwell constant ----------
create or replace function public._lesson_min_dwell()
 returns interval
 language sql
 immutable
 set search_path = public, pg_temp
as $$ select interval '20 seconds' $$;
revoke all on function public._lesson_min_dwell() from public, anon, authenticated;

-- ---------- 3. RPCs ----------
create or replace function public.lesson_open(p_unit text, p_idx integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid(); v timestamptz;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_unit is null or p_idx is null or p_idx < 0 then raise exception 'invalid lesson' using errcode = '22023'; end if;
  if not public.is_active() then raise exception 'account suspended' using errcode = '42501'; end if;
  if not public.has_course_access(p_unit) then raise exception 'no active subscription' using errcode = '42501'; end if;
  if not public.lesson_visible(p_unit, p_idx) then raise exception 'lesson not available' using errcode = '42501'; end if;
  insert into public.lesson_opens (user_id, course_id, lesson_idx) values (uid, p_unit, p_idx)
    on conflict (user_id, course_id, lesson_idx) do nothing;
  select opened_at into v from public.lesson_opens where user_id = uid and course_id = p_unit and lesson_idx = p_idx;
  return jsonb_build_object('opened_at', v,
    'done', exists (select 1 from public.lesson_progress where user_id = uid and course_id = p_unit and lesson_idx = p_idx),
    'min_seconds', ceil(extract(epoch from public._lesson_min_dwell()))::int);
end $$;

create or replace function public.lesson_complete(p_unit text, p_idx integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid(); d interval := public._lesson_min_dwell(); o timestamptz; lastc timestamptz; w numeric;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_unit is null or p_idx is null or p_idx < 0 then raise exception 'invalid lesson' using errcode = '22023'; end if;
  -- idempotent: already completed -> success without further checks
  if exists (select 1 from public.lesson_progress where user_id = uid and course_id = p_unit and lesson_idx = p_idx) then
    return jsonb_build_object('done', true);
  end if;
  if not public.is_active() then raise exception 'account suspended' using errcode = '42501'; end if;
  if not public.has_course_access(p_unit) then raise exception 'no active subscription' using errcode = '42501'; end if;
  if not public.lesson_visible(p_unit, p_idx) then raise exception 'lesson not available' using errcode = '42501'; end if;
  -- serialize this user's completions so the spacing check cannot be raced with parallel calls
  perform pg_advisory_xact_lock(hashtext('lesson_complete:' || uid::text));
  if exists (select 1 from public.lesson_progress where user_id = uid and course_id = p_unit and lesson_idx = p_idx) then
    return jsonb_build_object('done', true);
  end if;
  select opened_at into o from public.lesson_opens where user_id = uid and course_id = p_unit and lesson_idx = p_idx;
  if o is null then
    -- never opened: start the clock now and reject (not an exception, so the open is kept)
    insert into public.lesson_opens (user_id, course_id, lesson_idx) values (uid, p_unit, p_idx) on conflict do nothing;
    return jsonb_build_object('done', false, 'reason', 'not_opened', 'wait_s', ceil(extract(epoch from d))::int);
  end if;
  select max(completed_at) into lastc from public.lesson_progress where user_id = uid and completed_at > now() - d;
  w := greatest(extract(epoch from (o + d) - now()), coalesce(extract(epoch from (lastc + d) - now()), 0));
  if w > 0 then
    return jsonb_build_object('done', false, 'reason', 'too_soon', 'wait_s', greatest(ceil(w), 1)::int);
  end if;
  insert into public.lesson_progress (user_id, course_id, lesson_idx, completed_at, opened_at)
    values (uid, p_unit, p_idx, now(), o)
    on conflict (user_id, course_id, lesson_idx) do nothing;
  return jsonb_build_object('done', true);
end $$;

create or replace function public.lesson_progress_reset(p_units text[])
 returns integer
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_units is null or cardinality(p_units) = 0 or cardinality(p_units) > 500 then raise exception 'invalid units' using errcode = '22023'; end if;
  delete from public.lesson_progress where user_id = uid and course_id = any (p_units);
  get diagnostics n = row_count;
  delete from public.lesson_opens where user_id = uid and course_id = any (p_units);
  return n;
end $$;

revoke all on function public.lesson_open(text, integer) from public, anon;
revoke all on function public.lesson_complete(text, integer) from public, anon;
revoke all on function public.lesson_progress_reset(text[]) from public, anon;
grant execute on function public.lesson_open(text, integer) to authenticated;
grant execute on function public.lesson_complete(text, integer) to authenticated;
grant execute on function public.lesson_progress_reset(text[]) to authenticated;

-- ---------- 4. lock the table ----------
drop policy if exists progress_own on public.lesson_progress;
drop policy if exists progress_own_read on public.lesson_progress;
create policy progress_own_read on public.lesson_progress as permissive for select to authenticated
  using ((auth.uid() = user_id));
revoke insert, update, delete, truncate on public.lesson_progress from public, anon, authenticated;
