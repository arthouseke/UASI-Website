-- Transcode jobs + film assets (ingest pipeline tracking)
-- transcode_jobs: queue + lifecycle for the self-hosted transcoder worker
-- film_assets:   source/master/rung media specs captured from ffprobe

CREATE TABLE IF NOT EXISTS transcode_jobs (
  id BIGSERIAL PRIMARY KEY,
  film_id INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued', -- queued | probing | encoding | uploading | done | failed
  source_url TEXT,
  preset TEXT NOT NULL DEFAULT 'medium',
  worker_id TEXT,
  error TEXT,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transcode_jobs_status ON transcode_jobs(status);
CREATE INDEX IF NOT EXISTS idx_transcode_jobs_film ON transcode_jobs(film_id);

CREATE TABLE IF NOT EXISTS film_assets (
  id BIGSERIAL PRIMARY KEY,
  film_id INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, -- source | master | rung
  codec TEXT,
  bit_depth INTEGER,
  width INTEGER,
  height INTEGER,
  fps NUMERIC,
  bitrate_kbps INTEGER,
  pix_fmt TEXT,
  color_primaries TEXT,
  color_transfer TEXT,
  color_space TEXT,
  color_range TEXT,
  hdr BOOLEAN NOT NULL DEFAULT FALSE,
  audio_codec TEXT,
  audio_channels INTEGER,
  audio_sample_rate INTEGER,
  audio_bitrate_kbps INTEGER,
  container TEXT,
  duration_sec NUMERIC,
  file_size BIGINT,
  sha256 TEXT,
  url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_film_assets_film ON film_assets(film_id);

ALTER TABLE transcode_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE film_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Transcode jobs service only" ON transcode_jobs;
CREATE POLICY "Transcode jobs service only" ON transcode_jobs
  FOR ALL USING (auth.uid() IS NULL) WITH CHECK (auth.uid() IS NULL);

DROP POLICY IF EXISTS "Film assets service only" ON film_assets;
CREATE POLICY "Film assets service only" ON film_assets
  FOR ALL USING (auth.uid() IS NULL) WITH CHECK (auth.uid() IS NULL);

-- Atomically claim the next queued job for a worker (safe under concurrency).
CREATE OR REPLACE FUNCTION claim_transcode_job(worker TEXT)
RETURNS SETOF transcode_jobs AS $$
  UPDATE transcode_jobs
    SET status = 'probing',
        worker_id = worker,
        started_at = NOW(),
        updated_at = NOW()
    WHERE id = (
      SELECT id FROM transcode_jobs
      WHERE status = 'queued'
      ORDER BY id
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *;
$$ LANGUAGE sql;
