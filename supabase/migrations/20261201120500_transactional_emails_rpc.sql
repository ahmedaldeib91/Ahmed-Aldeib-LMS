-- =====================================================================
-- Transactional emails: service-role-only RPCs used by the send-email
-- Edge Function. Migration name: transactional_emails_rpc
--
-- The database hardening removed table CRUD from service_role, so the Edge
-- Function does not read tables directly. It calls exactly two narrow
-- SECURITY DEFINER functions, executable by service_role only:
--   email_claim(log_id, dry)  -> atomically claims a queued row
--                                (queued -> sending) and returns the data
--                                needed to render it; marks it 'skipped' if
--                                the target no longer qualifies.
--   email_mark(log_id, ...)   -> records the outcome (sent/failed/queued).
-- =====================================================================

create or replace function public.email_claim(p_log_id bigint, p_dry boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  l public.email_log;
  d jsonb;
  v_skip text;
  r record;
begin
  if p_dry then
    select * into l from public.email_log where id = p_log_id;
  else
    update public.email_log
       set status = 'sending', updated_at = now()
     where id = p_log_id and status = 'queued'
     returning * into l;
  end if;
  if l.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_claimable');
  end if;

  if l.kind = 'welcome' then
    select p.email, p.full_name into r from public.profiles p where p.id = l.ref_id;
    if r.email is null then v_skip := 'profile missing or no email';
    else d := jsonb_build_object('email', r.email, 'name', r.full_name);
    end if;

  elsif l.kind = 'expiry_reminder' then
    select s.status, s.expires_at, p.email, p.full_name, p.status as pstatus,
           coalesce(nullif(btrim(co.title_ar), ''), nullif(btrim(co.title_en), ''), co.code, s.program_id) as course_title
      into r
      from public.subscriptions s
      join public.profiles p on p.id = s.user_id
      left join public.courses co on co.id = s.program_id
     where s.id = l.ref_id;
    if r.email is null then v_skip := 'subscription or email missing';
    elsif r.status <> 'active' or r.pstatus <> 'active' then v_skip := 'subscription or user not active';
    elsif r.expires_at is null or r.expires_at <= now() then v_skip := 'already expired or no expiry';
    else d := jsonb_build_object('email', r.email, 'name', r.full_name,
                                 'course_title', r.course_title, 'expires_at', r.expires_at);
    end if;

  elsif l.kind = 'certificate_issued' then
    select c.serial, c.holder_name, c.status, p.email, p.full_name,
           coalesce(nullif(btrim(co.title_ar), ''), nullif(btrim(co.title_en), ''), co.code, c.course_id) as course_title
      into r
      from public.certificates c
      join public.profiles p on p.id = c.user_id
      left join public.courses co on co.id = c.course_id
     where c.id = l.ref_id;
    if r.email is null then v_skip := 'certificate or email missing';
    elsif r.status <> 'valid' then v_skip := 'certificate not valid';
    else d := jsonb_build_object('email', r.email, 'name', coalesce(nullif(btrim(r.holder_name), ''), r.full_name),
                                 'course_title', r.course_title, 'serial', r.serial);
    end if;
  else
    v_skip := 'unknown kind';
  end if;

  if v_skip is not null then
    if not p_dry then
      update public.email_log set status = 'skipped', last_error = v_skip, updated_at = now() where id = l.id;
    end if;
    return jsonb_build_object('ok', false, 'reason', 'skipped', 'detail', v_skip);
  end if;

  return jsonb_build_object('ok', true, 'id', l.id, 'kind', l.kind, 'status', l.status, 'data', d);
end $$;

create or replace function public.email_mark(p_log_id bigint, p_status text, p_error text default null,
                                             p_msg_id text default null, p_to text default null)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_status not in ('sent', 'failed', 'queued') then
    raise exception 'invalid status';
  end if;
  update public.email_log
     set status = p_status,
         last_error = case when p_status = 'sent' then null else left(p_error, 500) end,
         provider_message_id = coalesce(left(p_msg_id, 200), provider_message_id),
         to_email = coalesce(left(p_to, 320), to_email),
         sent_at = case when p_status = 'sent' then now() else sent_at end,
         updated_at = now()
   where id = p_log_id and status = 'sending';
  return found;
end $$;

revoke execute on function public.email_claim(bigint, boolean)                   from public, anon, authenticated;
revoke execute on function public.email_mark(bigint, text, text, text, text)     from public, anon, authenticated;
grant  execute on function public.email_claim(bigint, boolean)                   to service_role;
grant  execute on function public.email_mark(bigint, text, text, text, text)     to service_role;
