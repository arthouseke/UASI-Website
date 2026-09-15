-- Creator onboarding state (docs/arthouse-creator-onboarding-spec.md).
-- The bridge between "clicked Join as a Creator" (-> /create) and landing in
-- Studio for the first time.
--
-- Three columns on profiles:
--   onboarding_status          'unstarted' | 'active' | 'complete' (default 'unstarted')
--   onboarding_completed_at     set once the flow actually finishes
--   agreement_version           the Creator Agreement version accepted (NULL until the
--                               finalized document exists and is signed)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_status TEXT NOT NULL DEFAULT 'unstarted';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS agreement_version TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_onboarding_status_check'
  ) THEN
    ALTER TABLE profiles
      ADD CONSTRAINT profiles_onboarding_status_check
      CHECK (onboarding_status IN ('unstarted', 'active', 'complete'));
  END IF;
END $$;

COMMENT ON COLUMN profiles.onboarding_status IS
  'Creator onboarding lifecycle. Never flips to complete except through the service-role path, after required setup (payout + finalized agreement acceptance) is confirmed.';