-- أي الدورات المنشورة فيها مساعد ذكي مفعّل: المعرّف والاسم فقط، ليظهر على صفحة الدورة للزائر. قراءة فقط.
create or replace function public.course_public_assistants()
returns table(program_id text, name text)
language sql stable security definer set search_path = public, pg_temp
as $$
  select a.course_id, a.name from ai_assistants a
    join courses c on c.id = a.course_id and c.status = 'published'
  where a.status = 'active' and a.published_instruction_id is not null;
$$;
grant execute on function public.course_public_assistants() to anon, authenticated;
