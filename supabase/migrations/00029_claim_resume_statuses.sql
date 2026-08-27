-- The worker claims jobs via claim_transcode_job, but it only claimed status='queued'
-- and force-reset the job to 'probing'. That left mid-pipeline / resumed jobs
-- (queued_for_encode after an admin approves a downgrade, plus stage123_complete
-- and stage4_complete after a worker restart) stuck forever, since the inline
-- fallback only ran when the RPC itself errored.
--
-- Now it claims any actionable stage and keeps mid-pipeline statuses intact so
-- processJob resumes from the correct stage.
CREATE OR REPLACE FUNCTION claim_transcode_job(worker TEXT)
RETURNS SETOF transcode_jobs AS $$
  UPDATE transcode_jobs t
    SET status = CASE WHEN t.status = 'queued' THEN 'probing' ELSE t.status END,
        worker_id = worker,
        started_at = CASE WHEN t.status = 'queued' THEN NOW() ELSE t.started_at END,
        updated_at = NOW()
    FROM (
      SELECT id FROM transcode_jobs
      WHERE status IN ('queued', 'queued_for_encode', 'stage123_complete', 'stage4_complete')
      ORDER BY id LIMIT 1
      FOR UPDATE SKIP LOCKED
    ) c
    WHERE t.id = c.id
    RETURNING t.*;
$$ LANGUAGE sql;
