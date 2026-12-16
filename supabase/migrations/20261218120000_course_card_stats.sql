-- أعداد محتوى كل دورة لبطاقة المتدرب: أرقام فقط، دون أي محتوى. قراءة فقط؛ لا تغيّر أي بيانات.
create or replace function public.course_card_stats()
returns table(program_id text, questions bigint, flashcards bigint, files bigint, mindmaps bigint)
language sql stable security definer set search_path = public, pg_temp
as $$
  with u as (
    select pc.program_id, pc.course_id from program_courses pc
      join courses c on c.id = pc.program_id and c.status = 'published'
      join course_units cu on cu.course_id = pc.course_id and not cu.hidden
  )
  select c.id,
    (select count(distinct eq.question_id) from exam_questions eq join exams e on e.id = eq.exam_id
      where e.course_id = c.id and e.status = 'published' and e.kind <> 'mistakes'),
    (select coalesce(sum(jsonb_array_length(r.cards)), 0) from unit_resources r join u on u.course_id = r.unit_id
      where u.program_id = c.id and r.kind = 'flashcards' and r.status is distinct from 'draft' and jsonb_typeof(r.cards) = 'array')::bigint,
    (select count(*) from lesson_files f join u on u.course_id = f.unit
      join lesson_outline o on o.course_id = f.unit and o.lesson_idx = f.lesson_idx and o.status = 'published' and not o.hidden
      where u.program_id = c.id),
    (select count(*) from unit_resources r join u on u.course_id = r.unit_id
      where u.program_id = c.id and r.kind = 'mindmap' and r.status is distinct from 'draft')
  from courses c where c.status = 'published';
$$;
grant execute on function public.course_card_stats() to anon, authenticated;
