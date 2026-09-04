-- Unified job state model (Phase 1)
--
-- Canonical transcode_jobs.status list lives here. The status API computes
-- is_terminal server-side from this single source of truth; the UI never
-- maintains its own list of terminal states.
--
--   queued, probing, failed_probe, rejected_budget, pending_manual_review,
--   queued_for_encode, encoding, failed_stage1..3, packaging, failed_stage4,
--   failed_budget_overshoot, promoting, failed_promotion, promoted
--
-- Per-encode sub-progress (stage1/2/3_status + stage1/2/3_pct) is tracked while
-- status stays 'encoding'; promotion retries use queued_for_promotion + the
-- next_retry_at backoff gate.

ALTER TABLE transcode_jobs
  ADD COLUMN IF NOT EXISTS stage1_pct NUMERIC,   -- 0-100 per concurrent encode stage
  ADD COLUMN IF NOT EXISTS stage2_pct NUMERIC,
  ADD COLUMN IF NOT EXISTS stage3_pct NUMERIC,
  ADD COLUMN IF NOT EXISTS promotion_retries INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ,   -- backoff gate for promotion retries
  ADD COLUMN IF NOT EXISTS approved_by TEXT,             -- downgrade-approval audit
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

-- Collapse the dead 'done' value into the single success terminal 'promoted'.
UPDATE transcode_jobs SET status = 'promoted' WHERE status = 'done';

-- Claimable states now match the canonical list. 'encoding' resumes via the
-- stageN_status columns; 'packaging'/'promoting' resume mid-stage after a
-- worker restart; 'queued_for_promotion' is gated on next_retry_at so the
-- 5s/30s/2min backoff is real rather than "retry on the next 5s poll".
CREATE OR REPLACE FUNCTION claim_transcode_job(worker TEXT)
RETURNS SETOF transcode_jobs AS $$
  UPDATE transcode_jobs t
    SET status = CASE WHEN t.status = 'queued' THEN 'probing' ELSE t.status END,
        worker_id = worker,
        started_at = CASE WHEN t.status = 'queued' THEN NOW() ELSE t.started_at END,
        updated_at = NOW()
    FROM (
      SELECT id FROM transcode_jobs
      WHERE status IN ('queued', 'queued_for_encode', 'encoding', 'packaging', 'promoting', 'queued_for_promotion')
        AND (status <> 'queued_for_promotion' OR next_retry_at IS NULL OR next_retry_at <= NOW())
      ORDER BY id LIMIT 1
      FOR UPDATE SKIP LOCKED
    ) c
    WHERE t.id = c.id
    RETURNING t.*;
$$ LANGUAGE sql;

-- Nudge PostgREST to reload its schema cache after the new columns + RPC.
NOTIFY pgrst, 'reload schema';