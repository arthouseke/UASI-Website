-- Add ranked-list flag to collections
ALTER TABLE collections ADD COLUMN IF NOT EXISTS is_ranked BOOLEAN DEFAULT FALSE;

-- Create storage bucket for collection cover images
INSERT INTO storage.buckets (id, name, public)
SELECT 'collections', 'collections', true
WHERE NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'collections');

-- Storage RLS policies for collections bucket
DROP POLICY IF EXISTS "Collection image public read" ON storage.objects;
DROP POLICY IF EXISTS "Collection image upload" ON storage.objects;
DROP POLICY IF EXISTS "Collection image update" ON storage.objects;

CREATE POLICY "Collection image public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'collections');

CREATE POLICY "Collection image upload" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'collections' AND auth.role() = 'authenticated'
  );

CREATE POLICY "Collection image update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'collections' AND auth.role() = 'authenticated'
  );
