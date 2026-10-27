import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';

// GET /api/films/detail?film_id=N
// Full row + cast + crew + latest transcode job for one film, used to seed the
// upload wizard in edit mode. Built for admins (any film) and creators (their
// own films only) through the same anon-key / bearer-token flow the rest of the
// API uses, so rows an RLS policy hides from the client are still reachable.
export async function GET(request: NextRequest) {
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

  const filmId = Number(request.nextUrl.searchParams.get('film_id'));
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }

  const { data: film } = await (supabase.from('films') as any).select('*').eq('id', filmId).single();
  if (!film) {
    return NextResponse.json({ error: 'film not found' }, { status: 404 });
  }

  const actor = await getServerActor(supabase, userId);
  const isAdmin = actorCan(actor, 'content.films');
  if (!isAdmin && film.creator_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [{ data: castRows }, { data: crewRows }, { data: job }] = await Promise.all([
    (supabase.from('film_cast') as any)
      .select('person_id, character_name, billing_order, people(id, name)')
      .eq('film_id', filmId)
      .order('billing_order'),
    (supabase.from('film_crew') as any)
      .select('person_id, role, people(id, name)')
      .eq('film_id', filmId)
      .order('id'),
    (supabase.from('transcode_jobs') as any)
      .select('id, status, error, preset, stage, stage_label, stage_pct, total_pct, created_at')
      .eq('film_id', filmId)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const cast = (castRows || []).map((c: any) => ({
    person_id: c.person_id ?? c.people?.id ?? null,
    name: c.people?.name || '',
    character_name: c.character_name || '',
    billing_order: Number(c.billing_order) || 0,
  }));
  const crew = (crewRows || []).map((c: any) => ({
    person_id: c.person_id ?? c.people?.id ?? null,
    name: c.people?.name || '',
    role: c.role || '',
  }));

  return NextResponse.json({ film, cast, crew, job });
}