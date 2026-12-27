-- روابط جروبات واتساب لكل برنامج: يقرؤها المشترك النشط في البرنامج والمدير فقط.
-- الروابط نفسها تُدخل في القاعدة مباشرة ولا تُكتب هنا لأن المستودع عام.
create table if not exists public.program_groups (
  program_id text primary key,
  url text not null check (url like 'https://chat.whatsapp.com/%'),
  updated_at timestamptz not null default now()
);
alter table public.program_groups enable row level security;
revoke all on public.program_groups from anon, authenticated;
grant select on public.program_groups to authenticated;
drop policy if exists program_groups_read on public.program_groups;
create policy program_groups_read on public.program_groups for select to authenticated using (
  public.is_admin()
  or exists (
    select 1 from public.subscriptions s join public.profiles p on p.id = s.user_id
    where s.user_id = auth.uid() and s.program_id = program_groups.program_id and s.status = 'active'
      and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now()) and p.status = 'active')
);
