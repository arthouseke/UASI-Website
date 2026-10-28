import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/** Clamp so a caller cannot ask for the whole table. */
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function parseLimit(value: string | null): number {
  const n = parseInt(value || '', 10);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ history: [] });
  }
  // The Continue Watching rail needs 10; the taste row reads a deeper history
  // (up to 30) to weigh what the member returns to.
  const limit = parseLimit(request.nextUrl.searchParams.get('limit'));
  const { data } = await (supabase as any)
    .from('watch_history')
    .select('film_id, progress, watched_at')
    .eq('user_id', user.id)
    .order('watched_at', { ascending: false })
    .limit(limit);
  return NextResponse.json({ history: data || [] });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { film_id, progress } = await request.json();
  if (!film_id) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }
  const { error } = await (supabase as any)
    .from('watch_history')
    .insert({ user_id: user.id, film_id, progress: progress || 0 });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
