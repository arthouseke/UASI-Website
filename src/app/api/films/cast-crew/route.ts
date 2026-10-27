import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';
import { z } from 'zod';

const castCrewSchema = z.object({
  film_id: z.coerce.number().int().positive(),
  cast: z.array(z.object({
    person_id: z.coerce.number().int().positive().optional(),
    name: z.string().trim().min(1).max(200),
    character_name: z.string().trim().max(200).optional().default(''),
    billing_order: z.coerce.number().int().min(0).max(9999).optional().default(0),
  })).max(1000).optional().default([]),
  crew: z.array(z.object({
    person_id: z.coerce.number().int().positive().optional(),
    name: z.string().trim().min(1).max(200),
    role: z.string().trim().min(1).max(200),
  })).max(1000).optional().default([]),
});

const nameKey = (name: string) => name.trim().toLowerCase();

// POST /api/films/cast-crew
// Replaces the cast + crew for a film draft.
// Body: { film_id, cast: [{ person_id?, name, character_name, billing_order }],
//         crew: [{ person_id?, name, role }] }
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

  // Blank rows are normal while the editor is open — drop them instead of
  // failing the whole save (one empty row used to discard every valid row).
  if (raw && typeof raw === 'object') {
    const body = raw as Record<string, unknown>;
    if (Array.isArray(body.cast)) {
      body.cast = body.cast.filter((row) => row && typeof row === 'object' && String((row as Record<string, unknown>).name || '').trim());
    }
    if (Array.isArray(body.crew)) {
      body.crew = body.crew.filter((row) => {
        if (!row || typeof row !== 'object') return false;
        const c = row as Record<string, unknown>;
        return String(c.name || '').trim() && String(c.role || '').trim();
      });
    }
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

  // 1) resolve people ids. A picked person id wins; otherwise match an existing
  // person by name (case-insensitive) or create one.
  const byName = new Map<string, number>();
  const unresolved = new Set<string>();
  const resolveByName = async (name: string): Promise<number | null> => {
    const key = nameKey(name);
    if (byName.has(key)) return byName.get(key) ?? null;

    const { data: existing } = await (supabase.from('people') as any)
      .select('id, name')
      .ilike('name', name.trim())
      .limit(1)
      .maybeSingle();
    if (existing?.id) {
      byName.set(key, Number(existing.id));
      return Number(existing.id);
    }

    const { data: ins, error: insErr } = await (supabase.from('people') as any)
      .insert({ name: name.trim() })
      .select('id, name')
      .single();
    if (ins?.id && !insErr) {
      byName.set(key, Number(ins.id));
      return Number(ins.id);
    }

    // Unique-name race: another request inserted the same person between the
    // lookup and the insert.
    const { data: again } = await (supabase.from('people') as any)
      .select('id')
      .ilike('name', name.trim())
      .limit(1)
      .maybeSingle();
    if (again?.id) {
      byName.set(key, Number(again.id));
      return Number(again.id);
    }
    unresolved.add(name.trim());
    return null;
  };

  const castPeople = await Promise.all(cast.map(async (c) => {
    const personId = c.person_id ?? await resolveByName(c.name);
    return { row: c, personId };
  }));
  const crewPeople = await Promise.all(crew.map(async (c) => {
    const personId = c.person_id ?? await resolveByName(c.name);
    return { row: c, personId };
  }));

  if (unresolved.size > 0) {
    return NextResponse.json(
      { error: `Could not save ${Array.from(unresolved).join(', ')}. Check the name and try again.` },
      { status: 400 },
    );
  }

  // 2) rebuild cast + crew
  const castRows = castPeople
    .filter(({ personId }) => personId != null)
    .map(({ row, personId }, index) => ({
      film_id: filmId,
      person_id: personId,
      character_name: String(row.character_name || '').trim(),
      billing_order: Number.isFinite(Number(row.billing_order)) ? Number(row.billing_order) : index,
    }));
  const crewRows = crewPeople
    .filter(({ personId }) => personId != null)
    .map(({ row, personId }) => ({
      film_id: filmId,
      person_id: personId,
      role: String(row.role || '').trim(),
    }));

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
