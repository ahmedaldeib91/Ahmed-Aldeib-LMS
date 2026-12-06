-- رفع حدّ حجم الخريطة الذهنية (map) إلى 400KB لتتسع للخرائط التفصيلية متعددة المستويات
alter table public.unit_resources drop constraint if exists unit_resources_map_check;
alter table public.unit_resources add constraint unit_resources_map_check
  check (map is null or (jsonb_typeof(map) = 'object' and pg_column_size(map) <= 400000));
