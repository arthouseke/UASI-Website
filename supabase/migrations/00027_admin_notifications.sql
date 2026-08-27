-- Create admin_notifications table
CREATE TABLE IF NOT EXISTS admin_notifications (
  id BIGSERIAL PRIMARY KEY,
  message TEXT NOT NULL,
  film_id INTEGER REFERENCES films(id) ON DELETE CASCADE,
  creator_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for querying unread
CREATE INDEX IF NOT EXISTS idx_admin_notifications_unread ON admin_notifications(is_read) WHERE NOT is_read;

-- RLS
ALTER TABLE admin_notifications ENABLE ROW LEVEL SECURITY;

-- Allow service role full access
CREATE POLICY "Admin notifications service only" ON admin_notifications
  FOR ALL USING (auth.uid() IS NULL) WITH CHECK (auth.uid() IS NULL);

-- Allow admins to read/update
CREATE POLICY "Admin notifications admin access" ON admin_notifications
  FOR ALL USING (is_admin()) WITH CHECK (is_admin());
