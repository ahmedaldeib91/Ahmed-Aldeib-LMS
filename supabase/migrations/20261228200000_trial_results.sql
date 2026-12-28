-- من اختبر في الاختبار التجريبي: الاسم والهاتف قبل البدء، ثم النتيجة عند التسليم.
-- الزائر لا يقرأ الجدول ولا يكتب فيه مباشرة، بل عبر الدالتين فقط. القراءة والحذف للمدير.
create table public.trial_results (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(btrim(full_name)) between 2 and 80),
  phone text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  total integer not null check (total between 1 and 500),
  correct integer check (correct between 0 and total),
  score numeric(5,1) check (score between 0 and 100),
  passed boolean,
  domains jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index trial_results_created_idx on public.trial_results (created_at desc);

alter table public.trial_results enable row level security;
revoke all on public.trial_results from anon, authenticated;
grant select, delete on public.trial_results to authenticated;
create policy trial_results_admin on public.trial_results for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.trial_start(p_name text, p_phone text, p_total integer) returns uuid
language plpgsql security definer set search_path = '' as $f$
declare v_id uuid;
begin
  if not exists (select 1 from public.trial_exam where published) then raise exception 'trial_closed'; end if;
  -- حد يومي يمنع إغراق الجدول
  if (select count(*) from public.trial_results where phone = p_phone and created_at > now() - interval '1 day') >= 20
     or (select count(*) from public.trial_results where created_at > now() - interval '1 day') >= 1000 then
    raise exception 'trial_limit';
  end if;
  insert into public.trial_results (full_name, phone, total) values (btrim(p_name), p_phone, p_total) returning id into v_id;
  return v_id;
end $f$;

-- مرة واحدة لكل محاولة، وخلال يوم من بدئها. النجاح يُحسب من درجة النجاح المحفوظة.
create function public.trial_finish(p_id uuid, p_correct integer, p_score numeric, p_domains jsonb) returns void
language sql security definer set search_path = '' as $f$
  update public.trial_results r set
    correct = p_correct,
    score = round(p_score, 1),
    passed = round(p_score, 1) >= (select t.pass_pct from public.trial_exam t),
    domains = case when jsonb_typeof(p_domains) = 'object' and length(p_domains::text) < 4000 then p_domains end,
    finished_at = now()
  where r.id = p_id and r.finished_at is null and r.created_at > now() - interval '1 day';
$f$;

revoke all on function public.trial_start(text, text, integer), public.trial_finish(uuid, integer, numeric, jsonb) from public;
grant execute on function public.trial_start(text, text, integer), public.trial_finish(uuid, integer, numeric, jsonb) to anon, authenticated;
