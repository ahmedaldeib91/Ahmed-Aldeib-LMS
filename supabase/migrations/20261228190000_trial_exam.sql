-- الاختبار التجريبي لزوار المنصة: مستقل تمامًا عن بنك الأسئلة والدورات.
-- للزائر: قراءة فقط وبعد النشر. للمدير: كل شيء. لا تُحفظ إجابات الزوار.
create table public.trial_exam (
  id boolean primary key default true check (id),
  title text not null default 'الاختبار التجريبي',
  instructions text not null default '',
  duration_min integer check (duration_min between 1 and 600),
  pass_pct integer not null default 70 check (pass_pct between 0 and 100),
  published boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.trial_exam (id) values (true);

create table public.trial_questions (
  id uuid primary key default gen_random_uuid(),
  pos integer not null default 0,
  qtype text not null default 'mcq_single' check (qtype in ('mcq_single', 'mcq_multi')),
  domain text,
  stem text not null check (length(btrim(stem)) > 0),
  stem_en text,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  options_en jsonb,
  correct jsonb not null check (jsonb_typeof(correct) = 'array' and jsonb_array_length(correct) >= 1),
  explanation text,
  created_at timestamptz not null default now()
);

alter table public.trial_exam enable row level security;
alter table public.trial_questions enable row level security;
revoke all on public.trial_exam, public.trial_questions from anon, authenticated;
grant select on public.trial_exam, public.trial_questions to anon;
grant select, update on public.trial_exam to authenticated;
grant select, insert, update, delete on public.trial_questions to authenticated;

-- القراءة العامة لا تستدعي is_admin() لأنها غير متاحة للزائر
create policy trial_exam_public on public.trial_exam for select to anon, authenticated using (published);
create policy trial_exam_admin on public.trial_exam for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy trial_questions_public on public.trial_questions for select to anon, authenticated using (exists (select 1 from public.trial_exam t where t.published));
create policy trial_questions_admin on public.trial_questions for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
