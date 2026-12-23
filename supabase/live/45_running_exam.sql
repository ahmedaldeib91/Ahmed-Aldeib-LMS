-- One session per trainee: tells the site whether the signed-in user has a timed exam running,
-- so a new sign-in does not end the other sessions in the middle of it.
create or replace function public.has_running_exam() returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (select 1 from public.exam_attempts
                 where user_id = auth.uid() and status = 'in_progress' and deadline > now());
$$;
revoke all on function public.has_running_exam() from public, anon;
grant execute on function public.has_running_exam() to authenticated;
