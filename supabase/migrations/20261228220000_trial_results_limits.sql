-- تصحيح تحصين نتائج الاختبار التجريبي:
-- 1) حدود لحجم بيانات المجالات وقيمها.
-- 2) بصمة العنوان بمفتاح سرّي لا يقرؤه أحد، وتُمحى بعد يوم.
-- 3) عناوين IPv6 تُحسب بالشبكة /64، فلا يُتجاوز الحد بتبديل العنوان داخلها.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.trial_secret (id boolean primary key default true check (id), key bytea not null);
insert into private.trial_secret (key) values (extensions.gen_random_bytes(32));
revoke all on private.trial_secret from public, anon, authenticated;
update public.trial_results set ip_hash = null where ip_hash is not null;

create or replace function public.trial_start(p_name text, p_phone text, p_total integer) returns uuid
language plpgsql security definer set search_path = '' as $f$
declare
  v_id uuid;
  v_raw text := coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip', '');
  v_ip text;
begin
  if not exists (select 1 from public.trial_exam where published) then raise exception 'trial_closed'; end if;
  begin
    v_raw := network(set_masklen(v_raw::inet, case when family(v_raw::inet) = 6 then 64 else 32 end))::text;
  exception when others then v_raw := '';
  end;
  v_ip := encode(extensions.hmac(convert_to(v_raw, 'UTF8'), (select key from private.trial_secret), 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtext('public.trial_start'));
  update public.trial_results set ip_hash = null where ip_hash is not null and created_at <= now() - interval '1 day';
  if (select count(*) from public.trial_results where ip_hash = v_ip and created_at > now() - interval '1 day') >= 100
     or (select count(*) from public.trial_results where phone = p_phone and created_at > now() - interval '1 day') >= 20
     or (select count(*) from public.trial_results where created_at > now() - interval '1 day') >= 3000 then
    raise exception 'trial_limit';
  end if;
  insert into public.trial_results (full_name, phone, total, ip_hash) values (btrim(p_name), p_phone, p_total, v_ip) returning id into v_id;
  return v_id;
end $f$;

create or replace function public.trial_finish(p_id uuid, p_correct integer, p_score numeric, p_domains jsonb) returns void
language sql security definer set search_path = '' as $f$
  update public.trial_results r set
    correct = p_correct,
    score = round(p_score, 1),
    passed = round(p_score, 1) >= (select t.pass_pct from public.trial_exam t),
    domains = (
      select jsonb_object_agg(s.key, jsonb_build_object('got', round((s.value ->> 'got')::numeric, 2), 'max', round((s.value ->> 'max')::numeric, 2)))
      from (
        select e.key, e.value
        from jsonb_each(case when jsonb_typeof(p_domains) = 'object' and length(p_domains::text) < 4000 then p_domains else '{}'::jsonb end) e
        where length(e.key) <= 80
          and case when jsonb_typeof(e.value -> 'got') = 'number' and jsonb_typeof(e.value -> 'max') = 'number'
                then (e.value ->> 'max')::numeric between 0 and 500 and (e.value ->> 'got')::numeric between 0 and (e.value ->> 'max')::numeric
                else false end
        limit 12
      ) s
    ),
    finished_at = now()
  where r.id = p_id and r.finished_at is null and r.created_at > now() - interval '1 day';
$f$;
