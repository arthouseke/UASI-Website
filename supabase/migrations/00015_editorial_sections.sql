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

-- Seed homepage rails with the existing editorial picks, resolved by film title.
INSERT INTO editorial_sections (key, title, section_type, meta, film_ids, sort_order) VALUES
('next-watch', 'Continue the Story', 'row', '{}'::jsonb,
  ARRAY(
    SELECT id FROM films WHERE LOWER(title) IN
    ('parasite', 'the lighthouse', 'aftersun', 'la haine', 'interstellar',
     'there will be blood', 'pulp fiction', 'goodfellas', 'blade runner',
     'the godfather', 'taxi driver', 'the shining')
  ),
  1),

('because-you-connected', 'Because You Connected With Parasite...', 'themes',
  jsonb_build_object('themes', jsonb_build_array(
    jsonb_build_object(
      'title', 'Class Satire',
      'description', 'Dark humor, social commentary, and the politics of inequality',
      'film_ids', ARRAY(SELECT id FROM films WHERE LOWER(title) IN ('snowpiercer', 'the godfather'))
    ),
    jsonb_build_object(
      'title', 'Twisted Families',
      'description', 'Dysfunctional dynamics, secrets, and domestic tension',
      'film_ids', ARRAY(SELECT id FROM films WHERE LOWER(title) IN ('the departed', 'no country for old men'))
    ),
    jsonb_build_object(
      'title', 'Dark Comedy',
      'description', 'Crime, violence, and laughter in the same breath',
      'film_ids', ARRAY(SELECT id FROM films WHERE LOWER(title) IN ('pulp fiction'))
    )
  )),
  '{}'::integer[],
  2),

('director-spotlight', 'Director Spotlight', 'director',
  jsonb_build_object(
    'name', 'Christopher Nolan',
    'bio', 'British-American filmmaker known for structurally complex, emotionally resonant cinema that balances commercial ambition with artistic integrity. His films have grossed over $5 billion worldwide, earning 11 Academy Awards.',
    'portrait_url', '/assets/images/directors/Christopher Nolan.webp',
    'stats', jsonb_build_array('11 Academy Awards', '12 Films', '25-Year Career')
  ),
  ARRAY(
    SELECT id FROM films WHERE LOWER(title) IN
    ('following', 'memento', 'insomnia', 'batman begins', 'the prestige',
     'the dark knight', 'inception', 'the dark knight rises', 'interstellar',
     'dunkirk', 'tenet', 'oppenheimer')
  ),
  3)
ON CONFLICT (key) DO NOTHING;
