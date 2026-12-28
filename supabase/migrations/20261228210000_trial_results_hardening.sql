-- تحصين نتائج الاختبار التجريبي:
-- 1) لا تُحفظ من بيانات المجالات إلا ما له الشكل المتوقع، كي لا يعطّل صف مزوّر صفحة المدير.
-- 2) حد يومي لكل عنوان اتصال (مبعثر) لأن رقم الهاتف يختاره المتصل كما يشاء.
alter table public.trial_results add column ip_hash text;
create index trial_results_ip_idx on public.trial_results (ip_hash, created_at);

create or replace function public.trial_start(p_name text, p_phone text, p_total integer) returns uuid
language plpgsql security definer set search_path = '' as $f$
declare
  v_id uuid;
  -- cf-connecting-ip تضعه البوابة نفسها، فلا يستطيع المتصل تزويره
  v_ip text := encode(sha256(convert_to(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip', ''), 'UTF8')), 'hex');
begin
  if not exists (select 1 from public.trial_exam where published) then raise exception 'trial_closed'; end if;
  perform pg_advisory_xact_lock(hashtext('public.trial_start'));
  -- الحد لكل عنوان واسع لأن شبكات الهاتف تشارك العنوان الواحد بين كثيرين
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
      select jsonb_object_agg(s.key, jsonb_build_object('got', s.value -> 'got', 'max', s.value -> 'max'))
      from (
        select e.key, e.value
        from jsonb_each(case when jsonb_typeof(p_domains) = 'object' then p_domains else '{}'::jsonb end) e
        where length(e.key) <= 80
          and case when jsonb_typeof(e.value -> 'got') = 'number' and jsonb_typeof(e.value -> 'max') = 'number'
                then (e.value ->> 'got')::numeric between 0 and (e.value ->> 'max')::numeric else false end
        limit 12
      ) s
    ),
    finished_at = now()
  where r.id = p_id and r.finished_at is null and r.created_at > now() - interval '1 day';
$f$;
