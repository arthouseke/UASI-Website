-- Create watch_history table with RLS

CREATE TABLE IF NOT EXISTS watch_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  film_id INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
  progress INTEGER DEFAULT 0,
  watched_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE watch_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Watch history select own" ON watch_history;
CREATE POLICY "Watch history select own" ON watch_history
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Watch history insert own" ON watch_history;
CREATE POLICY "Watch history insert own" ON watch_history
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Watch history update own" ON watch_history;
CREATE POLICY "Watch history update own" ON watch_history
  FOR UPDATE USING (auth.uid() = user_id);
