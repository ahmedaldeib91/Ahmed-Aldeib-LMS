-- Saves the admin-chosen display order of course cards into courses.meta->'order' (0 = first).
-- Admin only; touches nothing but meta.order. The public catalog (js/cloud.js) sorts by it.
-- Rollback: drop function if exists public.admin_reorder_courses(text[]);
--           update public.courses set meta = meta - 'order' where meta ? 'order';
create or replace function public.admin_reorder_courses(p_ids text[])
returns void language plpgsql security definer set search_path = public as $$
declare i int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if p_ids is null or coalesce(array_length(p_ids, 1), 0) = 0 or array_length(p_ids, 1) > 500 then raise exception 'invalid list'; end if;
  for i in 1 .. array_length(p_ids, 1) loop
    update public.courses
       set meta = jsonb_set(coalesce(meta, '{}'::jsonb), '{order}', to_jsonb(i - 1), true)
     where id = p_ids[i];
  end loop;
end $$;
revoke execute on function public.admin_reorder_courses(text[]) from public, anon;
grant execute on function public.admin_reorder_courses(text[]) to authenticated;
