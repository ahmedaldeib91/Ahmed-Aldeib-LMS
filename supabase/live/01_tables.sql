-- LIVE SNAPSHOT 2026-12-01 of project nniixkrejckzifrxyupm, schema public.
-- Generated from pg_catalog (columns, defaults, constraints, non-constraint indexes).
-- Tables are listed alphabetically; foreign keys may reference tables defined later,
-- so to replay on an empty DB create tables first and add FKs afterwards.
-- Updated 2026-12-02 for migration 20261202100000_lesson_progress_rpcs (lesson_opens, lesson_progress.opened_at).
-- System Administration tables (audit_logs, platform_settings, platform_settings_history, integrations,
-- integration_events, dev_versions, dev_reports) are in 06_sysadmin.sql.

create sequence if not exists public.certificate_seq start with 1000;
create sequence if not exists public.subscription_events_id_seq;

-- articles
create table public.articles (
  slug text not null,
  category text not null,
  title_ar text not null,
  title_en text,
  summary_ar text,
  summary_en text,
  image_url text,
  is_published boolean default false not null,
  published_at timestamp with time zone,
  constraint articles_pkey PRIMARY KEY (slug)
);

-- certificate_settings
create table public.certificate_settings (
  course_id text not null,
  enabled boolean default true not null,
  auto_issue boolean default true not null,
  require_domain_exams boolean default false not null,
  title text,
  intro_text text,
  completion_text text,
  hours_text text,
  org_name text,
  signer_name text,
  signer_title text,
  footer_text text,
  show_hours boolean default true not null,
  show_serial boolean default true not null,
  updated_at timestamp with time zone default now() not null,
  border_color text,
  frame_color text,
  name_color text,
  logo_url text,
  stamp_url text,
  sig1_img text,
  sig1_name text,
  sig1_title text,
  sig2_img text,
  sig2_name text,
  sig2_title text,
  body_text text,
  course_label text,
  fonts jsonb,
  constraint certificate_settings_pkey PRIMARY KEY (course_id)
);

-- certificates
create table public.certificates (
  id uuid default gen_random_uuid() not null,
  serial text not null,
  user_id uuid not null,
  course_id text not null,
  holder_name text not null,
  hours numeric,
  issued_at timestamp with time zone default now() not null,
  issued_by uuid,
  source text default 'auto'::text not null,
  status text default 'valid'::text not null,
  revoked_at timestamp with time zone,
  revoke_reason text,
  notes text,
  cert_no integer,
  constraint certificates_serial_key UNIQUE (serial),
  constraint certificates_user_id_course_id_key UNIQUE (user_id, course_id),
  constraint certificates_pkey PRIMARY KEY (id),
  constraint certificates_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint certificates_source_check CHECK ((source = ANY (ARRAY['auto'::text, 'manual'::text]))),
  constraint certificates_status_check CHECK ((status = ANY (ARRAY['valid'::text, 'revoked'::text])))
);
CREATE INDEX certificates_course_idx ON public.certificates USING btree (course_id);
CREATE UNIQUE INDEX certificates_course_no_idx ON public.certificates USING btree (course_id, cert_no);

-- course_access
create table public.course_access (
  program_id text not null,
  requires_subscription boolean default false not null,
  updated_at timestamp with time zone default now() not null,
  available boolean default false not null,
  constraint course_access_pkey PRIMARY KEY (program_id)
);

-- course_groups
create table public.course_groups (
  id uuid default gen_random_uuid() not null,
  course_id text not null,
  code text not null,
  name text not null,
  starts_at date,
  ends_at date,
  capacity integer,
  status text default 'active'::text not null,
  notes text default ''::text not null,
  created_by uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint course_groups_course_id_code_key UNIQUE (course_id, code),
  constraint course_groups_pkey PRIMARY KEY (id),
  constraint course_groups_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  constraint course_groups_capacity_check CHECK (((capacity IS NULL) OR (capacity > 0))),
  constraint course_groups_check CHECK (((starts_at IS NULL) OR (ends_at IS NULL) OR (ends_at >= starts_at))),
  constraint course_groups_name_check CHECK (((length(btrim(name)) >= 1) AND (length(btrim(name)) <= 200))),
  constraint course_groups_status_check CHECK ((status = ANY (ARRAY['active'::text, 'archived'::text])))
);

