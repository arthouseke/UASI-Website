import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * GET /api/watch-history            → { history: [{ film_id, progress, position_seconds, watched_at }] }
 * GET /api/watch-history?film_id=42 → { entry: { film_id, progress, position_seconds, watched_at } | null }
 *
 * Read-only on purpose. The only writer of `watch_history` is
 * POST /api/studio/playback, which resolves the member from the session cookie
 * and calls the service-role `record_watch_progress` RPC (00050) with the
 * server-computed completion. A client-side writer here would have to trust a
 * percentage the viewer's own browser made up.
 */

/** Clamp so a caller cannot ask for the whole table. */
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function parseLimit(value: string | null): number {
  const n = parseInt(value || '', 10);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

const COLUMNS = 'film_id, progress, position_seconds, watched_at';

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ history: [], entry: null });
  }

  // Single-film read: what the watch page needs to resume a film.
  const filmParam = request.nextUrl.searchParams.get('film_id');
  if (filmParam) {
    const filmId = parseInt(filmParam, 10);
    if (!Number.isFinite(filmId) || filmId <= 0) {
      return NextResponse.json({ entry: null }, { status: 400 });
    }
    const { data } = await supabase
      .from('watch_history')
      .select(COLUMNS)
      .eq('user_id', user.id)
      .eq('film_id', filmId)
      .maybeSingle();
    return NextResponse.json({ entry: data ?? null });
  }

  // The Continue Watching rail needs 10; the taste row reads a deeper history
  // (up to 30) to weigh what the member returns to.
  const limit = parseLimit(request.nextUrl.searchParams.get('limit'));
  const { data } = await supabase
    .from('watch_history')
    .select(COLUMNS)
    .eq('user_id', user.id)
    .order('watched_at', { ascending: false })
    .limit(limit);
  return NextResponse.json({ history: data || [] });
}
