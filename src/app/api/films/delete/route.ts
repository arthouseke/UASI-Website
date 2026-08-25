import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';

// DELETE /api/films/delete
// POST { film_id: number }
// Deletes a film and all its associated data (transcode jobs, assets, submissions).
// Only the creator or an admin can delete a film.
export async function POST(request: NextRequest) {
  const supabase = createServiceClient();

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

  let body: { film_id?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }

  const filmId = Number(body.film_id);
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }

  // Check permissions: creator or admin
  const { data: film } = await (supabase.from('films') as any)
    .select('creator_id')
    .eq('id', filmId)
    .single();
  if (!film) {
    return NextResponse.json({ error: 'Film not found' }, { status: 404 });
  }

  const { data: profile } = await (supabase.from('profiles') as any)
    .select('role')
    .eq('id', userId)
    .single();
  const isAdmin = profile?.role === 'admin';

  if (!isAdmin && film.creator_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Delete associated data first (cascading deletes may handle some, but be explicit)
  await (supabase.from('transcode_jobs') as any).delete().eq('film_id', filmId);
  await (supabase.from('film_assets') as any).delete().eq('film_id', filmId);
  await (supabase.from('submissions') as any).delete().eq('film_id', filmId);
  await (supabase.from('cast_crew') as any).delete().eq('film_id', filmId);
  await (supabase.from('watch_history') as any).delete().eq('film_id', filmId);
  await (supabase.from('watchlist') as any).delete().eq('film_id', filmId);

  // Finally delete the film itself
  const { error: deleteError } = await (supabase.from('films') as any)
    .delete()
    .eq('id', filmId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  // Clear the film cache
  try {
    (await import('@/lib/films')).clearCache();
  } catch {
    // noop
  }

  return NextResponse.json({ ok: true });
}
