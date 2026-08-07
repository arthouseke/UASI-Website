-- Sort mode for collections: 'ranked' | 'custom' | 'a-z' | 'year_new' | 'year_old'
ALTER TABLE collections ADD COLUMN IF NOT EXISTS sort_mode TEXT NOT NULL DEFAULT 'custom';

-- Admin write policies for collections (previously only public read existed,
-- so the admin's anon-key client was denied every write and saves silently reverted)
DROP POLICY IF EXISTS "Collections admin all" ON collections;
CREATE POLICY "Collections admin all" ON collections
  FOR ALL USING (is_admin());

DROP POLICY IF EXISTS "Film collections admin all" ON film_collections;
CREATE POLICY "Film collections admin all" ON film_collections
  FOR ALL USING (is_admin());
