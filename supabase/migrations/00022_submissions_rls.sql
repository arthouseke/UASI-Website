-- RLS policies for submissions. The table was created with RLS enabled but no
-- policies, so every anon-key insert/select (including the creator upload
-- wizard's submission record) was denied. Creators can manage their own
-- submissions; admins can manage all.

DROP POLICY IF EXISTS "Submissions select own" ON submissions;
CREATE POLICY "Submissions select own" ON submissions
  FOR SELECT USING (auth.uid() = submitter_id);

DROP POLICY IF EXISTS "Submissions insert own" ON submissions;
CREATE POLICY "Submissions insert own" ON submissions
  FOR INSERT WITH CHECK (auth.uid() = submitter_id);

DROP POLICY IF EXISTS "Submissions admin all" ON submissions;
CREATE POLICY "Submissions admin all" ON submissions
  FOR ALL USING (is_admin());
