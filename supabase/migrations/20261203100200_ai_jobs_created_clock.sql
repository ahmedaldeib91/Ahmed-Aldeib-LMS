-- ai_processing_jobs.created_at: now() -> clock_timestamp(). Several functions pick "the latest job of a source" with
-- ORDER BY created_at DESC; two jobs created in the same transaction (now() = transaction start) tied, so the pick was
-- arbitrary (seen in the rolled-back phase 2b test). clock_timestamp() gives each row its own time. No data change.
-- Rollback: alter table public.ai_processing_jobs alter column created_at set default now();
alter table public.ai_processing_jobs alter column created_at set default clock_timestamp();
