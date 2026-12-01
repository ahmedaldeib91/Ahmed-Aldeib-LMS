# Live database snapshot (Supabase project `nniixkrejckzifrxyupm`)

**Snapshot taken: 2026-12-01**, generated from the production catalog (`pg_catalog`,
`pg_policies`, `information_schema`, `pg_get_functiondef`, `pg_get_triggerdef`) with read-only queries.
It contains **structure only**: no data rows, no secrets (the email hook secret lives in Supabase Vault
and is only referenced by name).

This folder is the source of truth for what is actually deployed. The older files in the repo root
`supabase/` folder (`schema.sql`, `admin.sql`, and the other hand-written scripts) are **historical**:
they were applied step by step and later changed directly in production, so they no longer match
(example: `schema.sql` grants UPDATE on every `profiles` column; live grants only
`full_name, phone, country, city`).

| File | Contents |
|---|---|
| `01_tables.sql` | sequences, tables (columns, defaults, PK/UNIQUE/FK/CHECK), extra indexes |
| `02_rls_policies.sql` | `enable row level security` for every table + every policy |
| `03_grants.sql` | table, column and function privileges held by `anon` / `authenticated` |
| `04a_functions.sql`, `04b_functions.sql` | every `public` function, alphabetical |
| `05_triggers.sql` | table triggers and the `ensure_rls` event trigger |

Tables covered (24): articles, certificate_settings, certificates, course_access, course_groups,
course_units, courses, email_log, exam_attempts, exam_questions, exams, group_members, lesson_content,
lesson_outline, lesson_progress, profiles, program_courses, qb_questions, qb_scenarios, quiz_content,
quiz_results, seb_settings, subscription_events, subscriptions.

Not covered: `lesson_files`, `lesson_files_orphans`, the `lesson-files` storage bucket and their
policies/trigger. They were added by migration `20261201174201_lesson_files` while this snapshot was
being taken; regenerate the snapshot to include them.

**Updated 2026-12-02 for migration `20261202100000_lesson_progress_rpcs`** (definitions copied from
`pg_get_functiondef` / `pg_policies` after applying it): new table `lesson_opens`, new column
`lesson_progress.opened_at`, policy `progress_own` (FOR ALL) replaced by `progress_own_read` (SELECT),
INSERT/UPDATE/DELETE on `lesson_progress` revoked from `authenticated`, new functions `_lesson_min_dwell`,
`lesson_open`, `lesson_complete`, `lesson_progress_reset` (EXECUTE: authenticated only; `_lesson_min_dwell`: none).
Learners can no longer write `lesson_progress` directly.

Change history after this snapshot lives in `supabase/migrations/` (timestamped files). To refresh the
snapshot, re-run the catalog queries described above and overwrite these files; never hand-edit them.
