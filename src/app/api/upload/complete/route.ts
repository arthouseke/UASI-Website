import { NextRequest, NextResponse } from 'next/server';
import { CompleteMultipartUploadCommand } from '@aws-sdk/client-s3';
import {
  createR2ServerClient, r2Bucket, sourceKey, sourceUrl, requireUploadCaller,
} from '@/lib/uploadServer';
import { createServiceClient } from '@/lib/supabase/server';

// POST { film_id, filename, size, uploadId, parts: [{ part, etag }] }
// Completes the R2 multipart upload and points films.movie_file_url at the
// resulting object so the transcode worker can pull it as its source.
export async function POST(request: NextRequest) {
  const caller = await requireUploadCaller(request);
  if ('error' in caller) return caller.error;

  let body: { uploadId?: string; parts?: { part: number; etag: string }[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }
  const uploadId = String(body.uploadId || '');
  const parts = Array.isArray(body.parts) ? body.parts : [];
  if (!uploadId || parts.length === 0) {
    return NextResponse.json({ error: 'uploadId and parts required' }, { status: 400 });
  }

  const { filmId, ext } = caller;
  const key = sourceKey(filmId, ext);

  const r2 = createR2ServerClient();
  try {
    await r2.send(new CompleteMultipartUploadCommand({
      Bucket: r2Bucket(),
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: parts.map(p => ({ PartNumber: p.part, ETag: p.etag })) },
    }));
  } catch (err) {
    return NextResponse.json({ error: `CompleteMultipartUpload failed: ${err instanceof Error ? err.message : 'unknown'}` }, { status: 500 });
  }

  const url = sourceUrl(filmId, ext);
  const supabase = createServiceClient();
  const { error } = await (supabase.from('films') as any)
    .update({ movie_file_url: url, source_url: url })
    .eq('id', filmId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true, key, url });
}