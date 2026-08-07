-- RLS policies so members can read their own billing/payout records.
-- Webhook writes to these tables are performed via the service-role client,
-- which bypasses RLS, so no INSERT/UPDATE policies are needed here.

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rentals ENABLE ROW LEVEL SECURITY;
ALTER TABLE payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Subscriptions select own" ON subscriptions;
CREATE POLICY "Subscriptions select own" ON subscriptions
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Rentals select own" ON rentals;
CREATE POLICY "Rentals select own" ON rentals
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Payouts select own" ON payouts;
CREATE POLICY "Payouts select own" ON payouts
  FOR SELECT USING (auth.uid() = user_id);
