-- Create storage bucket for editorial article / newsletter images
INSERT INTO storage.buckets (id, name, public)
SELECT 'articles', 'articles', true
WHERE NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'articles');

-- Storage RLS policies for articles bucket
DROP POLICY IF EXISTS "Article image public read" ON storage.objects;
DROP POLICY IF EXISTS "Article image upload" ON storage.objects;
DROP POLICY IF EXISTS "Article image update" ON storage.objects;

CREATE POLICY "Article image public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'articles');

CREATE POLICY "Article image upload" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'articles' AND auth.role() = 'authenticated'
  );

CREATE POLICY "Article image update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'articles' AND auth.role() = 'authenticated'
  );
