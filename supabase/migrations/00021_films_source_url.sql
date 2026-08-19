-- 00021_films_source_url.sql
-- films.source_url: canonical location of the ORIGINAL uploaded source file
-- (R2 or Supabase Storage). Tracked separately from video_url / movie_file_url
-- because the transcode worker overwrites video_url with the HLS ladder and
-- movie_file_url with the R2 source path — neither reliably records the raw
-- upload after the first encode. Re-encodes resolve the source via this column
-- so an existing film can be rebuilt without first wiping its live stream URL.

ALTER TABLE films
  ADD COLUMN IF NOT EXISTS source_url TEXT;

-- Backfill from the R2 multipart path, which is a stable `sources/<id>/…` key
-- and never rewritten by the transcoder. Supabase-uploaded small files were
-- overwritten by the ladder on first encode and cannot be recovered.
UPDATE films
SET source_url = movie_file_url
WHERE source_url IS NULL
  AND movie_file_url IS NOT NULL
  AND movie_file_url LIKE '%/sources/%';
