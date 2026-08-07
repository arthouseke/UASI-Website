-- Admin RLS policies for films + people tables (previously only creator-owned
-- policies existed, so the admin's anon-key client could not edit seeded catalog
-- films whose creator_id is null, and uploaded films were only editable by the
-- original uploader).

DROP POLICY IF EXISTS "Films admin all" ON films;
CREATE POLICY "Films admin all" ON films
  FOR ALL USING (is_admin());

DROP POLICY IF EXISTS "Film crew admin all" ON film_crew;
CREATE POLICY "Film crew admin all" ON film_crew
  FOR ALL USING (is_admin());

DROP POLICY IF EXISTS "Film cast admin all" ON film_cast;
CREATE POLICY "Film cast admin all" ON film_cast
  FOR ALL USING (is_admin());

DROP POLICY IF EXISTS "People admin all" ON people;
CREATE POLICY "People admin all" ON people
  FOR ALL USING (is_admin());

-- Storage bucket for film poster/hero images
INSERT INTO storage.buckets (id, name, public)
SELECT 'film-images', 'film-images', true
WHERE NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'film-images');

DROP POLICY IF EXISTS "Film image public read" ON storage.objects;
DROP POLICY IF EXISTS "Film image upload" ON storage.objects;
DROP POLICY IF EXISTS "Film image update" ON storage.objects;

CREATE POLICY "Film image public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'film-images');

CREATE POLICY "Film image upload" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'film-images' AND auth.role() = 'authenticated'
  );

CREATE POLICY "Film image update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'film-images' AND auth.role() = 'authenticated'
  );
