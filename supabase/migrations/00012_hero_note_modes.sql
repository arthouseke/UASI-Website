-- Hero slide note flexibility: curator's note / essay excerpt / tagline
ALTER TABLE hero_config ADD COLUMN IF NOT EXISTS note_mode TEXT NOT NULL DEFAULT 'curator';
ALTER TABLE hero_config ADD COLUMN IF NOT EXISTS note_author TEXT DEFAULT 'Arthouse Editorial';
ALTER TABLE hero_config ADD COLUMN IF NOT EXISTS essay_article_id INTEGER REFERENCES articles(id) ON DELETE SET NULL;
