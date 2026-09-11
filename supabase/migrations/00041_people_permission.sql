-- People (cast/crew) editor permission: move the people table's admin access from
-- content.films to a dedicated people.people key (admin IA).
DROP POLICY IF EXISTS "People admin all" ON people;
CREATE POLICY "People admin all" ON people
  FOR ALL USING (has_admin_permission('people.people'));
