-- ملخص تسليم الملفات لدورة واحدة (تبويب «الملفات» في إدارة الدورة)؛ للمدير فقط.
-- يُنسب الطلب للدورة عبر lesson_files.unit؛ الطلبات التي بلا file_id لا تُنسب.
create or replace function public.admin_file_delivery_summary_units(p_units text[], p_days int default 7)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare d int := least(90, greatest(1, coalesce(p_days, 7)));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    with l as (
      select g.* from public.file_download_log g join public.lesson_files f on f.id = g.file_id
      where f.unit = any(p_units) and g.created_at > now() - make_interval(days => d))
    select jsonb_build_object(
      'days', d,
      'by_source', coalesce((select jsonb_agg(x) from (select source, count(*) total, count(*) filter (where status = 'ok') ok, count(*) filter (where status = 'failed') failed, count(*) filter (where watermarked) watermarked, round(avg(ms) filter (where status = 'ok')) avg_ms from l group by source) x), '[]'::jsonb),
      'errors', coalesce((select jsonb_agg(x) from (select error_code, source, count(*) n from l where status = 'failed' group by 1, 2 order by n desc limit 20) x), '[]'::jsonb)));
end $$;
revoke all on function public.admin_file_delivery_summary_units(text[], int) from public, anon;
grant execute on function public.admin_file_delivery_summary_units(text[], int) to authenticated;
