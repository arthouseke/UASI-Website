import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';
import { z } from 'zod';

const castCrewSchema = z.object({
  film_id: z.coerce.number().int().positive(),
  cast: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    character_name: z.string().trim().max(200).optional().default(''),
    billing_order: z.coerce.number().int().min(0).max(9999).optional().default(0),
  })).max(1000).optional().default([]),
  crew: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    role: z.string().trim().min(1).max(200),
  })).max(1000).optional().default([]),
});

// POST /api/films/cast-crew
// Replaces the cast + crew for a film draft.
// Body: { film_id, cast: [{ name, character_name, billing_order }],
//         crew: [{ name, role }] }
// People rows are upserted by name (people table has no client-side INSERT
// policy, so this runs as the service role). Cast/crew rows are rebuilt from
// the resolved person ids.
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

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }

  const parsed = castCrewSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid request' }, { status: 400 });
  }
  const { film_id: filmId, cast, crew } = parsed.data;

  // Ownership: admins may edit any film; creators only their own.
  const { data: film } = await (supabase.from('films') as any).select('creator_id').eq('id', filmId).single();
  if (!film) {
    return NextResponse.json({ error: 'film not found' }, { status: 404 });
  }
  const actor = await getServerActor(supabase, userId);
  const isAdmin = actorCan(actor, 'content.films');
  if (!isAdmin && film.creator_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // 1) resolve people ids (upsert by name)
  const names = [...new Set([
    ...cast.map((c: any) => String(c.name || '').trim()).filter(Boolean),
    ...crew.map((c: any) => String(c.name || '').trim()).filter(Boolean),
  ])];
  const personIds = new Map<string, number>();
  for (const name of names) {
    const { data: existing } = await (supabase.from('people') as any).select('id').ilike('name', name).limit(1).maybeSingle();
    if (existing) {
      personIds.set(existing.name, existing.id);
      continue;
    }
    // unique name constraint — retry on race
    try {
      const { data: ins, error: insErr } = await (supabase.from('people') as any).insert({ name }).select('id, name').single();
      if (ins && !insErr) personIds.set(ins.name, ins.id);
    } catch { /* fall through */ }
    if (!personIds.has(name)) {
      const { data: re } = await (supabase.from('people') as any).select('id').ilike('name', name).limit(1).maybeSingle();
      if (re) personIds.set(re.name, re.id);
    }
  }

  if (personIds.size === 0) {
    return NextResponse.json({ error: 'no people to save' }, { status: 400 });
  }

  // 2) rebuild cast + crew
  const castRows = cast
    .map((c: any) => ({
      film_id: filmId,
      person_id: personIds.get(String(c.name || '').trim()),
      character_name: String(c.character_name || '').trim() || '',
      billing_order: Number.isFinite(Number(c.billing_order)) ? Number(c.billing_order) : 0,
    }))
    .filter((r: any) => r.person_id);
  const crewRows = crew
    .map((c: any) => ({
      film_id: filmId,
      person_id: personIds.get(String(c.name || '').trim()),
      role: String(c.role || '').trim(),
    }))
    .filter((r: any) => r.person_id && r.role);

  const del = await (supabase.from('film_cast') as any).delete().eq('film_id', filmId);
  if (del.error) return NextResponse.json({ error: del.error.message }, { status: 500 });
  if (castRows.length) {
    const ci = await (supabase.from('film_cast') as any).insert(castRows);
    if (ci.error) return NextResponse.json({ error: ci.error.message }, { status: 500 });
  }

  const delC = await (supabase.from('film_crew') as any).delete().eq('film_id', filmId);
  if (delC.error) return NextResponse.json({ error: delC.error.message }, { status: 500 });
  if (crewRows.length) {
    const cr = await (supabase.from('film_crew') as any).insert(crewRows);
    if (cr.error) return NextResponse.json({ error: cr.error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, cast: castRows.length, crew: crewRows.length });
}