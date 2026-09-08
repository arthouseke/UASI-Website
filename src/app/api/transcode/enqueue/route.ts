import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';

// Enqueue a transcode job for an uploaded film source.
// The video file is uploaded to Supabase Storage by the client first; this
// route validates auth/ownership and records a job for the transcoder worker.
//
// POST { film_id, preset? }
export async function POST(request: NextRequest) {
  const supabase = createServiceClient();

  // Session is required — resolve the caller via the anon token the client
  // sends. We use getUser() with the service client to identify the user.
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = userData.user.id;

  let body: { film_id?: number; preset?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }

  const filmId = Number(body.film_id);
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }
  // New pipeline uses quality presets instead of x265 speed presets
  const requestedPreset = ['premium', 'standard', 'compact'].includes(String(body.preset)) ? String(body.preset) : 'premium';

  // Ownership: admins may enqueue any film; creators only their own.
  const { data: film } = await (supabase.from('films') as any).select('creator_id').eq('id', filmId).single();
  if (!film) {
    return NextResponse.json({ error: 'film not found' }, { status: 404 });
  }
  const actor = await getServerActor(supabase, userId);
  const isAdmin = actorCan(actor, 'content.films');
  if (!isAdmin && film.creator_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Source URL: the client uploads to the `films` bucket or R2; resolve the RAF
  // upload path first so an existing film's live stream URL is never used to
  // re-encode from (that would make the worker pull the encoded ladder).
  const { data: src } = await (supabase.from('films') as any).select('source_url, video_url, movie_file_url').eq('id', filmId).single();
  const sourceUrl = src?.source_url || src?.movie_file_url || src?.video_url || null;
  if (!sourceUrl) {
    return NextResponse.json({ error: 'no source file on film' }, { status: 400 });
  }

  const { data: job, error: insErr } = await (supabase.from('transcode_jobs') as any)
    .insert({ film_id: filmId, status: 'queued', source_url: sourceUrl, requested_preset: requestedPreset, worker_id: null })
    .select('id, film_id, status')
    .single();
  if (insErr) {
    return NextResponse.json({ error: insErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, job });
}
