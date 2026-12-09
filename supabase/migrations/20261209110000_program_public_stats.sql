-- إحصائيات عامة تلقائية لصفحة البرنامج (البطاقات التعليمية ومجموع أسئلة اختبارات الوحدات والشاملة، مثل عدّاد لوحة الإدارة)
create or replace function public.program_public_stats()
returns table (program_id text, flashcards bigint, questions bigint)
language sql stable security definer set search_path = public as $$
  select c.id,
    coalesce((select sum(jsonb_array_length(r.cards)) from unit_resources r join program_courses pc on pc.course_id = r.unit_id
      where pc.program_id = c.id and r.kind = 'flashcards' and r.status is distinct from 'draft' and jsonb_typeof(r.cards) = 'array'), 0)::bigint,
    (select count(*) from exam_questions eq join exams e on e.id = eq.exam_id where e.course_id = c.id and e.kind <> 'mistakes')::bigint
  from courses c where c.status = 'published';
$$;
revoke execute on function public.program_public_stats() from public;
grant execute on function public.program_public_stats() to anon, authenticated;
