-- Distribution country mode (upload wizard polish).
--
-- `films.distribution_countries` has always meant "these countries only", with an
-- empty array meaning worldwide. That cannot express the common case of "every
-- country except one", so the array's meaning is now qualified by an explicit
-- mode:
--
--   'include' (default) -> the listed countries ARE the territory
--   'exclude'           -> every country EXCEPT the listed ones
--
-- An empty array still means worldwide in either mode (it is only ever written
-- with a mode when countries are present).
--
-- Availability is recorded metadata today: nothing in the product gates playback
-- on region yet, so this is additive and safe.
ALTER TABLE films
  ADD COLUMN IF NOT EXISTS distribution_countries_mode TEXT NOT NULL DEFAULT 'include';

ALTER TABLE films DROP CONSTRAINT IF EXISTS films_distribution_countries_mode_check;
ALTER TABLE films ADD CONSTRAINT films_distribution_countries_mode_check
  CHECK (distribution_countries_mode IN ('include', 'exclude'));

-- Keep the two columns describing the same thing: a mode with no territory list
-- is just worldwide, and normalising it avoids ambiguous reads later.
UPDATE films
   SET distribution_countries_mode = 'include'
 WHERE distribution_countries IS NULL OR array_length(distribution_countries, 1) IS NULL;

NOTIFY pgrst, 'reload schema';
