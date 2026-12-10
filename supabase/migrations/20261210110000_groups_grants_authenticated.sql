-- course_groups / group_members had no table privileges for authenticated ("permission denied").
-- RLS stays the gate: admins ALL; members read only their own rows/groups.
do $$ begin
  if not (select relrowsecurity from pg_class where relname='course_groups') or not (select relrowsecurity from pg_class where relname='group_members') then
    raise exception 'RLS not enabled on groups tables';
  end if;
end $$;
grant select, insert, update, delete on public.course_groups to authenticated;
grant select, insert, update, delete on public.group_members to authenticated;
