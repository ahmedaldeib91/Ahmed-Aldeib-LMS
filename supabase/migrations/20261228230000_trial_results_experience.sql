-- خبرة الزائر في العمل على المشاريع، تُعرض للمدير في «النتائج».
alter table public.trial_results add column experience text check (experience in ('lt3', 'ge3'));

-- يُستبدل توقيع الدالة بإضافة معامل اختياري، فتبقى النسخ القديمة من الصفحة تعمل
drop function public.trial_start(text, text, integer);
create function public.trial_start(p_name text, p_phone text, p_total integer, p_experience text default null) returns uuid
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
  insert into public.trial_results (full_name, phone, total, ip_hash, experience)
  values (btrim(p_name), p_phone, p_total, v_ip, case when p_experience in ('lt3', 'ge3') then p_experience end)
  returning id into v_id;
  return v_id;
end $f$;
revoke all on function public.trial_start(text, text, integer, text) from public;
grant execute on function public.trial_start(text, text, integer, text) to anon, authenticated;
notify pgrst, 'reload schema';
