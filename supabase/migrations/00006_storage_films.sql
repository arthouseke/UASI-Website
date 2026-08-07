-- Create storage bucket for films
INSERT INTO storage.buckets (id, name, public)
SELECT 'films', 'films', true
WHERE NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'films');

-- Storage RLS policies for films
DROP POLICY IF EXISTS "Film public read" ON storage.objects;
DROP POLICY IF EXISTS "Film creator upload" ON storage.objects;
DROP POLICY IF EXISTS "Film creator update" ON storage.objects;

CREATE POLICY "Film public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'films');

CREATE POLICY "Film creator upload" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'films' AND auth.role() = 'authenticated'
  );

CREATE POLICY "Film creator update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'films' AND auth.role() = 'authenticated'
  );

-- Add video_url column to films table
ALTER TABLE films ADD COLUMN IF NOT EXISTS video_url TEXT;
