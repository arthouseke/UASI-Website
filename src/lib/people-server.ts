import { createServiceClient } from '@/lib/supabase/server';
import { buildPersonCredits, type CreditFilm, type PersonCredits, type RawActingCredit, type RawCrewCredit } from '@/lib/peopleCredits';

/**
 * Reader for the public person page.
 *
 * Service-role reads bypass RLS, so the credit filter has to be re-applied here:
 * a credit only counts when its film is public *and* its release has opened.
 * A person page must never leak a draft, a scheduled film or a rejected upload.
 */

export interface PublicPerson {
  id: number;
  name: string;
  photoUrl: string | null;
  bio: string | null;
  knownForDepartment: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  alsoKnownAs: string[];
  homepage: string | null;
  imdbId: string | null;
}

interface PersonRow {
  id: number;
  name: string;
  photo_url: string | null;
  bio: string | null;
  known_for_department: string | null;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  also_known_as: string[] | null;
  homepage: string | null;
  imdb_id: string | null;
}

interface FilmJoin {
  id: number;
  title: string;
  year: number | string | null;
  poster_url: string | null;
  status: string | null;
  release_at: string | null;
}

interface CrewRow {
  role: string;
  films: FilmJoin | FilmJoin[] | null;
}

interface CastRow {
  character_name: string | null;
  billing_order: number | null;
  films: FilmJoin | FilmJoin[] | null;
}

function firstFilm(raw: FilmJoin | FilmJoin[] | null): FilmJoin | null {
  if (!raw) return null;
  return Array.isArray(raw) ? raw[0] || null : raw;
}

function isPublicFilm(film: FilmJoin | null): film is FilmJoin {
  if (!film) return false;
  if (film.status !== 'published' && film.status !== 'public') return false;
  if (!film.release_at) return true;
  const when = new Date(film.release_at).getTime();
  return Number.isFinite(when) ? when <= Date.now() : true;
}

function toCreditFilm(film: FilmJoin): CreditFilm {
  const year = film.year === null || film.year === undefined ? null : parseInt(String(film.year), 10) || null;
  return {
    id: film.id,
    title: film.title,
    year,
    poster_url: film.poster_url,
    status: film.status || 'published',
  };
}

export async function getPublicPerson(id: number): Promise<PublicPerson | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  try {
    const supabase = createServiceClient();
    const { data } = await supabase
      .from('people')
      .select('id, name, photo_url, bio, known_for_department, birthday, deathday, place_of_birth, also_known_as, homepage, imdb_id')
      .eq('id', id)
      .maybeSingle();
    const row = data as PersonRow | null;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      photoUrl: row.photo_url,
      bio: row.bio,
      knownForDepartment: row.known_for_department,
      birthday: row.birthday,
      deathday: row.deathday,
      placeOfBirth: row.place_of_birth,
      alsoKnownAs: row.also_known_as || [],
      homepage: row.homepage,
      imdbId: row.imdb_id,
    };
  } catch {
    return null;
  }
}

export async function getPublicPersonCredits(personId: number): Promise<PersonCredits> {
  const empty = buildPersonCredits([], []);
  if (!Number.isFinite(personId) || personId <= 0) return empty;
  try {
    const supabase = createServiceClient();
    const [crewResult, castResult] = await Promise.all([
      supabase
        .from('film_crew')
        .select('role, films(id,title,year,poster_url,status,release_at)')
        .eq('person_id', personId),
      supabase
        .from('film_cast')
        .select('character_name, billing_order, films(id,title,year,poster_url,status,release_at)')
        .eq('person_id', personId),
    ]);

    const crewRows: RawCrewCredit[] = [];
    for (const row of (crewResult.data || []) as CrewRow[]) {
      const film = firstFilm(row.films);
      if (!isPublicFilm(film)) continue;
      crewRows.push({ role: row.role, film: toCreditFilm(film) });
    }

    const castRows: RawActingCredit[] = [];
    for (const row of (castResult.data || []) as CastRow[]) {
      const film = firstFilm(row.films);
      if (!isPublicFilm(film)) continue;
      castRows.push({
        character_name: row.character_name || '',
        billing_order: row.billing_order ?? 0,
        film: toCreditFilm(film),
      });
    }

    return buildPersonCredits(crewRows, castRows);
  } catch {
    return empty;
  }
}
