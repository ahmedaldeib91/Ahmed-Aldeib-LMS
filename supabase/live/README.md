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

**Updated 2026-12-02 for System Administration phase 1** (migrations `20261202120000_audit_logs`,
`20261202120100_platform_settings`, `20261202120200_integrations`, `20261202120300_dev_reports`,
`20261202120400_fix_setting_validate_regex`): new file `06_sysadmin.sql` holds the exact applied DDL (tables
`audit_logs`, `platform_settings`, `platform_settings_history`, `integrations`, `integration_events`,
`dev_versions`, `dev_reports`; RLS admin-read-only; all functions; 18 `audit_row` triggers; immutability triggers).
`03_grants.sql` and `05_triggers.sql` list the new grants/triggers; `04b_functions.sql` shows the one-line audit
addition to `admin_set_user_password`. Edge Functions added: `integration-secrets`, `platform-health`
(verify_jwt on, in-code admin check). Integration secrets live in Vault as `integration:<key>:<name>`.

**Updated 2026-12-02 for System Administration phase 3** (migration `20261202130000_integrations_ui`): new file
`07_integrations_ui.sql`. `_integration_validate_config` gains the MyPay key `endpoint_url` (https); new
`admin_integration_events(p_key, p_limit, p_kind)` (EXECUTE: authenticated, admin check inside) and
`_integration_brevo_config()` (EXECUTE: service_role only); the unconfirmed seeded Brevo `sender_email` was removed.
Edge Function `send-email` (v8) now prefers Vault `integration:brevo:api_key` and the brevo config sender/reply-to,
falling back to its env secrets and defaults (60 s in-memory cache; superseded by the kill-switch note below).

**Updated 2026-12-02 for the Brevo kill switch** (no database change: `_integration_brevo_config()` already returned
`enabled`). Edge Function `send-email` (v9) honours `integrations.enabled` of `brevo`: while it is `false`, or cannot be
read (fail closed), normal mode and test mode with `dry_run:false` answer 503 `{"error":"brevo disabled"}` (or
`"brevo state unknown"`) without calling Brevo and without claiming the `email_log` row, so it stays `queued` and the daily
job `email_queue_expiry_reminders` (07:00 UTC) re-dispatches it after re-enabling (rows younger than 3 days with fewer than
5 attempts; every dispatch, also a refused one, counts as an attempt). `dry_run` requests are never blocked. The brevo
config is now read on every call; only the Vault key is cached for 60 s. Edge Function `platform-health` (v3): the email
check resolves key and sender exactly like send-email and reports `key_source` (vault|env|none), `sender_source` /
`sender_name_source` (config|env|default) and `reply_to_source` (config|none).

Change history after this snapshot lives in `supabase/migrations/` (timestamped files). To refresh the
snapshot, re-run the catalog queries described above and overwrite these files; never hand-edit them.
