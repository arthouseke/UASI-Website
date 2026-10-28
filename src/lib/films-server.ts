import { createServiceClient } from '@/lib/supabase/server';

export interface FilmMeta {
  id: number;
  title: string;
  synopsis: string | null;
  heroUrl: string | null;
  posterUrl: string | null;
  director: string;
  genres: string[];
  year: string;
  publishedAt: string | null;
  updatedAt: string | null;
  /** Delivery manifest (HLS) — read server-side for real per-film specs. */
  videoUrl: string | null;
}

interface CrewJoin {
  role: string;
  people: { name: string } | null;
}

interface FilmMetaRow {
  id: number;
  title: string;
  synopsis: string | null;
  hero_url: string | null;
  poster_url: string | null;
  genres: string[] | null;
  year: string;
  published_at: string | null;
  updated_at: string | null;
  video_url: string | null;
  film_crew?: CrewJoin[] | null;
}

const META_SELECT =
  'id,title,synopsis,hero_url,poster_url,genres,year,published_at,updated_at,video_url,film_crew(role,people(name))';

function toFilmMeta(row: FilmMetaRow): FilmMeta {
  const director = (row.film_crew || [])
    .filter((c) => c.role === 'Director')
    .map((c) => c.people?.name)
    .filter(Boolean)
    .join(', ');
  return {
    id: row.id,
    title: row.title,
    synopsis: row.synopsis,
    heroUrl: row.hero_url,
    posterUrl: row.poster_url,
    director,
    genres: row.genres || [],
    year: row.year,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    videoUrl: row.video_url,
  };
}

// Server-role reads bypass RLS, so they must re-apply the release_at gate
// themselves: a scheduled film is published-with-a-future-release_at and only
// becomes publicly reachable once the time passes.
const releaseGate = () => `and(status.in.(published,public),or(release_at.is.null,release_at.lte.${new Date().toISOString()}))`;

export async function getFilmMetaById(id: number): Promise<FilmMeta | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  try {
    const supabase = createServiceClient();
    const { data } = (await supabase
      .from('films')
      .select(META_SELECT)
      .eq('id', id)
      .or(releaseGate())
      .single()) as unknown as { data: FilmMetaRow | null };
    return data ? toFilmMeta(data) : null;
  } catch {
    return null;
  }
}

export async function getPublishedFilmMeta(): Promise<FilmMeta[]> {
  try {
    const supabase = createServiceClient();
    const { data } = (await supabase
      .from('films')
      .select(META_SELECT)
      .or(releaseGate())
      .order('id')) as unknown as { data: FilmMetaRow[] | null };
    return (data || []).map(toFilmMeta);
  } catch {
    return [];
  }
}