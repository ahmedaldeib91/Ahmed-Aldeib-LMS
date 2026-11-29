-- مدير المنصة: الدور محفوظ في profiles.role ولا يستطيع المستخدم تغييره بنفسه.
-- شغّل هذا الملف مرة واحدة في SQL Editor.

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists role text not null default 'learner';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('learner', 'admin'));

-- منع الترقية الذاتية: يستطيع المستخدم تعديل اسمه فقط
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$fn$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- الملف الشخصي عند التسجيل: كل مستخدم جديد 'learner' دائمًا (لا ترقية تلقائية بالبريد،
-- لأن تأكيد البريد معطّل وأي شخص قد يسجّل ببريد المدير لو حُذف حسابه).
-- ترقية المدير تتم يدويًا فقط: update public.profiles set role = 'admin' where id = '<uuid>';
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.email, 'learner');
  return new;
end
$fn$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- تعبئة البريد للحسابات الموجودة
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;

-- ترقية المدير: تتم يدويًا بالمعرّف (UUID) وليس بالبريد، لأن تأكيد البريد معطّل حاليًا.
-- (نُفّذت مرة واحدة على حساب المالك؛ لا تُعِد تشغيلها ببريد مفتوح للتسجيل.)
-- update public.profiles set role = 'admin' where id = '<uuid-من-Authentication-Users>';

-- صلاحيات المدير (قراءة المتعلمين وتقدمهم وإدارة المقالات)
drop policy if exists "admin_read_profiles" on public.profiles;
create policy "admin_read_profiles" on public.profiles for select to authenticated using (public.is_admin());

drop policy if exists "admin_read_progress" on public.lesson_progress;
create policy "admin_read_progress" on public.lesson_progress for select to authenticated using (public.is_admin());

drop policy if exists "admin_read_quiz" on public.quiz_results;
create policy "admin_read_quiz" on public.quiz_results for select to authenticated using (public.is_admin());

drop policy if exists "admin_articles_all" on public.articles;
create policy "admin_articles_all" on public.articles for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant insert, update, delete on public.articles to authenticated;
