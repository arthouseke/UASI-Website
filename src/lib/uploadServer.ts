// Server-side helpers for the R2 direct multipart upload API.
// The browser uploads the source in ≤1GB parts straight to R2 (bypassing the
// Supabase Storage per-object cap, which is 1GB on the free plan) using
// presigned part URLs issued here.

import { S3Client } from '@aws-sdk/client-s3';
import { NextRequest } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { ALLOWED_VIDEO_EXTS, MAX_VIDEO_BYTES } from '@/lib/validateVideo';

export const MAX_PART_BYTES = 1024 * 1024 * 1024; // 1GB per part, S3 max 5GB

export function createR2ServerClient(): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

export function r2Bucket(): string {
  return process.env.R2_BUCKET || '';
}

export function r2PublicBase(): string {
  return (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
}

function extOf(name: string): string {
  return (name.split('.').pop() || '').toLowerCase();
}

export function sanitizeExt(filename: string): string {
  const ext = extOf(filename);
  return ALLOWED_VIDEO_EXTS.has(ext) ? ext : '';
}

export function sourceKey(filmId: number, ext: string): string {
  return `sources/${filmId}/source.${ext}`;
}

export function sourceUrl(filmId: number, ext: string): string {
  return `${r2PublicBase()}/${sourceKey(filmId, ext)}`;
}

// Resolve + authorize the caller (admin may upload for any film; creators only their own).
export interface UploadCallerOk {
  userId: string;
  isAdmin: boolean;
  filmId: number;
  filename: string;
  ext: string;
  size: number;
  body: Record<string, any>; // The full parsed request body
}
export type UploadCaller = UploadCallerOk | { error: Response };

export async function requireUploadCaller(request: NextRequest): Promise<UploadCaller> {
  const supabase = createServiceClient();

  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } }) };
  }
  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData?.user) {
    return { error: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } }) };
  }
  const userId = userData.user.id;

  let body: Record<string, any>;
  try {
    body = await request.json();
  } catch {
    return { error: new Response(JSON.stringify({ error: 'bad json' }), { status: 400, headers: { 'Content-Type': 'application/json' } }) };
  }

  const filmId = Number(body.film_id);
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return { error: new Response(JSON.stringify({ error: 'film_id required' }), { status: 400, headers: { 'Content-Type': 'application/json' } }) };
  }

  const { data: film } = await (supabase.from('films') as any).select('creator_id').eq('id', filmId).single();
  if (!film) {
    return { error: new Response(JSON.stringify({ error: 'film not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } }) };
  }
  // Admin may upload for any film (super_admin OR content.films permission).
  // Service-role client, so read the flags directly rather than the
  // auth.uid()-based RPC (auth.uid() is NULL under the service role).
  const { data: profile } = await (supabase.from('profiles') as any).select('super_admin').eq('id', userId).single();
  let isAdmin = profile?.super_admin === true;
  if (!isAdmin) {
    const { data: perms } = await (supabase.from('admin_permissions') as any)
      .select('permission_key')
      .eq('user_id', userId);
    isAdmin = (perms || []).some((p: any) => p.permission_key === 'content.films');
  }
  if (!isAdmin && film.creator_id !== userId) {
    return { error: new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } }) };
  }

  const ext = sanitizeExt(String(body.filename || ''));
  if (!ext) {
    return { error: new Response(JSON.stringify({ error: 'Unsupported container. Accepted: MP4, MOV, M4V.' }), { status: 400, headers: { 'Content-Type': 'application/json' } }) };
  }
  const size = Number(body.size);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_VIDEO_BYTES) {
    return { error: new Response(JSON.stringify({ error: 'Invalid file size (max 20GB).' }), { status: 400, headers: { 'Content-Type': 'application/json' } }) };
  }

  return { userId, isAdmin, filmId, filename: String(body.filename), ext, size, body };
}