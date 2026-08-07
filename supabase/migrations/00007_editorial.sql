-- Create articles table for The First Draft
CREATE TABLE IF NOT EXISTS articles (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  type TEXT NOT NULL DEFAULT 'Essay',
  author TEXT DEFAULT 'Arthouse Editorial',
  body JSONB DEFAULT '[]',
  hero_image TEXT,
  featured BOOLEAN DEFAULT FALSE,
  issue INTEGER DEFAULT 1,
  read_time TEXT,
  related_film_id INTEGER REFERENCES films(id) ON DELETE SET NULL,
  published BOOLEAN DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE articles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Articles public read" ON articles;
DROP POLICY IF EXISTS "Articles admin all" ON articles;

CREATE POLICY "Articles public read" ON articles
  FOR SELECT USING (published = TRUE OR is_admin());

CREATE POLICY "Articles admin all" ON articles
  FOR ALL USING (is_admin());

-- Hero config table for managing featured slides
CREATE TABLE IF NOT EXISTS hero_config (
  id SERIAL PRIMARY KEY,
  slide_index INTEGER NOT NULL DEFAULT 0,
  label TEXT NOT NULL DEFAULT 'Featured Film',
  film_id INTEGER REFERENCES films(id) ON DELETE SET NULL,
  curator_note TEXT,
  subtitle TEXT,
  tags TEXT[] DEFAULT '{}',
  companion_film_ids INTEGER[] DEFAULT '{}',
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE hero_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Hero config public read" ON hero_config;
DROP POLICY IF EXISTS "Hero config admin all" ON hero_config;

CREATE POLICY "Hero config public read" ON hero_config
  FOR SELECT USING (TRUE);

CREATE POLICY "Hero config admin all" ON hero_config
  FOR ALL USING (is_admin());

-- Newsletter subscribers
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  subscribed_at TIMESTAMPTZ DEFAULT NOW(),
  unsubscribed_at TIMESTAMPTZ
);

ALTER TABLE newsletter_subscribers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Newsletter admin all" ON newsletter_subscribers;

CREATE POLICY "Newsletter admin all" ON newsletter_subscribers
  FOR ALL USING (is_admin());

-- Newsletter issues
CREATE TABLE IF NOT EXISTS newsletter_issues (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  body JSONB DEFAULT '[]',
  hero_image TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL
);

ALTER TABLE newsletter_issues ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Newsletter issues admin all" ON newsletter_issues;

CREATE POLICY "Newsletter issues admin all" ON newsletter_issues
  FOR ALL USING (is_admin());

-- Add name, email, bio, portfolio, statement columns to creator_applications
ALTER TABLE creator_applications ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE creator_applications ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE creator_applications ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE creator_applications ADD COLUMN IF NOT EXISTS portfolio TEXT;
ALTER TABLE creator_applications ADD COLUMN IF NOT EXISTS statement TEXT;
