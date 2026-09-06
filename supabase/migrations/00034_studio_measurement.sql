-- 00034_studio_measurement.sql
-- Studio measurement foundation (Phase A)
--
-- Adds the real data substrate the Studio pages need:
--   * film_plays       — one row per play session (raw play starts) — powers the
--                        Analytics completion funnel (Total Plays stage).
--   * qualifying_views — the per-view payout ledger. Only views that reached
--                        >= 30% completion create a row (the spec's §9 model):
--                        creator_id, film_id, completion_pct (raw stored),
--                        payout_whole_ksh, watched_at. One qualifying view per
--                        film session (UNIQUE(film_id, session_id)).
--   * payout_config    — single-row runtime config: published_rate_ksh (KSh 45),
--                        proration_trigger_pct (115%, unconfirmed — config, not
--                        a constant), creator_pool_pct (60%), coverage_pct
--                        (stamped at month-end by the settle batch).
--   * films.needs_attention* — flag columns. Status STAYS 'published' (the film
--                        stays watchable); the flag pauses accrual server-side.
--   * payouts extended — streaming_earnings_ksh, prorated_earnings_ksh,
--                        coverage_pct (ledger-compatible; rental_revenue stays).

-- ── play sessions ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS film_plays (
  id BIGSERIAL PRIMARY KEY,
  film_id INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  session_id TEXT NOT NULL,
  watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (film_id, session_id)
);

-- ── qualifying-view ledger ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS qualifying_views (
  id BIGSERIAL PRIMARY KEY,
  creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  film_id INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  session_id TEXT NOT NULL,
  completion_pct NUMERIC(7,4) NOT NULL,      -- 0.3000 – 1.0000, raw stored
  payout_whole_ksh NUMERIC(10,2) NOT NULL,   -- whole KSh (rounded)
  watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (film_id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_qualifying_views_creator_time ON qualifying_views (creator_id, watched_at);
CREATE INDEX IF NOT EXISTS idx_qualifying_views_film_time    ON qualifying_views (film_id, watched_at);

-- ── payout config (single row) ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payout_config (
  id SMALLINT PRIMARY KEY DEFAULT 1,
  published_rate_ksh NUMERIC(10,2) NOT NULL DEFAULT 45,
  proration_trigger_pct NUMERIC(7,4) NOT NULL DEFAULT 1.15,   -- 115% (unconfirmed, config)
  creator_pool_pct NUMERIC(7,4) NOT NULL DEFAULT 0.60,        -- 60% of subscription revenue
  coverage_pct NUMERIC(7,4),                                  -- stamped at month-end
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payout_config_single_row CHECK (id = 1)
);
INSERT INTO payout_config (id) VALUES (1) ON CONFLICT DO NOTHING;

-- ── films: needs-attention flag (keeps status 'published') ────────────────────
ALTER TABLE films
  ADD COLUMN IF NOT EXISTS needs_attention_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS needs_attention_reason TEXT,
  ADD COLUMN IF NOT EXISTS needs_attention_cleared_at TIMESTAMPTZ;

-- ── payouts: streaming/proration ledger columns ───────────────────────────────
ALTER TABLE payouts
  ADD COLUMN IF NOT EXISTS streaming_earnings_ksh NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS prorated_earnings_ksh NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coverage_pct NUMERIC(7,4);

-- ── RLS ────────────────────────────────────────────────────────────────────────
ALTER TABLE film_plays        ENABLE ROW LEVEL SECURITY;
ALTER TABLE qualifying_views  ENABLE ROW LEVEL SECURITY;
ALTER TABLE payout_config     ENABLE ROW LEVEL SECURITY;

-- Service-role only writes (matches the transcode_jobs pattern in 00018).
DROP POLICY IF EXISTS "Film plays service only" ON film_plays;
CREATE POLICY "Film plays service only" ON film_plays
  FOR ALL USING (auth.uid() IS NULL) WITH CHECK (auth.uid() IS NULL);

DROP POLICY IF EXISTS "Qualifying views service only" ON qualifying_views;
CREATE POLICY "Qualifying views service only" ON qualifying_views
  FOR ALL USING (auth.uid() IS NULL) WITH CHECK (auth.uid() IS NULL);

DROP POLICY IF EXISTS "Payout config service only" ON payout_config;
CREATE POLICY "Payout config service only" ON payout_config
  FOR ALL USING (auth.uid() IS NULL) WITH CHECK (auth.uid() IS NULL);

-- Creators can read their own ledger rows (for the Revenue page).
DROP POLICY IF EXISTS "Qualifying views creator read own" ON qualifying_views;
CREATE POLICY "Qualifying views creator read own" ON qualifying_views
  FOR SELECT USING (auth.uid() = creator_id);

DROP POLICY IF EXISTS "Payouts creator read own" ON payouts;
CREATE POLICY "Payouts creator read own" ON payouts
  FOR SELECT USING (auth.uid() = user_id);

-- Nudge PostgREST to reload its schema cache.
NOTIFY pgrst, 'reload schema';