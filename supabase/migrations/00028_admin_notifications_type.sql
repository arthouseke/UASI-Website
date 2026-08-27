-- Add a type so the admin panel can distinguish actionable "manual review"
-- notifications from informational "auto downgraded" ones.
ALTER TABLE admin_notifications
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'info';
