-- Admin 2FA recovery codes.
--
-- TOTP factors live in Supabase Auth (auth.mfa_factors). Supabase does not issue
-- recovery codes, so each admin gets a single-use code set here. Codes are stored
-- only as salted SHA-256 hashes (src/lib/adminPin.ts) and are written/read by the
-- service role exclusively. A recovery code never mints an AAL2 token: using one
-- deletes the verified factors so the admin can sign in and enrol again.
CREATE TABLE IF NOT EXISTS admin_mfa_recovery_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  batch_id UUID NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admin_mfa_recovery_codes_user_idx
  ON admin_mfa_recovery_codes (user_id, used_at);

ALTER TABLE admin_mfa_recovery_codes ENABLE ROW LEVEL SECURITY;

-- Service-role only: no anon/authenticated policies, and strip table grants.
REVOKE ALL ON admin_mfa_recovery_codes FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';
