-- 00050_watch_history_progress.sql
--
-- `watch_history` has been readable since 00005 and writable in principle —
-- but nothing ever wrote to it. The dashboard's Continue Watching rail, the
-- "Based on your taste" row and the profile's watched list all read this table,
-- so all three were permanently empty for every member: watching a film changed
-- nothing about the member. The only rows that ever existed were inserted by
-- hand during QA.
--
-- Two things were missing for a real write path:
--
--   1. No uniqueness. `(user_id, film_id)` had no constraint, so the player's
--      periodic progress reports would have inserted a new row every five
--      seconds instead of advancing one.
--
--   2. No position. `progress` (0–100) is enough for a bar, not enough to
--      resume playback, which restarted every film from 0:00.
--
-- The write path is POST /api/studio/playback (the single endpoint the watch
-- page already calls), which resolves the member from the session cookie and
-- calls record_watch_progress() below with the *server-computed* completion.
--
-- `progress` deliberately takes GREATEST(existing, new): seeking backwards, or
-- restarting a film you already finished, must never drag the bar back down.
--
-- `position_seconds` is overwritten (not maximised) so it tracks where the
-- member actually is. The player reports its *furthest* point within one
-- viewing session — its watched-seconds counter is monotonic, because that is
-- what completion is measured from — so a scrub-back mid-session does not move
-- the resume marker, while the next session's first report does. That is the
-- behaviour resume wants: never send someone backwards past what they had
-- already reached, but always honour a deliberate restart.

ALTER TABLE watch_history
  ADD COLUMN IF NOT EXISTS position_seconds INTEGER NOT NULL DEFAULT 0;

-- Collapse any historical duplicates (none expected — the table is empty in
-- practice) before the constraint lands, keeping the most recent row per pair.
WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY user_id, film_id
           ORDER BY watched_at DESC NULLS LAST, id DESC
         ) AS rn
  FROM watch_history
)
DELETE FROM watch_history w
USING ranked r
WHERE w.id = r.id
  AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS watch_history_user_film_key
  ON watch_history (user_id, film_id);

-- One writer, one statement. Service-role only: the watch page never talks to
-- this table directly, it reports to the playback endpoint and the server does
-- the bookkeeping (a client must not be able to declare its own completion).
CREATE OR REPLACE FUNCTION record_watch_progress(
  p_user_id UUID,
  p_film_id INTEGER,
  p_progress INTEGER,
  p_position_seconds INTEGER DEFAULT 0
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL OR p_film_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO watch_history (user_id, film_id, progress, position_seconds, watched_at)
  VALUES (
    p_user_id,
    p_film_id,
    LEAST(GREATEST(COALESCE(p_progress, 0), 0), 100),
    GREATEST(COALESCE(p_position_seconds, 0), 0),
    NOW()
  )
  ON CONFLICT (user_id, film_id) DO UPDATE
    SET progress = GREATEST(watch_history.progress, EXCLUDED.progress),
        position_seconds = EXCLUDED.position_seconds,
        watched_at = NOW();
END;
$$;

REVOKE ALL ON FUNCTION record_watch_progress(UUID, INTEGER, INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION record_watch_progress(UUID, INTEGER, INTEGER, INTEGER) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION record_watch_progress(UUID, INTEGER, INTEGER, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
