-- Landing page config for the onboarding (landing) page
CREATE TABLE IF NOT EXISTS landing_config (
  id INTEGER PRIMARY KEY,
  featured_film_id INTEGER REFERENCES films(id) ON DELETE SET NULL,
  tagline TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE landing_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Landing config public read" ON landing_config;
DROP POLICY IF EXISTS "Landing config admin all" ON landing_config;

CREATE POLICY "Landing config public read" ON landing_config
  FOR SELECT USING (TRUE);

CREATE POLICY "Landing config admin all" ON landing_config
  FOR ALL USING (is_admin());

INSERT INTO landing_config (id, featured_film_id, tagline)
SELECT 1, id,
       'A home for the films nobody else is showing â€” curated daily by people who love cinema.'
FROM films
WHERE title = 'Spider-Man: Into the Spider-Verse'
LIMIT 1
ON CONFLICT (id) DO UPDATE SET featured_film_id = EXCLUDED.featured_film_id, tagline = EXCLUDED.tagline;