-- course_units
create table public.course_units (
  course_id text not null,
  title text not null,
  level text default 'مبتدئ'::text not null,
  hours numeric default 0 not null,
  color text default '#1d4ed8'::text not null,
  summary text default ''::text not null,
  outcomes jsonb default '[]'::jsonb not null,
  sort integer default 0 not null,
  hidden boolean default false not null,
  available_from timestamp with time zone,
  pass_score integer,
  shuffle boolean default false not null,
  constraint course_units_pkey PRIMARY KEY (course_id)
);

-- courses
create table public.courses (
  id text not null,
  code text default ''::text not null,
  title_ar text default ''::text not null,
  title_en text default ''::text not null,
  short_ar text default ''::text not null,
  short_en text default ''::text not null,
  long_ar text default ''::text not null,
  long_en text default ''::text not null,
  cover_url text,
  badge text,
  art text default 'roadmap'::text not null,
  category text default 'core'::text not null,
  level text default 'entry'::text not null,
  language text default 'ar'::text not null,
  instructor text default ''::text not null,
  hours numeric default 0 not null,
  duration_text text default ''::text not null,
  course_type text default 'self_paced'::text not null,
  status text default 'draft'::text not null,
  coming_soon boolean default false not null,
  reg_open boolean default true not null,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  access_days integer,
  max_students integer,
  allow_late boolean default true not null,
  is_free boolean default false not null,
  price numeric,
  currency text default 'USD'::text not null,
  certificate_enabled boolean default true not null,
  meta jsonb default '{}'::jsonb not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  archived_at timestamp with time zone,
  cur_ver integer default 0 not null,
  constraint courses_pkey PRIMARY KEY (id),
  constraint courses_id_fkey FOREIGN KEY (id) REFERENCES course_access(program_id) ON DELETE CASCADE,
  constraint courses_course_type_check CHECK ((course_type = ANY (ARRAY['self_paced'::text, 'live'::text, 'blended'::text]))),
  constraint courses_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'archived'::text])))
);

-- email_log  (owned by migrations 20261201120000/120500 - transactional emails)
create table public.email_log (
  id bigint generated always as identity not null,
  kind text not null,
  ref_id uuid not null,
  user_id uuid,
  status text default 'queued'::text not null,
  attempts integer default 0 not null,
  to_email text,
  provider_message_id text,
  last_error text,
  created_at timestamp with time zone default now() not null,
  dispatched_at timestamp with time zone,
  sent_at timestamp with time zone,
  updated_at timestamp with time zone default now() not null,
  constraint email_log_kind_ref_key UNIQUE (kind, ref_id),
  constraint email_log_pkey PRIMARY KEY (id),
  constraint email_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL,
  constraint email_log_kind_check CHECK ((kind = ANY (ARRAY['welcome'::text, 'expiry_reminder'::text, 'certificate_issued'::text]))),
  constraint email_log_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'sending'::text, 'sent'::text, 'failed'::text, 'skipped'::text])))
);
CREATE INDEX email_log_status_idx ON public.email_log USING btree (status, created_at);
CREATE INDEX email_log_user_idx ON public.email_log USING btree (user_id);

-- exam_attempts
create table public.exam_attempts (
  id uuid default gen_random_uuid() not null,
  exam_id uuid,
  user_id uuid not null,
  exam_title text not null,
  course_id text,
  kind text,
  mode text,
  scoring text,
  settings jsonb default '{}'::jsonb not null,
  started_at timestamp with time zone default now() not null,
  deadline timestamp with time zone,
  submitted_at timestamp with time zone,
  status text default 'in_progress'::text not null,
  questions jsonb default '[]'::jsonb not null,
  answers jsonb default '{}'::jsonb not null,
  events jsonb default '[]'::jsonb not null,
  score numeric,
  max_score numeric,
  pct numeric,
  passed boolean,
  per_q jsonb,
  domain_scores jsonb,
  constraint exam_attempts_pkey PRIMARY KEY (id),
  constraint exam_attempts_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE SET NULL,
  constraint exam_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint exam_attempts_status_check CHECK ((status = ANY (ARRAY['in_progress'::text, 'submitted'::text, 'expired'::text])))
);
CREATE INDEX exam_attempts_user_idx ON public.exam_attempts USING btree (user_id, exam_id);

