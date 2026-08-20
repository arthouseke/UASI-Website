-- Premiere window timestamps. premiere_date/streaming_date were DATE; the
-- wizard now lets admins pick a release time too, so widen them to
-- TIMESTAMPTZ. Existing rows cast cleanly (midnight UTC).

ALTER TABLE films
  ALTER COLUMN premiere_date TYPE TIMESTAMPTZ USING premiere_date::timestamptz,
  ALTER COLUMN streaming_date TYPE TIMESTAMPTZ USING streaming_date::timestamptz;
