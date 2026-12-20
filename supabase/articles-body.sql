-- نص المقال الكامل واسم الكاتب لجدول articles (صفحة #/blog/<slug>).
-- طُبّق على قاعدة الإنتاج بالترحيل articles_add_body_columns؛ يُحفظ هنا للمرجع.
alter table public.articles
  add column if not exists body_ar text,
  add column if not exists body_en text,
  add column if not exists author_ar text,
  add column if not exists author_en text;
