-- Drop the films.craft column — the Craft taxonomy is removed from the platform
-- (wizard, search, film model). No display surface referenced it beyond the
-- search filter, which is also removed.

ALTER TABLE films DROP COLUMN IF EXISTS craft;

-- Nudge PostgREST to reload its schema cache so the API stops exposing `craft`.
NOTIFY pgrst, 'reload schema';