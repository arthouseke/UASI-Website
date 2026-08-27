import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';

// GET /api/transcode/status?film_id=N
// Returns the latest transcode job, the probed assets (source + ladder rungs),
// and the film's wire metadata so upload screens can render a live progress
// panel. Caller must be the film's creator or an admin.
export async function GET(request: NextRequest) {
  const supabase = createServiceClient();

  const filmId = Number(new URL(request.url).searchParams.get('film_id'));
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }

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

  const { data: film, error: filmErr } = await (supabase.from('films') as any)
    .select('id, title, creator_id, metadata, video_url, movie_file_url, runtime, resolution, audio, status, poster_url')
    .eq('id', filmId)
    .single();
  if (filmErr || !film) {
    return NextResponse.json({ error: 'film not found' }, { status: 404 });
  }
  const { data: profile } = await (supabase.from('profiles') as any).select('is_admin').eq('id', userId).single();
  const isAdmin = profile?.is_admin === true;
  if (!isAdmin && film.creator_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { data: jobs } = await (supabase.from('transcode_jobs') as any)
    .select('*')
    .eq('film_id', filmId)
    .order('id', { ascending: false })
    .limit(1);
  const { data: assets } = await (supabase.from('film_assets') as any)
    .select('*')
    .eq('film_id', filmId)
    .order('id');

  const source = assets?.find((a: any) => a.kind === 'source') || null;
  const rungs = assets?.filter((a: any) => a.kind === 'rung') || [];
  const masters = assets?.filter((a: any) => a.kind === 'master') || [];

  return NextResponse.json({
    job: jobs?.[0] || null,
    source,
    rungs,
    masters,
    film: {
      id: film.id,
      title: film.title,
      video_url: film.video_url,
      movie_file_url: film.movie_file_url,
      runtime: film.runtime,
      resolution: film.resolution,
      audio: film.audio,
      status: film.status,
      metadata: film.metadata || {},
    },
  });
}