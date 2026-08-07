-- Normalize people/crew/cast out of films table
-- Creates dedicated tables and drops the old flat columns

CREATE TABLE IF NOT EXISTS people (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  bio TEXT DEFAULT '',
  photo_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE people ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "People public read" ON people;
CREATE POLICY "People public read" ON people
  FOR SELECT USING (true);

CREATE TABLE IF NOT EXISTS film_crew (
  id SERIAL PRIMARY KEY,
  film_id INTEGER REFERENCES films(id) ON DELETE CASCADE,
  person_id INTEGER REFERENCES people(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  UNIQUE(film_id, person_id, role)
);

ALTER TABLE film_crew ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Film crew public read" ON film_crew;
CREATE POLICY "Film crew public read" ON film_crew
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Film crew creator insert" ON film_crew;
CREATE POLICY "Film crew creator insert" ON film_crew
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM films WHERE id = film_id AND creator_id = auth.uid())
  );

DROP POLICY IF EXISTS "Film crew creator update" ON film_crew;
CREATE POLICY "Film crew creator update" ON film_crew
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM films WHERE id = film_id AND creator_id = auth.uid())
  );

CREATE TABLE IF NOT EXISTS film_cast (
  id SERIAL PRIMARY KEY,
  film_id INTEGER REFERENCES films(id) ON DELETE CASCADE,
  person_id INTEGER REFERENCES people(id) ON DELETE CASCADE,
  character_name TEXT DEFAULT '',
  billing_order INTEGER DEFAULT 0,
  UNIQUE(film_id, person_id)
);

ALTER TABLE film_cast ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Film cast public read" ON film_cast;
CREATE POLICY "Film cast public read" ON film_cast
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Film cast creator insert" ON film_cast;
CREATE POLICY "Film cast creator insert" ON film_cast
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM films WHERE id = film_id AND creator_id = auth.uid())
  );

DROP POLICY IF EXISTS "Film cast creator update" ON film_cast;
CREATE POLICY "Film cast creator update" ON film_cast
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM films WHERE id = film_id AND creator_id = auth.uid())
  );

-- We do NOT drop the old columns here — the seed script handles the migration
-- After seeding, run: ALTER TABLE films DROP COLUMN director, DROP COLUMN screenwriters, DROP COLUMN cast_list;
