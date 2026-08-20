-- Scheduled release for films. release_at is the date+time a film's public
-- availability starts. NULL means "already released" (legacy/publish-now).
-- Public read is now time-gated in the "Films public read" policy so a
-- scheduled film is invisible to non-owners until release_at passes — no
-- scheduler/worker needed. Own-film and admin reads are unaffected.

ALTER TABLE films ADD COLUMN IF NOT EXISTS release_at TIMESTAMPTZ;

DROP POLICY IF EXISTS "Films public read" ON films;
CREATE POLICY "Films public read" ON films
  FOR SELECT USING (
    (status = 'published' AND (release_at IS NULL OR release_at <= now()))
    OR auth.uid() = creator_id
  );