-- exam_questions
create table public.exam_questions (
  exam_id uuid not null,
  question_id uuid not null,
  pos integer default 0 not null,
  points numeric,
  constraint exam_questions_pkey PRIMARY KEY (exam_id, question_id),
  constraint exam_questions_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
  constraint exam_questions_question_id_fkey FOREIGN KEY (question_id) REFERENCES qb_questions(id) ON DELETE RESTRICT,
  constraint exam_questions_points_check CHECK (((points IS NULL) OR (points > (0)::numeric)))
);

-- exams
create table public.exams (
  id uuid default gen_random_uuid() not null,
  course_id text not null,
  unit_id text,
  kind text not null,
  title text not null,
  description text default ''::text not null,
  instructions text default ''::text not null,
  cover_url text,
  domain text default ''::text not null,
  level text default ''::text not null,
  mode text default 'exam'::text not null,
  duration_min integer,
  pass_pct integer default 70 not null,
  max_attempts integer,
  shuffle_questions boolean default false not null,
  shuffle_options boolean default false not null,
  scoring text default 'all_or_nothing'::text not null,
  show_score boolean default true not null,
  show_answers boolean default false not null,
  show_explanations boolean default false not null,
  required boolean default false not null,
  available_from timestamp with time zone,
  available_to timestamp with time zone,
  protection jsonb default '{}'::jsonb not null,
  distribution jsonb default '[]'::jsonb not null,
  pick_count integer,
  status text default 'draft'::text not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  tools jsonb default '{}'::jsonb not null,
  seconds_per_question integer,
  config jsonb default '{}'::jsonb not null,
  seb_mode text,
  constraint exams_pkey PRIMARY KEY (id),
  constraint exams_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  constraint exams_duration_min_check CHECK (((duration_min IS NULL) OR (duration_min > 0))),
  constraint exams_kind_check CHECK ((kind = ANY (ARRAY['domain'::text, 'full'::text, 'mistakes'::text]))),
  constraint exams_max_attempts_check CHECK (((max_attempts IS NULL) OR (max_attempts > 0))),
  constraint exams_mode_check CHECK ((mode = ANY (ARRAY['practice'::text, 'exam'::text, 'cbt'::text]))),
  constraint exams_pass_pct_check CHECK (((pass_pct >= 1) AND (pass_pct <= 100))),
  constraint exams_pick_count_check CHECK (((pick_count IS NULL) OR (pick_count > 0))),
  constraint exams_scoring_check CHECK ((scoring = ANY (ARRAY['all_or_nothing'::text, 'partial'::text]))),
  constraint exams_seb_mode_check CHECK ((seb_mode = ANY (ARRAY['on'::text, 'off'::text]))),
  constraint exams_seconds_per_question_check CHECK (((seconds_per_question IS NULL) OR ((seconds_per_question >= 5) AND (seconds_per_question <= 3600)))),
  constraint exams_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'archived'::text])))
);

