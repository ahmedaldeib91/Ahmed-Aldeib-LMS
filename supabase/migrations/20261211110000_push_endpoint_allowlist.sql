-- Security hardening (found by review): a learner could insert an arbitrary URL as "endpoint" and make push-send call it (SSRF).
-- Restrict endpoints to the known Web Push services (https only, host must be followed directly by "/", so "host@evil" tricks fail).
-- Rollback: alter table public.push_subscriptions drop constraint if exists push_endpoint_allowlist;
delete from public.push_subscriptions where endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)/';
alter table public.push_subscriptions drop constraint if exists push_endpoint_allowlist;
alter table public.push_subscriptions add constraint push_endpoint_allowlist
  check (length(endpoint) <= 700 and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)/');
