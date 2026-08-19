import { NextRequest, NextResponse } from 'next/server';
import { AbortMultipartUploadCommand } from '@aws-sdk/client-s3';
import {
  createR2ServerClient, r2Bucket, sourceKey, requireUploadCaller,
} from '@/lib/uploadServer';

// POST { film_id, filename, size, uploadId }
// Cancels an in-progress R2 multipart upload (client failure path cleanup).
export async function POST(request: NextRequest) {
  const caller = await requireUploadCaller(request);
  if ('error' in caller) return caller.error;

  let body: { uploadId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }
  const uploadId = String(body.uploadId || '');
  if (!uploadId) {
    return NextResponse.json({ error: 'uploadId required' }, { status: 400 });
  }

  const { filmId, ext } = caller;
  try {
    await createR2ServerClient().send(new AbortMultipartUploadCommand({
      Bucket: r2Bucket(),
      Key: sourceKey(filmId, ext),
      UploadId: uploadId,
    }));
  } catch {
    // already aborted — treat as success
  }
  return NextResponse.json({ ok: true });
}