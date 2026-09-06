-- 00035_studio_settings.sql
-- Studio Settings page (§7 of arthouse-studio-full-spec.md).
-- Adds the creator payout/notification fields the designed Settings page needs:
--   * bank transfer details (payout_method is 'mpesa' | 'bank')
--   * KRA PIN (field exists; the actual withholding policy is still open in
--     the decisions log — this column is storage only, no withholding logic)
--   * notification_prefs JSONB — per-category email/sms toggles
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS bank_name TEXT,
  ADD COLUMN IF NOT EXISTS bank_account_name TEXT,
  ADD COLUMN IF NOT EXISTS bank_account_number TEXT,
  ADD COLUMN IF NOT EXISTS kra_pin TEXT,
  ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{}';

-- Nudge PostgREST to reload its schema cache.
NOTIFY pgrst, 'reload schema';