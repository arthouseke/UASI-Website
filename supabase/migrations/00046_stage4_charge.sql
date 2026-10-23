-- Atomic Stage 4 completion: charge only the uncharged delta and mark the job
-- complete in the same transaction. This makes a resumed Stage 4 idempotent.

ALTER TABLE transcode_jobs
  ADD COLUMN IF NOT EXISTS budget_charged_bytes BIGINT NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION finalize_transcode_stage4(
  p_job_id BIGINT,
  p_actual_bytes BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_previous BIGINT;
  v_used BIGINT;
  v_cap BIGINT;
  v_delta BIGINT;
BEGIN
  IF p_actual_bytes IS NULL OR p_actual_bytes < 0 THEN
    RAISE EXCEPTION 'actual_bytes must be >= 0';
  END IF;

  SELECT COALESCE(budget_charged_bytes, 0)
    INTO v_previous
    FROM transcode_jobs
    WHERE id = p_job_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'job % not found', p_job_id;
  END IF;

  SELECT used_bytes, cap_bytes
    INTO v_used, v_cap
    FROM storage_budget
    WHERE id = 1
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'storage_budget row missing';
  END IF;

  v_delta := p_actual_bytes - v_previous;

  IF v_delta > 0 AND v_used + v_delta > v_cap THEN
    RAISE EXCEPTION 'budget overshoot: % + % > %', v_used, v_delta, v_cap;
  END IF;

  IF v_delta <> 0 THEN
    UPDATE storage_budget
      SET used_bytes = GREATEST(0, used_bytes + v_delta),
          updated_at = NOW()
      WHERE id = 1;
  END IF;

  UPDATE transcode_jobs
    SET stage4_status = 'complete',
        actual_bytes = p_actual_bytes,
        budget_charged_bytes = p_actual_bytes,
        error = NULL,
        updated_at = NOW()
    WHERE id = p_job_id;

  RETURN jsonb_build_object(
    'previous_bytes', v_previous,
    'delta_bytes', v_delta,
    'charged_bytes', p_actual_bytes
  );
END;
$$;

REVOKE ALL ON FUNCTION finalize_transcode_stage4(BIGINT, BIGINT) FROM PUBLIC;
REVOKE ALL ON FUNCTION finalize_transcode_stage4(BIGINT, BIGINT) FROM anon;
REVOKE ALL ON FUNCTION finalize_transcode_stage4(BIGINT, BIGINT) FROM authenticated;
GRANT EXECUTE ON FUNCTION finalize_transcode_stage4(BIGINT, BIGINT) TO service_role;

-- Recover a job stranded during Stage 0. Download/probe progress updates
-- updated_at, so a live probing job is not reclaimed; a dead one becomes
-- claimable after 15 minutes.
CREATE OR REPLACE FUNCTION claim_transcode_job(worker TEXT)
RETURNS SETOF transcode_jobs AS $$
  UPDATE transcode_jobs t
    SET status = CASE WHEN t.status = 'queued' THEN 'probing' ELSE t.status END,
        worker_id = worker,
        started_at = CASE WHEN t.status = 'queued' THEN NOW() ELSE t.started_at END,
        updated_at = NOW()
    FROM (
      SELECT id FROM transcode_jobs
      WHERE (
        status IN ('queued', 'queued_for_encode', 'encoding', 'packaging', 'promoting')
        OR (status = 'probing' AND updated_at < NOW() - INTERVAL '15 minutes')
        OR (status = 'queued_for_promotion' AND (next_retry_at IS NULL OR next_retry_at <= NOW()))
      )
      ORDER BY id LIMIT 1
      FOR UPDATE SKIP LOCKED
    ) c
    WHERE t.id = c.id
    RETURNING t.*;
$$ LANGUAGE sql;

NOTIFY pgrst, 'reload schema';
