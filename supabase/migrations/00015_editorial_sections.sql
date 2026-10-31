-- DB-driven homepage editorial rails + content-model additions.

-- Editorial sections: homepage rails managed via the admin CMS.
CREATE TABLE IF NOT EXISTS editorial_sections (
  id SERIAL PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  section_type TEXT NOT NULL DEFAULT 'row',
  meta JSONB DEFAULT '{}'::jsonb,
  film_ids INTEGER[] DEFAULT '{}',
  enabled BOOLEAN DEFAULT TRUE,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE editorial_sections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Editorial sections public read" ON editorial_sections;
CREATE POLICY "Editorial sections public read" ON editorial_sections
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Editorial sections admin all" ON editorial_sections;
CREATE POLICY "Editorial sections admin all" ON editorial_sections
  FOR ALL USING (is_admin());

-- Per-film curator note for the film detail "Why This Film Matters" tab.
ALTER TABLE films ADD COLUMN IF NOT EXISTS curator_note TEXT;

-- Mark Arthouse Originals (used by the Originals rails on the dashboard + landing page).
UPDATE films SET arthouse = TRUE
WHERE LOWER(title) IN ('interstellar', 'aftersun', 'the lighthouse', 'parasite', 'la haine', 'city of god');

-- Correct the flag: only the curated Originals should be marked (the seed over-populated it).
UPDATE films SET arthouse = FALSE
WHERE arthouse = TRUE
  AND LOWER(title) NOT IN ('interstellar', 'aftersun', 'the lighthouse', 'parasite', 'la haine', 'city of god');

-- No content seeds here. See the note in 00044_editorial_placement.sql.
--
-- `scripts/run-migrations.mjs` re-applies every file on every run (there is no
-- applied-ledger), so a seed INSERT is not a one-time event: a row deleted in
-- the CMS comes straight back on the next migration run. That is exactly what
-- happened to `next-watch` / `because-you-connected` (deleted by an admin, then
-- resurrected by a later run, `created_at` a month after their first insert).
-- Editorial rows are content, and the admin owns them, so nothing in this repo
-- seeds `editorial_sections` — the same lesson as the 00008 articles seed.
--
-- A fresh database therefore starts with no rows here on purpose: the Home rails
-- that matter (Continue Watching, Based on Your Taste) are code, and Discover
-- renders its five rails from `DEFAULT_ROWS` when this table is empty.