-- group_members
create table public.group_members (
  group_id uuid not null,
  user_id uuid not null,
  added_at timestamp with time zone default now() not null,
  added_by uuid default auth.uid(),
  constraint group_members_pkey PRIMARY KEY (group_id, user_id),
  constraint group_members_group_id_fkey FOREIGN KEY (group_id) REFERENCES course_groups(id) ON DELETE CASCADE,
  constraint group_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE INDEX group_members_user ON public.group_members USING btree (user_id);

-- lesson_content
create table public.lesson_content (
  course_id text not null,
  lesson_idx integer not null,
  title text not null,
  mins integer not null,
  html text not null,
  video_url text default ''::text not null,
  link_url text default ''::text not null,
  notes text default ''::text not null,
  constraint lesson_content_pkey PRIMARY KEY (course_id, lesson_idx),
  constraint lesson_content_lesson_idx_check CHECK ((lesson_idx >= 0))
);

-- lesson_opens (first time a learner opened a lesson; written only by lesson_open / lesson_complete)
create table public.lesson_opens (
  user_id uuid not null,
  course_id text not null,
  lesson_idx integer not null,
  opened_at timestamp with time zone default now() not null,
  constraint lesson_opens_pkey PRIMARY KEY (user_id, course_id, lesson_idx),
  constraint lesson_opens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint lesson_opens_lesson_idx_check CHECK ((lesson_idx >= 0))
);

-- lesson_outline
create table public.lesson_outline (
  course_id text not null,
  lesson_idx integer not null,
  title text not null,
  mins integer default 10 not null,
  sort integer default 0 not null,
  lesson_type text default 'text'::text not null,
  status text default 'published'::text not null,
  hidden boolean default false not null,
  required boolean default true not null,
  available_from timestamp with time zone,
  description text default ''::text not null,
  objectives text default ''::text not null,
  lvl integer default 0 not null,
  pages integer,
  constraint lesson_outline_pkey PRIMARY KEY (course_id, lesson_idx),
  constraint lesson_outline_lesson_idx_check CHECK ((lesson_idx >= 0)),
  constraint lesson_outline_lvl_check CHECK ((lvl = ANY (ARRAY[0, 1]))),
  constraint lesson_outline_pages_check CHECK (((pages IS NULL) OR ((pages >= 1) AND (pages <= 100000)))),
  constraint lesson_outline_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text]))),
  constraint lesson_outline_type_check CHECK ((lesson_type = ANY (ARRAY['text'::text, 'video'::text, 'file'::text, 'link'::text, 'mixed'::text])))
);

-- lesson_progress
create table public.lesson_progress (
  user_id uuid not null,
  course_id text not null,
  lesson_idx integer not null,
  completed_at timestamp with time zone default now() not null,
  opened_at timestamp with time zone,
  constraint lesson_progress_pkey PRIMARY KEY (user_id, course_id, lesson_idx),
  constraint lesson_progress_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint lesson_progress_lesson_idx_check CHECK ((lesson_idx >= 0))
);

-- profiles
create table public.profiles (
  id uuid not null,
  full_name text,
  created_at timestamp with time zone default now() not null,
  email text,
  role text default 'learner'::text not null,
  status text default 'active'::text not null,
  phone text,
  country text,
  city text,
  constraint profiles_pkey PRIMARY KEY (id),
  constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint profiles_loc_len CHECK ((((country IS NULL) OR (char_length(country) <= 60)) AND ((city IS NULL) OR (char_length(city) <= 60)))),
  constraint profiles_phone_fmt CHECK (((phone IS NULL) OR (phone ~ '^[0-9+() -]{5,25}$'::text))),
  constraint profiles_role_check CHECK ((role = ANY (ARRAY['learner'::text, 'admin'::text]))),
  constraint profiles_status_check CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text])))
);

-- program_courses
create table public.program_courses (
  program_id text not null,
  course_id text not null,
  sort integer default 0 not null,
  constraint program_courses_pkey PRIMARY KEY (program_id, course_id),
  constraint program_courses_program_id_fkey FOREIGN KEY (program_id) REFERENCES course_access(program_id) ON DELETE CASCADE
);

