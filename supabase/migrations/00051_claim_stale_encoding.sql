-- ---------------------------------------------------------------------------
-- 00051 — stale-claim gate for in-flight pipeline statuses
-- ---------------------------------------------------------------------------
-- claim_transcode_job (last defined in 00046) reclaims `encoding`, `packaging`
-- and `promoting` with NO staleness test, so any worker that polls while another
-- worker is mid-job steals it. Two live workers then run ffmpeg / Shaka Packager
-- over the SAME work dir (D:\TRANSCODER\worker-<film>-<job>), which produced:
--   * Shaka "Failed to replace file … master.mpd, error: system:5" (Windows
--     sharing violation — two packagers writing one file)
--   * a claimed job whose status the worker could not act on, so the poll loop
--     re-claimed it immediately with no delay (~350 claims in seconds)
--
-- Only `queued` and `queued_for_encode` are always claimable: they are work the
-- queue handed out and nobody has started. Once a worker has moved a job to
-- `probing` / `encoding` / `packaging` / `promoting`, that worker owns it while it
-- keeps writing progress — every stage throttles `updated_at` to <= 1.5s, so a
-- live job is always fresh. A dead worker's job goes stale and becomes
-- recoverable after 15 minutes, which is what the recovery runbook assumes.
--
-- `queued_for_promotion` keeps its own `next_retry_at` gate (real backoff), and
-- is deliberately NOT gated on updated_at: it is a terminal-ish waiting state a
-- worker has handed back to the queue.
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
        status IN ('queued', 'queued_for_encode')
        OR (
          status IN ('probing', 'encoding', 'packaging', 'promoting')
          AND updated_at < NOW() - INTERVAL '15 minutes'
        )
        OR (status = 'queued_for_promotion' AND (next_retry_at IS NULL OR next_retry_at <= NOW()))
      )
      ORDER BY id LIMIT 1
      FOR UPDATE SKIP LOCKED
    ) c
    WHERE t.id = c.id
    RETURNING t.*;
$$ LANGUAGE sql;

NOTIFY pgrst, 'reload schema';
