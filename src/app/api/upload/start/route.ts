import { NextRequest, NextResponse } from 'next/server';
import { CreateMultipartUploadCommand, UploadPartCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  createR2ServerClient, r2Bucket, sourceKey, MAX_PART_BYTES, requireUploadCaller,
} from '@/lib/uploadServer';

// POST { film_id, filename, size }
// Creates an R2 multipart upload and returns presigned URLs for each part so the
// browser can PUT the source straight to R2 (Supabase Storage caps objects at 1GB on free).
export async function POST(request: NextRequest) {
  const caller = await requireUploadCaller(request);
  if ('error' in caller) return caller.error;

  const { filmId, filename, ext, size } = caller;
  const key = sourceKey(filmId, ext);
  const parts = Math.max(1, Math.ceil(size / MAX_PART_BYTES));

  const r2 = createR2ServerClient();
  const { UploadId } = await r2.send(new CreateMultipartUploadCommand({ Bucket: r2Bucket(), Key: key }));

  const partUrls: { part: number; url: string }[] = [];
  for (let i = 1; i <= parts; i++) {
    const url = await getSignedUrl(r2, new UploadPartCommand({ Bucket: r2Bucket(), Key: key, UploadId, PartNumber: i }), { expiresIn: 24 * 60 * 60 });
    partUrls.push({ part: i, url });
  }

  return NextResponse.json({ ok: true, uploadId: UploadId, key, filename, ext, size, partSize: MAX_PART_BYTES, parts: partUrls });
}