-- qb_questions
create table public.qb_questions (
  id uuid default gen_random_uuid() not null,
  course_id text not null,
  qtype text not null,
  stem text not null,
  options jsonb default '[]'::jsonb not null,
  correct jsonb default '[]'::jsonb not null,
  explanation text default ''::text not null,
  reference_note text default ''::text not null,
  domain text default ''::text not null,
  topic text default ''::text not null,
  subtopic text default ''::text not null,
  difficulty text default 'medium'::text not null,
  points numeric default 1 not null,
  image_url text,
  scenario_id uuid,
  keywords text[] default '{}'::text[] not null,
  status text default 'active'::text not null,
  source text default 'manual'::text not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  stem_en text,
  options_en jsonb,
  explanation_en text,
  constraint qb_questions_pkey PRIMARY KEY (id),
  constraint qb_questions_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  constraint qb_questions_scenario_id_fkey FOREIGN KEY (scenario_id) REFERENCES qb_scenarios(id) ON DELETE SET NULL,
  constraint qb_questions_difficulty_check CHECK ((difficulty = ANY (ARRAY['easy'::text, 'medium'::text, 'hard'::text]))),
  constraint qb_questions_points_check CHECK ((points > (0)::numeric)),
  constraint qb_questions_qtype_check CHECK ((qtype = ANY (ARRAY['mcq_single'::text, 'mcq_multi'::text, 'graphic'::text, 'matching'::text, 'hotspot'::text]))),
  constraint qb_questions_source_check CHECK ((source = ANY (ARRAY['manual'::text, 'imported'::text]))),
  constraint qb_questions_status_check CHECK ((status = ANY (ARRAY['active'::text, 'archived'::text])))
);
CREATE INDEX qb_questions_course_idx ON public.qb_questions USING btree (course_id, status);

-- qb_scenarios
create table public.qb_scenarios (
  id uuid default gen_random_uuid() not null,
  course_id text not null,
  title text not null,
  body text default ''::text not null,
  image_url text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint qb_scenarios_pkey PRIMARY KEY (id),
  constraint qb_scenarios_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
);

-- quiz_content
create table public.quiz_content (
  course_id text not null,
  q_idx integer not null,
  q text not null,
  options jsonb not null,
  answer integer not null,
  why text not null,
  constraint quiz_content_pkey PRIMARY KEY (course_id, q_idx),
  constraint quiz_content_q_idx_check CHECK ((q_idx >= 0))
);

-- quiz_results
create table public.quiz_results (
  user_id uuid not null,
  course_id text not null,
  best_score integer not null,
  passed boolean default false not null,
  updated_at timestamp with time zone default now() not null,
  constraint quiz_results_pkey PRIMARY KEY (user_id, course_id),
  constraint quiz_results_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint quiz_results_best_score_check CHECK (((best_score >= 0) AND (best_score <= 100)))
);

-- seb_settings
create table public.seb_settings (
  id integer default 1 not null,
  enabled boolean default false not null,
  config_url text,
  config_keys text[] default '{}'::text[] not null,
  exam_keys text[] default '{}'::text[] not null,
  note text,
  updated_at timestamp with time zone default now() not null,
  constraint seb_settings_pkey PRIMARY KEY (id),
  constraint seb_settings_id_check CHECK ((id = 1))
);

-- subscription_events
create table public.subscription_events (
  id bigint default nextval('subscription_events_id_seq'::regclass) not null,
  subscription_id uuid not null,
  actor uuid,
  action text not null,
  details jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  constraint subscription_events_pkey PRIMARY KEY (id),
  constraint subscription_events_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE
);
CREATE INDEX subscription_events_sub_idx ON public.subscription_events USING btree (subscription_id, created_at DESC);

-- subscriptions
create table public.subscriptions (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  program_id text not null,
  plan text default 'manual'::text not null,
  status text default 'active'::text not null,
  starts_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone,
  notes text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  scope text default 'full'::text not null,
  constraint subscriptions_pkey PRIMARY KEY (id),
  constraint subscriptions_program_id_fkey FOREIGN KEY (program_id) REFERENCES course_access(program_id),
  constraint subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint subscriptions_dates CHECK (((expires_at IS NULL) OR (expires_at > starts_at))),
  constraint subscriptions_scope_check CHECK ((scope = ANY (ARRAY['full'::text, 'exams'::text]))),
  constraint subscriptions_status_check CHECK ((status = ANY (ARRAY['active'::text, 'pending'::text, 'cancelled'::text])))
);
CREATE INDEX subscriptions_course_idx ON public.subscriptions USING btree (program_id);
CREATE UNIQUE INDEX subscriptions_one_open ON public.subscriptions USING btree (user_id, program_id) WHERE (status <> 'cancelled'::text);
