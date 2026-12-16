-- Contact messages: visitors write from the public "Contact us" page. Writes happen ONLY through the edge function
-- `contact-submit` (service role): validation, honeypot, rate limits and the email to the owner live there.
-- Visitors and learners have NO table access; admins can read and update (status/note) through RLS.
-- Rollback: drop table public.contact_messages;
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 2 and 80),
  email text not null check (char_length(email) between 5 and 254),
  phone text check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  topic text not null default 'general' check (topic in ('general', 'subscription', 'pmp', 'capm', 'inperson', 'technical', 'other')),
  message text not null check (char_length(message) between 10 and 2000),
  lang text check (lang in ('ar', 'en')),
  status text not null default 'new' check (status in ('new', 'read', 'replied')),
  note text check (char_length(note) <= 500),
  email_sent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists contact_messages_created_idx on public.contact_messages (created_at desc);
create index if not exists contact_messages_email_idx on public.contact_messages (lower(email), created_at desc);
alter table public.contact_messages enable row level security;

drop policy if exists "contactmsg_admin_select" on public.contact_messages;
drop policy if exists "contactmsg_admin_update" on public.contact_messages;
create policy "contactmsg_admin_select" on public.contact_messages for select to authenticated using (public.is_admin());
create policy "contactmsg_admin_update" on public.contact_messages for update to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.contact_messages from anon, authenticated;
grant select on public.contact_messages to authenticated;
grant update (status, note, updated_at) on public.contact_messages to authenticated;
grant select, insert, update, delete on public.contact_messages to service_role;
