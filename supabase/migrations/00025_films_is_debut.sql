-- Mark first feature films so the Discover page can show a "Newcomers / Debut work" row.
ALTER TABLE films ADD COLUMN IF NOT EXISTS is_debut BOOLEAN NOT NULL DEFAULT FALSE;

-- A curated set of genuine directorial feature debuts from the catalogue.
UPDATE films SET is_debut = TRUE WHERE title IN (
  'The Iron Giant',
  'Aftersun',
  'Past Lives',
  'Touki Bouki',
  'The Nightmare Before Christmas',
  'Kati Kati'
);
