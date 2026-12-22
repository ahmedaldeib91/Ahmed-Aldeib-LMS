-- الدرس بلا فيديو مدته صفر (2026-12-22).
-- 1) دالتا الحفظ كانتا ترفضان مدة أقل من دقيقة؛ تسمحان الآن بصفر.
-- 2) تُصفَّر دقائق كل درس ليس له فيديو ولا رابط. secs والساعات المعلنة للدورة لا تتغير.
create or replace function pg_temp.patch(p_fn regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_old in d) = 0 then raise exception 'patch text not found in %', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch(p.oid::regprocedure, 'not between 1 and 600', 'not between 0 and 600')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('admin_save_curriculum', 'admin_save_lessons');

with nv as (
  select o.course_id, o.lesson_idx
    from public.lesson_outline o
    left join public.lesson_content c using (course_id, lesson_idx)
   where coalesce(c.video_url, '') = '' and coalesce(c.link_url, '') = ''
), u as (
  update public.lesson_outline o set mins = 0 from nv
   where o.course_id = nv.course_id and o.lesson_idx = nv.lesson_idx and o.mins <> 0 returning 1
)
update public.lesson_content c set mins = 0 from nv
 where c.course_id = nv.course_id and c.lesson_idx = nv.lesson_idx and c.mins <> 0;

-- للتراجع: القيم قبل التصفير كانت 10 لكل درس بلا فيديو، عدا (الوحدة: رقم الدرس=الدقائق):
--   capm-pm101: 11=1 · capm-pm201: 31=1
--   pm101: 1=15, 2=14, 3=13, 10=1 · pm201: 0=15, 1=14, 2=18, 3=18
--   pm301: 0=12, 1=14, 2=13, 3=13, 7=1 · pm401: 0=11, 1=16, 2=13, 3=12, 4=12, 5=12, 6=12
--   u731ae755: 0=12, 1=15, 2=14, 3=13
