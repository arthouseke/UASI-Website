-- Row-builder source + eyebrow for editorial_sections
-- (docs/arthouse-admin-ia-spec.md §Content/homepage_sections):
--   source  -> 'curated' | 'algorithm'  (required choice per row)
--   eyebrow -> the small red section label shown on the homepage
ALTER TABLE editorial_sections ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'curated';
ALTER TABLE editorial_sections ADD COLUMN IF NOT EXISTS eyebrow TEXT;
