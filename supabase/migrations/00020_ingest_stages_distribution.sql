-- 00020_ingest_stages_distribution.sql
-- Granular ingest progress + distribution fields.
--
--   transcode_jobs:
--     stage         TEXT    current fine-grained stage id (probing | encoding_masters |
--                           encoding_standard | encoding_hq | uploading | done)
--     stage_label   TEXT    human label for the current stage ("Encoding 1080p & 4K — HQ")
--     stage_pct     NUMERIC 0-100 progress within the current stage
--     total_pct     NUMERIC 0-100 progress across the whole pipeline
--   films:
--     distribution_model      TEXT    free | streaming | rental | premiere
--     premiere_date           DATE    when an exclusive premiere window opens
--     streaming_date          DATE    when the film drops to the subscription library
--     distribution_countries  TEXT[]  countries the film is authorised to play in

ALTER TABLE transcode_jobs
  ADD COLUMN IF NOT EXISTS stage TEXT,
  ADD COLUMN IF NOT EXISTS stage_label TEXT,
  ADD COLUMN IF NOT EXISTS stage_pct NUMERIC,
  ADD COLUMN IF NOT EXISTS total_pct NUMERIC;

ALTER TABLE films
  ADD COLUMN IF NOT EXISTS distribution_model TEXT DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS premiere_date DATE,
  ADD COLUMN IF NOT EXISTS streaming_date DATE,
  ADD COLUMN IF NOT EXISTS distribution_countries TEXT[] NOT NULL DEFAULT '{}';

-- Backfill a sane stage default on already-finished jobs so old rows don't
-- render as stuck mid-encode in the wizard's progress strip.
UPDATE transcode_jobs
SET stage = 'done', stage_label = 'Ready to stream', stage_pct = 100, total_pct = 100
WHERE status = 'done' AND stage IS NULL;

UPDATE transcode_jobs
SET stage = 'failed', stage_label = 'Processing failed', stage_pct = NULL, total_pct = NULL
WHERE status = 'failed' AND stage IS NULL;