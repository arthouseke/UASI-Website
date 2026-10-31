-- Discover page rows (admin overhaul P4): editorial_sections becomes the single
-- source for both the Home rails and the Discover (/browse) rails.
--   placement -> 'home' | 'discover'  (existing rows -> 'home')
ALTER TABLE editorial_sections ADD COLUMN IF NOT EXISTS placement TEXT NOT NULL DEFAULT 'home';
ALTER TABLE editorial_sections DROP CONSTRAINT IF EXISTS editorial_sections_placement_check;
ALTER TABLE editorial_sections ADD CONSTRAINT editorial_sections_placement_check CHECK (placement IN ('home', 'discover'));
CREATE INDEX IF NOT EXISTS editorial_sections_placement_order_idx ON editorial_sections (placement, sort_order);

-- No Discover seed rows. `scripts/run-migrations.mjs` re-applies every file on
-- every run, so the previous `WHERE NOT EXISTS (placement = 'discover')` seed
-- was one `delete all` away from resurrecting itself. Editorial rows are
-- content owned by the admin, and the Discover page already renders these five
-- rails from `DEFAULT_ROWS` in `src/app/(main)/browse/page.tsx` when the table
-- has no rows for this placement — so an empty table is a supported state, not
-- a broken one.

NOTIFY pgrst, 'reload schema';
