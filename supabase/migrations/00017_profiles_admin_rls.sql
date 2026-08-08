-- Admin RLS on profiles. Previously only "own profile" policies existed, so the
-- admin's anon-key browser client could not list other users in the Creators tab
-- or persist role changes (e.g. approving a creator application). Own-profile
-- policies remain in place for regular users.

DROP POLICY IF EXISTS "Profiles admin all" ON profiles;
CREATE POLICY "Profiles admin all" ON profiles
  FOR ALL USING (is_admin());