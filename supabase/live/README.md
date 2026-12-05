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

**Updated 2026-12-02 for AI Assistant Management phase 1** (migration `20261202140000_ai_assistant_mgmt`, applied as
`ai_assistant_mgmt`): new file `08_ai_assistant.sql` holds the exact DDL. New tables `ai_provider_configs` (seeded: google
supported/disabled with `gemini-2.5-flash`; openai and anthropic unsupported placeholders), `ai_model_prices`, `ai_assistants`
(partial unique index `ai_assistants_one_active_per_course`), `ai_assistant_settings`, `ai_usage_logs`, `ai_system_logs`; RLS on,
SELECT for `authenticated` gated by `is_admin()`, no write grants. Admin RPCs (EXECUTE: authenticated, admin check inside, audited
with section `system`): `ai_overview_stats`, `ai_assistants_list`, `ai_assistant_get`, `ai_assistant_save`, `ai_assistant_set_status`,
`ai_assistant_delete`, `ai_providers_list`, `ai_provider_save`, `ai_model_price_save`, `ai_model_prices_list`, `ai_model_price_delete`,
`ai_system_logs_list`. Service-role only: `_ai_provider_runtime`, `_ai_log_usage`, `_ai_provider_record_test`. Internal (no EXECUTE):
`_ai_obj_validate`, `_ai_settings_validate`, `_ai_models_validate`, `_ai_sanitize_text`, `_ai_sanitize_details`, `_ai_system_log`.
pgvector is NOT installed. Edge Function added: `ai-test-connection` v1 (verify_jwt on, in-code admin check; key from Vault
`integration:ai:api_key`, fallback env `GEMINI_API_KEY`; key sent only in the `x-goog-api-key` header). `gemini-test` unchanged.

**Updated 2026-12-02 for AI Assistant Management phase 2** (migrations `20261202150000_ai_knowledge` and
`20261202150100_ai_knowledge_lectures`, applied as `ai_knowledge` then `ai_knowledge_lectures`): new file `09_ai_knowledge.sql`.
Extension `vector` 0.8.2 installed in schema `extensions`. Private storage bucket `ai-knowledge` (10 MiB; pdf/docx/txt/md) with
admin-only object policies `ai_knowledge_obj_read|ins|upd|del`. New tables `ai_knowledge_sources` (composite FK
`(assistant_id, course_id)` -> `ai_assistants(id, course_id)`, lecture FK `(unit_id, lesson_idx)` -> `lesson_outline`),
`ai_knowledge_chunks` (`extensions.vector(768)`, HNSW cosine, GIN on generated `tsv`, course/assistant/lecture copied from the source
by trigger `ai_kc_sync`), `ai_knowledge_chunk_staging` (RLS on, no policy, no grants), `ai_processing_jobs`; trigger `ai_ks_propagate`
on sources. RLS: admin SELECT only, no write grants. Admin RPCs (EXECUTE: authenticated, admin check inside, audited section `system`):
`ai_sources_list`, `ai_source_get`, `ai_sources_stats`, `ai_kb_course_material`, `ai_source_create_text`, `ai_source_create_qa`,
`ai_source_register_file`, `ai_source_import_lesson_file`, `ai_source_set_approved`, `ai_source_update_meta`, `ai_source_update_content`,
`ai_source_replace_file`, `ai_source_request_reindex`, `ai_source_delete`. Service-role only: `_ai_kb_runtime`, `_ai_source_claim`,
`_ai_source_stage_chunks`, `_ai_source_replace_chunks`, `_ai_source_fail`, `_ai_retrieve`, `_ai_cleanup_claim`, `_ai_cleanup_done`.
Internal (no EXECUTE): `_ai_norm`, `_ai_kb_embed_model`, `_ai_kb_log`, `_ai_kb_queue`, `_ai_kb_check_scope`, `_ai_kb_check_object`,
`_ai_kb_mark_reprocess`, trigger functions. Phase-1 changes: `ai_usage_logs.tokens_estimated`, unique `(id, course_id)` on
`ai_assistants`, `_ai_log_usage` / `ai_overview_stats` / `ai_assistants_list` re-created (same signatures; real knowledge counts),
google model `gemini-embedding-001` (embed only) appended. Edge Function added: `ai-process-source` v2 (verify_jwt on, in-code admin check).

**Updated 2026-12-03 for AI Assistant Management phase 3** (migration `20261202160000_ai_chat`, applied as `ai_chat`): new file
`10_ai_chat.sql`. New tables `ai_instruction_versions` (one draft per assistant + immutable published versions; no grants, no policy),
`ai_conversations`, `ai_messages`, `ai_message_sources` (chunk_id bigint -> chunks ON DELETE SET NULL), `ai_feedback` (unique user+message),
`ai_unanswered_questions` (record only; no grants, no policy). `ai_assistants.published_instruction_id` with composite FK
`(published_instruction_id, id)` -> `ai_instruction_versions(id, assistant_id)` ON DELETE SET NULL (published_instruction_id). RLS: learners
SELECT their own conversations/messages/sources/feedback (`user_id = auth.uid()`); no write grants anywhere; admins read chats only via RPC.
Learner RPCs (authenticated): `ai_course_assistant_status`, `ai_my_conversations`, `ai_conversation_messages`, `ai_feedback_submit`.
Admin RPCs (admin check inside, audited section `system`): `ai_instructions_get`, `ai_instructions_save_draft`, `ai_instructions_publish`,
`ai_instructions_restore`, `ai_instructions_versions_list`, `ai_conversations_admin_list`, `ai_conversation_admin_get` (writes
`ai_conversation_view` audit row; refuses if the audit row cannot be written), `ai_unanswered_summary`; `ai_overview_stats` /
`ai_assistants_list` re-created (same signatures; real chat numbers). Service-role only: `_ai_chat_access`, `_ai_chat_context`,
`_ai_chat_limits`, `_ai_chat_begin`, `_ai_chat_record`. Internal (no EXECUTE): `_ai_redact`, `_ai_question_hash`, `_ai_unanswered_add`.
Edge Function added: `ai-chat` v1 (verify_jwt on; learner + admin playground). Existing assistants' `instructions` text was copied to a
DRAFT (not published; at apply time no assistant had instructions, so 0 rows).

