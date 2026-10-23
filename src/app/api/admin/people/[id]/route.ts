import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { buildPersonCredits, spotlightFilmIds, spotlightRole, type CreditFilm, type RawActingCredit, type RawCrewCredit } from '@/lib/peopleCredits';

async function requirePeopleAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: isSuper }, { data: canManage }] = await Promise.all([
    supabase.rpc('is_super_admin'),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase.rpc as any)('has_admin_permission', { key: 'people.people' }),
  ]);
  return isSuper || canManage ? user : null;
}

function normalizeFilm(raw: unknown): CreditFilm | null {
  const film = Array.isArray(raw) ? raw[0] : raw;
  if (!film || typeof film !== 'object') return null;
  const row = film as Record<string, unknown>;
  const id = Number(row.id);
  if (!Number.isInteger(id)) return null;
  return {
    id,
    title: String(row.title || 'Untitled'),
    year: row.year == null ? null : Number(row.year),
    poster_url: row.poster_url ? String(row.poster_url) : null,
    status: String(row.status || 'draft'),
  };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePeopleAdmin();
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Invalid person id' }, { status: 400 });
  }

  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const people = service.from('people') as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const crewTable = service.from('film_crew') as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const castTable = service.from('film_cast') as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sectionsTable = service.from('editorial_sections') as any;

  const [{ data: person, error: personError }, crewResult, castResult, spotlightResult] = await Promise.all([
    people.select('*').eq('id', id).maybeSingle(),
    crewTable
      .select('role, films!film_crew_film_id_fkey(id,title,year,poster_url,status)')
      .eq('person_id', id),
    castTable
      .select('character_name, billing_order, films!film_cast_film_id_fkey(id,title,year,poster_url,status)')
      .eq('person_id', id),
    sectionsTable
      .select('id,title,placement,is_enabled,meta')
      .contains('meta', { person_id: id }),
  ]);

  if (personError) return NextResponse.json({ error: personError.message }, { status: 500 });
  if (!person) return NextResponse.json({ error: 'Person not found' }, { status: 404 });
  if (crewResult.error) return NextResponse.json({ error: crewResult.error.message }, { status: 500 });
  if (castResult.error) return NextResponse.json({ error: castResult.error.message }, { status: 500 });

  const crew: RawCrewCredit[] = [];
  for (const row of crewResult.data || []) {
    const film = normalizeFilm(row.films);
    if (film) crew.push({ role: String(row.role || ''), film });
  }
  const cast: RawActingCredit[] = [];
  for (const row of castResult.data || []) {
    const film = normalizeFilm(row.films);
    if (film) cast.push({
      character_name: String(row.character_name || ''),
      billing_order: Number(row.billing_order) || 0,
      film,
    });
  }

  const credits = buildPersonCredits(crew, cast);
  const spotlight = (spotlightResult.data || []).map((section: Record<string, unknown>) => {
    const meta = (section.meta || {}) as Record<string, unknown>;
    return {
      id: Number(section.id),
      title: String(section.title || 'Untitled row'),
      placement: String(section.placement || 'home'),
      enabled: section.is_enabled !== false,
      role_override: typeof meta.role === 'string' && meta.role.trim() ? meta.role.trim() : null,
      film_override_count: Array.isArray(meta.film_ids) ? meta.film_ids.length : 0,
    };
  });

  return NextResponse.json({
    person,
    credits,
    spotlight,
    defaults: {
      role: spotlightRole(credits, person.known_for_department),
      location: person.place_of_birth || '',
      film_ids: spotlightFilmIds(credits),
    },
  });
}
