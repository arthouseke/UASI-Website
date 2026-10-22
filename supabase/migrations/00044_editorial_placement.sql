-- Discover page rows (admin overhaul P4): editorial_sections becomes the single
-- source for both the Home rails and the Discover (/browse) rails.
--   placement -> 'home' | 'discover'  (existing rows -> 'home')
ALTER TABLE editorial_sections ADD COLUMN IF NOT EXISTS placement TEXT NOT NULL DEFAULT 'home';
ALTER TABLE editorial_sections DROP CONSTRAINT IF EXISTS editorial_sections_placement_check;
ALTER TABLE editorial_sections ADD CONSTRAINT editorial_sections_placement_check CHECK (placement IN ('home', 'discover'));
CREATE INDEX IF NOT EXISTS editorial_sections_placement_order_idx ON editorial_sections (placement, sort_order);

-- Seed the five Discover rails once. They are "system" rows: the content is
-- computed by the Discover page (collections / new arrivals / debuts /
-- region / essays), the admin owns eyebrow, copy and visibility.
INSERT INTO editorial_sections (key, title, eyebrow, source, section_type, meta, film_ids, enabled, sort_order, placement)
SELECT * FROM (VALUES
  ('discover-collections', 'Curated Collections', 'Curated Collections', 'curated', 'row',
   '{"system":true,"note":"Not algorithms. Someone actually chose these."}'::jsonb, '{}'::integer[], true, 1, 'discover'),
  ('discover-new-arrivals', 'New Arrivals', 'New Arrivals', 'curated', 'row',
   '{"system":true,"note":"Recently added to the library."}'::jsonb, '{}'::integer[], true, 2, 'discover'),
  ('discover-newcomers', 'Newcomers', 'Newcomers', 'curated', 'row',
   '{"system":true,"note":"Debut work. Nobody said yes before this."}'::jsonb, '{}'::integer[], true, 3, 'discover'),
  ('discover-continent', 'The Continent', 'The Continent', 'curated', 'row',
   '{"system":true,"note":"Films from Kenya and across Africa — the reason this platform exists.","accent":"gold"}'::jsonb, '{}'::integer[], true, 4, 'discover'),
  ('discover-first-draft', 'From The First Draft', 'From The First Draft', 'curated', 'row',
   '{"system":true,"note":"Essays that led us to a film, not the other way around."}'::jsonb, '{}'::integer[], true, 5, 'discover')
) AS seed(key, title, eyebrow, source, section_type, meta, film_ids, enabled, sort_order, placement)
WHERE NOT EXISTS (SELECT 1 FROM editorial_sections WHERE placement = 'discover');

NOTIFY pgrst, 'reload schema';