**Updated 2026-12-03 for the AI answer policy** (migration `20261203110000_ai_answer_policy_defaults`, applied as
`ai_answer_policy_defaults`): new file `12_ai_answer_policy_defaults.sql`. Only `_ai_chat_context` changed (same signature, same
privileges: service_role only): its last-6 history now also includes a `no_source` assistant message when it is a real answer
(`model is not null` and `retrieved_count = 0`); canned neutral replies stay out. No table, column or settings row changed. Owner
decision: comprehensive answers, sources first, accurate general professional knowledge enriches them, and the learner is never told
whether anything is inside or outside the course. The setting `allow_general_knowledge` now defaults to ON when the key is missing
(false = strict mode: sources only, neutral reply when nothing relevant is retrieved); that default lives in the Edge Function, not in
the database. Edge Function `ai-chat` v2: no-retrieval questions are answered by the model under the same fixed policy (stored as
`no_source` with the real answer; strict mode keeps the no-model neutral reply).

**Updated 2026-12-03 for AI knowledge phase 2b** (migrations `20261203100000_ai_knowledge_links_large`,
`20261203100100_ai_sources_list_cursor_fix`, `20261203100200_ai_jobs_created_clock`): new file `13_ai_knowledge_links_large.sql`.
Bucket `ai-knowledge` limit 10 MiB -> 50 MiB (the Free plan's global cap). Source kind `url` (+ url, final_url, fetched_at,
http_status, page_title); resumable job state on `ai_processing_jobs` (claim token, cursor, seq, lease, progress counters); budgets
in `ai_kb_settings` (RLS on, no policies; read/write only via `ai_kb_settings_get/save`). New admin RPCs: `ai_source_create_url`,
`ai_source_cancel_processing`, `ai_kb_settings_get/save`; service_role-only worker RPCs `_ai_job_lease/_ai_job_advance/_ai_job_release/
_ai_job_set_estimate/_ai_source_stage_chunks/_ai_source_finish/_ai_source_set_fetch`. Edge Function `ai-process-source` v3.

Change history after this snapshot lives in `supabase/migrations/` (timestamped files). To refresh the
snapshot, re-run the catalog queries described above and overwrite these files; never hand-edit them.

**Prepared 2026-12-04 for AI Assistant Management phase 4** (migration `20261204100000_ai_unanswered_usage_admin`, APPLIED to production 2026-12-05): new file `14_ai_unanswered_usage_admin.sql`. Additive only: index `ai_unanswered_last_idx` and the admin RPCs `ai_unanswered_admin_list`, `ai_unanswered_set_status` (audited `ai_unanswered_status`), `ai_unanswered_delete` (audited `ai_unanswered_delete`), `ai_usage_summary`, `ai_usage_logs_list` (EXECUTE: authenticated, `is_admin()` inside) and the internal filter `_ai_usage_filtered` (no EXECUTE). No table or column changes. Live test: `supabase/tests/ai_phase4_test.sql`.

**Added 2026-12-05 for the admin Overview (Executive Dashboard)** (migration `20261205200000_admin_overview`, APPLIED to production): new file `15_admin_overview.sql`. One read-only admin RPC `admin_overview(p jsonb)` (is_admin() inside, authenticated only); no new tables or columns. Definitions are in the file header. Rollback: `drop function if exists public.admin_overview(jsonb);`

**Added 2026-12-05 for content protection + security monitoring** (migration `20261205210000_content_protection`, APPLIED to production): new file `16_content_protection.sql`. Tables `content_protection_config` (singleton) and `security_events` (RLS on, no policies, privileges revoked); functions `log_security_event`, `content_protection_config`, `admin_content_protection_save`, `admin_security_summary`, `admin_security_events`. Test: `supabase/tests/content_protection_test.sql`. Rollback in the file header.

**Added 2026-12-05 for Overview v2** (migration `20261205220000_admin_overview_program`, APPLIED to production): new file `17_admin_overview_program.sql` replaces `admin_overview(p jsonb)` adding the optional `program` filter and richer `series`. Rollback: re-apply `15_admin_overview.sql`.

**Added 2026-12-06 for per-PDF watermark placement** (migration `20261206100000_pdf_watermark_config`, APPLIED to production): new file `18_pdf_watermark_config.sql`. Table `pdf_watermark_configs` (RLS: admins all, learners only approved rows of files they can see; writes only via `admin_pdf_watermark_save` / `admin_pdf_watermark_reset`). Rollback in the file header.
20_lesson_video_youtube.sql — YouTube validation (yt_normalize + trigger)
