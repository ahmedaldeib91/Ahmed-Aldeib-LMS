-- بطلب المالك: إلغاء مهلة العشرين ثانية قبل احتساب الدرس مكتملًا.
create or replace function public._lesson_min_dwell() returns interval language sql immutable set search_path to 'public', 'pg_temp' as $$ select interval '0 seconds' $$;
