-- Ahmed Aldeib LMS: مخطط قاعدة البيانات. الصقه في SQL Editor داخل لوحة Supabase ثم Run.
-- كل الجداول محمية بـ RLS: كل متعلم يرى بياناته فقط، والمقالات المنشورة تُقرأ للعامة.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users on delete cascade,
  course_id text not null,
  lesson_idx int not null check (lesson_idx >= 0),
  completed_at timestamptz not null default now(),
  primary key (user_id, course_id, lesson_idx)
);

create table if not exists public.quiz_results (
  user_id uuid not null references auth.users on delete cascade,
  course_id text not null,
  best_score int not null check (best_score between 0 and 100),
  passed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

create table if not exists public.articles (
  slug text primary key,
  category text not null,
  title_ar text not null,
  title_en text,
  summary_ar text,
  summary_en text,
  image_url text,
  is_published boolean not null default false,
  published_at timestamptz
);

alter table public.profiles enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.quiz_results enable row level security;
alter table public.articles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "progress_own" on public.lesson_progress;
create policy "progress_own" on public.lesson_progress for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "quiz_own" on public.quiz_results;
create policy "quiz_own" on public.quiz_results for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "articles_public_read" on public.articles;
create policy "articles_public_read" on public.articles for select to anon, authenticated using (is_published);

-- إنشاء الملف الشخصي تلقائيًا عند التسجيل
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end
$fn$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- صلاحيات واجهة API (RLS يبقى هو المُقيِّد الفعلي)
grant usage on schema public to anon, authenticated;
grant select on public.articles to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.lesson_progress, public.quiz_results to authenticated;
