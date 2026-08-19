-- 00019_media_fields.sql
-- Media fields v2: structured posters, frames (multi-hero), and extras.
--
--   posters:
--     poster_url            TEXT  (existing) main poster, portrait 2:3, artwork + title (required)
--     landscape_poster_url  TEXT  (existing) landscape artwork 16:9, no text
--     poster_promo_url      TEXT  (new)     portrait promo 2:3, with credits
--     landscape_promo_url   TEXT  (new)     landscape promo 16:9, with credits
--   frames:
--     frames               TEXT[] (new) multiple landscape stills (up to 10)
--     active_frame_index   INT    (new) 0-based index of the active frame
--     hero_url             TEXT   (existing, kept in sync with the active frame)
--   extras:
--     extras               JSONB  (new) structured media list replacing legacy `bts` text[]

ALTER TABLE films
  ADD COLUMN IF NOT EXISTS poster_promo_url TEXT,
  ADD COLUMN IF NOT EXISTS landscape_promo_url TEXT,
  ADD COLUMN IF NOT EXISTS frames TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS active_frame_index INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS extras JSONB NOT NULL DEFAULT '[]';

-- Backfill frames from the legacy single hero + any backdrop_urls so the
-- multi-frame model starts populated (only when frames is still empty).
UPDATE films f
SET frames = sub.frames,
    active_frame_index = 0
FROM (
  SELECT id, ARRAY(
    SELECT DISTINCT u
    FROM unnest(
      ARRAY[COALESCE(f2.hero_url, '')] || COALESCE(f2.backdrop_urls, '{}')
    ) AS t(u)
    WHERE u IS NOT NULL AND u <> ''
  ) AS frames
  FROM films f2
) AS sub
WHERE f.id = sub.id
  AND f.frames = '{}'
  AND sub.frames <> '{}';

-- Migrate the legacy `bts` text[] into the structured extras list
-- (only when extras is still empty, so later edits are preserved).
UPDATE films f
SET extras = (
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', 'legacy-' || ord,
      'kind', 'bts',
      'label', '',
      'url', u,
      'source', 'upload',
      'thumbnail', NULL
  )), '[]'::jsonb)
  FROM unnest(COALESCE(f.bts, '{}')) WITH ORDINALITY AS t(u, ord)
)
WHERE (f.extras IS NULL OR f.extras = '[]'::jsonb)
  AND f.bts IS NOT NULL AND cardinality(f.bts) > 0;
