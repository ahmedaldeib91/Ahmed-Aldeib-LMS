-- «اختبر أخطاءك» مرتان: قبل الشاملة (أخطاء اختبارات الوحدات) وبعدها (الأخطاء المجمّعة من الاختبارات الشاملة).
-- الاختبار الثاني صف إضافي في exams (kind = 'mistakes') بإعداد phase = 'post_full' ويُقفل حتى تُجرَّب كل الاختبارات الشاملة المنشورة.
create or replace function public._full_taken(p_user uuid, p_course text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.exams f where f.course_id = p_course and f.kind = 'full' and f.status = 'published')
     and not exists (select 1 from public.exams f where f.course_id = p_course and f.kind = 'full' and f.status = 'published'
                     and not exists (select 1 from public.exam_attempts a where a.exam_id = f.id and a.user_id = p_user and a.status in ('submitted', 'expired')));
$$;

do $$
declare d text;
begin
  d := pg_get_functiondef('public._mistake_ids(uuid,text)'::regprocedure);
  d := replace(d, 'create or replace function public._mistake_ids(p_user uuid, p_course text)', 'create or replace function public._mistake_ids(p_user uuid, p_course text, p_exam uuid default null)');
  d := replace(d, 'CREATE OR REPLACE FUNCTION public._mistake_ids(p_user uuid, p_course text)', 'CREATE OR REPLACE FUNCTION public._mistake_ids(p_user uuid, p_course text, p_exam uuid DEFAULT NULL::uuid)');
  d := replace(d, 'from public.exams where course_id = p_course and kind = ''mistakes'' limit 1;', 'from public.exams where (p_exam is not null and id = p_exam) or (p_exam is null and course_id = p_course and kind = ''mistakes'' and coalesce(config ->> ''phase'', '''') <> ''post_full'') limit 1;');
  if position('p_exam' in d) = 0 or position('post_full' in d) = 0 then raise exception 'mistake_ids patch failed'; end if;
  drop function public._mistake_ids(uuid, text);
  execute d;

  d := pg_get_functiondef('public.exam_start(uuid,jsonb)'::regprocedure);
  d := replace(d, 'public._mistake_ids(uid, e.course_id)', 'public._mistake_ids(uid, e.course_id, e.id)');
  d := replace(d, '  if e.kind in (''full'', ''mistakes'') and not public._full_exams_ready(uid, e.course_id) then raise exception ''complete all course requirements first''; end if;',
    '  if e.kind in (''full'', ''mistakes'') and not public._full_exams_ready(uid, e.course_id) then raise exception ''complete all course requirements first''; end if;' || E'\n' ||
    '  if e.kind = ''mistakes'' and e.config ->> ''phase'' = ''post_full'' and not public._full_taken(uid, e.course_id) then raise exception ''complete all course requirements first''; end if;');
  if position('post_full' in d) = 0 or position('e.course_id, e.id' in d) = 0 then raise exception 'exam_start patch failed'; end if;
  execute d;

  d := pg_get_functiondef('public.exams_for_course(text)'::regprocedure);
  d := replace(d, '(e.kind <> ''mistakes'' or coalesce(array_length(public._mistake_ids(auth.uid(), e.course_id), 1), 0) > 0)',
    '(e.kind <> ''mistakes'' or coalesce(array_length(public._mistake_ids(auth.uid(), e.course_id, e.id), 1), 0) > 0 or (e.config ->> ''phase'' = ''post_full'' and not public._full_taken(auth.uid(), e.course_id)))');
  d := replace(d, 'public._mistake_ids(auth.uid(), e.course_id)', 'public._mistake_ids(auth.uid(), e.course_id, e.id)');
  d := replace(d, '''locked'', (e.kind in (''full'', ''mistakes'') and not public._full_exams_ready(auth.uid(), e.course_id))',
    '''locked'', ((e.kind in (''full'', ''mistakes'') and not public._full_exams_ready(auth.uid(), e.course_id)) or (e.kind = ''mistakes'' and e.config ->> ''phase'' = ''post_full'' and not public._full_taken(auth.uid(), e.course_id)))');
  if position('post_full' in d) = 0 then raise exception 'exams_for_course patch failed'; end if;
  execute d;
end $$;

-- الأول (قبل الشاملة) يجمع أخطاء اختبارات الوحدات فقط
update public.exams set config = jsonb_set(coalesce(config, '{}'::jsonb), '{sources}', '["domain"]'::jsonb) where kind = 'mistakes' and coalesce(config ->> 'phase', '') <> 'post_full';

-- الثاني (بعد الشاملة): نسخة من إعدادات الأول لكل دورة، مصدره الاختبارات الشاملة
insert into public.exams (course_id, kind, title, description, instructions, mode, duration_min, pass_pct, max_attempts, shuffle_questions, shuffle_options, scoring, show_score, show_answers, show_explanations, required, protection, status, created_by, config, sort, tools, seconds_per_question, seb_mode)
select m.course_id, 'mistakes', 'اختبر أخطاءك — الاختبارات الشاملة', m.description, m.instructions, m.mode, m.duration_min, m.pass_pct, m.max_attempts, m.shuffle_questions, m.shuffle_options, m.scoring, m.show_score, m.show_answers, m.show_explanations, false, m.protection, m.status, m.created_by,
       jsonb_set(jsonb_set(coalesce(m.config, '{}'::jsonb), '{sources}', '["full"]'::jsonb), '{phase}', '"post_full"'::jsonb), 2, m.tools, m.seconds_per_question, m.seb_mode
from public.exams m
where m.kind = 'mistakes' and coalesce(m.config ->> 'phase', '') <> 'post_full'
  and not exists (select 1 from public.exams x where x.course_id = m.course_id and x.kind = 'mistakes' and x.config ->> 'phase' = 'post_full');

-- exams_for_course يُرجع الآن phase (post_full للاختبار الذي بعد الشاملة)
do $$
declare d text;
begin
  d := pg_get_functiondef('public.exams_for_course(text)'::regprocedure);
  d := replace(d, '''last_attempt'',', '''phase'', e.config ->> ''phase'', ''last_attempt'',');
  if position('''phase'', e.config' in d) = 0 then raise exception 'patch failed'; end if;
  execute d;
end $$;
