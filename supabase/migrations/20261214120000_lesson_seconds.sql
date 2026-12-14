-- مدة الفيديو الدقيقة بالثواني لكل درس (mins تبقى كما هي: الدقائق المقربة)
alter table public.lesson_outline add column if not exists secs integer check (secs is null or secs between 1 and 36000);

-- تغيير رابط الفيديو يُلغي المدة القديمة
create or replace function public.lesson_content_secs_reset() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.video_url is distinct from old.video_url then
    update public.lesson_outline set secs = null where course_id = new.course_id and lesson_idx = new.lesson_idx;
  end if;
  return new;
end $$;
revoke execute on function public.lesson_content_secs_reset() from public, anon, authenticated;
drop trigger if exists lesson_content_secs_reset on public.lesson_content;
create trigger lesson_content_secs_reset after update of video_url on public.lesson_content
  for each row execute function public.lesson_content_secs_reset();

-- مدد الفيديوهات الحالية (من يوتيوب)
update public.lesson_outline o set secs = v.secs
from (values ('capm-pm101',0,262),('capm-pm101',1,186),('capm-pm101',2,300),('capm-pm101',3,189),('capm-pm101',4,68),
             ('capm-pm101',5,62),('capm-pm101',6,104),('capm-pm101',7,285),('capm-pm101',8,112),('pm101',0,299)) as v(course_id, lesson_idx, secs)
where o.course_id = v.course_id and o.lesson_idx = v.lesson_idx;
