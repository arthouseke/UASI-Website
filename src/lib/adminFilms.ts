import { createClient } from '@/lib/supabase/client';

// Lightweight film row for the admin console. The catalog is ~290 rows; the
// full FILM_QUERY (crew + cast + people joins) is ~1.7 MB and is only needed by
// the edit wizard, so list screens use this projection instead.
export interface AdminFilmRow {
  id: number;
  title: string;
  year: string;
  director: string;
  status: string;
  visibility: string | null;
  arthouse: boolean;
  isDebut: boolean;
  originCountry: string;
  movement: string;
  genres: string[];
  runtime: number | null;
  tagline: string;
  portrait: string;
  hero: string;
  slug: string | null;
  publishedAt: string | null;
  /** NULL means "already released". A future value is scheduled and invisible. */
  releaseAt: string | null;
  createdAt: string;
  updatedAt: string;
  needsAttentionAt: string | null;
  needsAttentionReason: string | null;
  hasVideo: boolean;
}

const LIST_COLUMNS = [
  'id', 'title', 'year', 'status', 'visibility', 'arthouse', 'is_debut',
  'origin_country', 'genres', 'runtime', 'tagline', 'poster_url', 'hero_url', 'movement',
  'published_at', 'created_at', 'updated_at', 'needs_attention_at',
  'needs_attention_reason', 'slug', 'video_url', 'movie_file_url', 'release_at',
].join(',');

let cache: AdminFilmRow[] | null = null;
let inflight: Promise<AdminFilmRow[]> | null = null;

export function invalidateAdminFilms() {
  cache = null;
  inflight = null;
}

export async function getAdminFilmList(): Promise<AdminFilmRow[]> {
  if (cache) return cache;
  if (inflight) return inflight;

  inflight = (async () => {
    const supabase = createClient();
    const [filmsRes, crewRes] = await Promise.all([
      supabase.from('films').select(LIST_COLUMNS).order('id', { ascending: false }),
      supabase.from('film_crew').select('film_id,role,people(name)').eq('role', 'Director'),
    ]);

    const directors = new Map<number, string>();
    for (const row of (crewRes.data || []) as { film_id: number; people: { name: string } | null }[]) {
      const name = row.people?.name;
      if (!name) continue;
      directors.set(row.film_id, directors.has(row.film_id) ? `${directors.get(row.film_id)}, ${name}` : name);
    }

    const rows = ((filmsRes.data || []) as Record<string, unknown>[]).map((row) => ({
      id: Number(row.id),
      title: String(row.title || 'Untitled'),
      year: row.year == null ? '' : String(row.year),
      director: directors.get(Number(row.id)) || '',
      status: String(row.status || 'draft'),
      visibility: (row.visibility as string | null) ?? null,
      arthouse: row.arthouse === true,
      isDebut: row.is_debut === true,
      originCountry: String(row.origin_country || ''),
      movement: String(row.movement || ''),
      genres: Array.isArray(row.genres) ? (row.genres as string[]) : [],
      runtime: row.runtime == null ? null : Number(row.runtime),
      tagline: String(row.tagline || ''),
      portrait: String(row.poster_url || ''),
      hero: String(row.hero_url || ''),
      slug: (row.slug as string | null) ?? null,
      publishedAt: (row.published_at as string | null) ?? null,
      releaseAt: (row.release_at as string | null) ?? null,
      createdAt: String(row.created_at || ''),
      updatedAt: String(row.updated_at || row.created_at || ''),
      needsAttentionAt: (row.needs_attention_at as string | null) ?? null,
      needsAttentionReason: (row.needs_attention_reason as string | null) ?? null,
      hasVideo: Boolean(row.video_url || row.movie_file_url),
    }));

    cache = rows;
    inflight = null;
    return rows;
  })().catch((err) => {
    inflight = null;
    throw err;
  });

  return inflight;
}
