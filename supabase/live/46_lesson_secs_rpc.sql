-- حفظ مدة الدرس بالثواني من لوحة الإدارة (المدير فقط). يكتب العمود secs وحده.
create or replace function public.admin_set_lesson_secs(p_items jsonb)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare e jsonb; n int := 0; k int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 2000 then raise exception 'invalid items'; end if;
  for e in select * from jsonb_array_elements(p_items) loop
    if coalesce((e ->> 'secs')::int, 0) not between 1 and 36000 then raise exception 'invalid seconds'; end if;
    update public.lesson_outline set secs = (e ->> 'secs')::int
     where course_id = e ->> 'u' and lesson_idx = (e ->> 'i')::int;
    get diagnostics k = row_count; n := n + k;
  end loop;
  return n;
end
$function$;

revoke execute on function public.admin_set_lesson_secs(jsonb) from public, anon;
grant execute on function public.admin_set_lesson_secs(jsonb) to authenticated;
