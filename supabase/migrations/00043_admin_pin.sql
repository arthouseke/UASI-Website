-- Per-admin step-up access PIN (admin profile). The Admin gate is no longer a
-- single shared env code — each admin owns their own gate PIN, changeable in
-- their profile and audited.
--   admin_pin_hash        salted + hashed PIN (NULL until set or lazily adopted)
--   admin_pin_updated_at  when it was last set/rotated
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS admin_pin_hash TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS admin_pin_updated_at TIMESTAMPTZ;