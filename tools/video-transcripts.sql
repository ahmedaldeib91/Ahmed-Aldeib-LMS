-- دروس لها فيديو YouTube وليس لها مصدر معرفة «[فيديو]» بعد.
-- نفّذه في Supabase SQL Editor وانسخ ناتج العمود json إلى ملف lessons.json
-- ثم شغّل: python tools/video-transcripts.py lessons.json out.sql
select coalesce(jsonb_agg(jsonb_build_object(
  'course', pc.program_id, 'unit', l.course_id, 'idx', l.lesson_idx, 'title', l.title,
  'vid', substring(l.video_url from '(?:embed/|v=|youtu\.be/)([A-Za-z0-9_-]{11})')
) order by pc.program_id, l.course_id, l.lesson_idx), '[]'::jsonb) as json
from public.lesson_content l
join public.program_courses pc on pc.course_id = l.course_id
where coalesce(l.video_url, '') <> ''
  and not exists (
    select 1 from public.ai_knowledge_sources s
    where s.course_id = pc.program_id and s.unit_id = l.course_id
      and s.lesson_idx = l.lesson_idx and s.title like '[فيديو]%');
