-- contact-submit: حد لكل IP (يُخزَّن هاش مملّح فقط، لا العنوان نفسه).
alter table public.contact_messages add column if not exists ip_hash text;
create index if not exists contact_messages_ip_hash_idx on public.contact_messages (ip_hash, created_at desc) where ip_hash is not null;
