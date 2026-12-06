-- ترتيب يدوي بالسحب والإفلات: إضافة عمود sort للاختبارات (يحفظ الترتيب الحالي)، وترتيب الأنشطة بحسب sort بدل ترتيب ثابت بالنوع.
-- لا حذف ولا تغيير للبيانات الحالية سوى تعبئة عمود الترتيب الجديد بالترتيب الحالي نفسه.
alter table public.exams add column if not exists sort int not null default 0;
update public.exams e set sort = r.rn from (select id, row_number() over (partition by course_id, kind order by created_at) rn from public.exams) r where e.id = r.id and e.sort = 0;
update public.unit_resources set sort = case kind when 'flashcards' then 1 else 2 end;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.exams_for_course(text)'::regprocedure);
  d := replace(d, '    ) order by e.created_at), ''[]''::jsonb)', '    ) order by e.sort, e.created_at), ''[]''::jsonb)');
  execute d;
  d := pg_get_functiondef('public.study_plan(text)'::regprocedure);
  d := replace(d, 'select e.created_at ord, jsonb_build_object(', 'select (e.sort::numeric * 1000000000000 + extract(epoch from e.created_at)) ord, jsonb_build_object(');
  d := replace(d, 'order by case ur.kind when ''mindmap'' then 0 else 1 end, ur.sort', 'order by ur.sort, ur.created_at');
  execute d;
end $$;

-- الاختبار الجديد يُوضع في آخر قرنائه (نفس الدورة والنوع) تلقائيًا
create or replace function public.exams_set_sort() returns trigger language plpgsql set search_path = public as $$
begin
  if new.sort is null or new.sort = 0 then
    select coalesce(max(sort), 0) + 1 into new.sort from public.exams where course_id = new.course_id and kind = new.kind;
  end if;
  return new;
end $$;
drop trigger if exists exams_set_sort on public.exams;
create trigger exams_set_sort before insert on public.exams for each row execute function public.exams_set_sort();
