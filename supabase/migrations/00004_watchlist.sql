-- Create watchlist table with RLS

CREATE TABLE IF NOT EXISTS watchlist (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  film_id INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, film_id)
);

ALTER TABLE watchlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Watchlist select own" ON watchlist;
CREATE POLICY "Watchlist select own" ON watchlist
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Watchlist insert own" ON watchlist;
CREATE POLICY "Watchlist insert own" ON watchlist
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Watchlist delete own" ON watchlist;
CREATE POLICY "Watchlist delete own" ON watchlist
  FOR DELETE USING (auth.uid() = user_id);
