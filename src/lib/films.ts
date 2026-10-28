import { createClient } from '@/lib/supabase/client';
import { ALL_FILMS as FALLBACK } from '@/lib/allFilms';
import type { Film, FilmCrewMember, FilmCastMember } from '@/lib/allFilms';
import type { ExtraItem } from '@/lib/media';
import type { Database } from '@/lib/supabase/types';
import { crewRoleDepartment, crewRoleLabel, crewRoleOrder } from '@/lib/crewRoles';
import { buildPersonCredits, spotlightRole, type CreditFilm, type RawActingCredit, type RawCrewCredit } from '@/lib/peopleCredits';

type FilmRow = Database['public']['Tables']['films']['Row'];

interface FilmWithJoins extends FilmRow {
  film_crew: { person_id: number; role: string; people: { name: string; photo_url: string | null } | null }[];
  film_cast: { person_id: number; character_name: string; billing_order: number; people: { name: string; photo_url: string | null } | null }[];
}

interface PersonRow {
  id: number;
  name: string;
  photo_url: string | null;
  bio: string | null;
  known_for_department: string | null;
  place_of_birth: string | null;
}

function ensureArray<T>(val: T | T[]): T[] {
  return Array.isArray(val) ? val : val ? [val] : [];
}

function mapRowToFilm(row: FilmWithJoins): Film {
  const crew = (row.film_crew || [])
    .map(c => ({
      person: c.people?.name || 'Unknown',
      role: crewRoleLabel(c.role),
      roleKey: c.role,
      department: crewRoleDepartment(c.role),
      photoUrl: c.people?.photo_url || undefined,
      personId: c.people ? c.person_id : undefined,
      _sortOrder: crewRoleOrder(c.role),
    }))
    .sort((a, b) => a._sortOrder - b._sortOrder)
    .map(({ _sortOrder, ...rest }) => rest as FilmCrewMember);
  const cast = (row.film_cast || [])
    .sort((a, b) => a.billing_order - b.billing_order || a.person_id - b.person_id)
    .map(c => ({
      person: c.people?.name || 'Unknown',
      character: c.character_name || undefined,
      photoUrl: c.people?.photo_url || undefined,
      personId: c.people ? c.person_id : undefined,
    } as FilmCastMember));
  const director = crew.filter(c => c.role === 'Director').map(c => c.person).join(', ');
  const screenwriters = crew.filter(c => c.role === 'Screenwriter').map(c => c.person).join(', ');
  const fallbackFrames = row.hero_url ? [row.hero_url] : [];
  const frames = Array.isArray(row.frames) && row.frames.length > 0 ? row.frames : fallbackFrames;
  const activeFrameIndex = frames.length > 0 ? Math.min(Math.max(row.active_frame_index ?? 0, 0), frames.length - 1) : 0;
  return {
    id: row.id,
    title: row.title,
    originalTitle: row.original_title || undefined,
    year: row.year,
    director,
    screenwriters,
    status: row.status,
    genres: row.genres || [],
    language: row.language || 'English',
    originCountry: row.origin_country || '',
    tagline: row.tagline || '',
    portrait: row.poster_url || '',
    hero: frames[activeFrameIndex] || row.hero_url || '',
    synopsis: row.synopsis || '',
    arthouse: row.arthouse || false,
    isDebut: (row as any).is_debut ?? false,
    publishedAt: row.published_at || undefined,
    curatorNote: row.curator_note || undefined,
    type: (row.film_type as Film['type']) || undefined,
    runtime: row.runtime || undefined,
    runtimeSeconds: Number((row as any).metadata?.runtime_seconds) || undefined,
    studio: row.studio || undefined,
    movement: row.movement || undefined,
    festivals: row.festivals || [],
    awards: row.awards || undefined,
    mood: row.mood || [],
    themes: row.themes || [],
    availability: (row.availability as Film['availability']) || 'free',
    rating: row.rating || undefined,
    resolution: row.resolution || undefined,
    audio: row.audio || undefined,
    trailerUrl: row.trailer_url || undefined,
    videoUrl: (row as any).video_url || row.movie_file_url || undefined,
    subtitles: ((row as any).metadata?.subtitles as { lang: string; label: string; url: string }[] | undefined) ?? undefined,
    audioTracks: ((row as any).metadata?.tracks?.audio as { key: string; lang: string; kind: string; label: string }[] | undefined) ?? undefined,
    subtitleLabels: ((row as any).metadata?.tracks?.subtitles as { lang: string; label: string }[] | undefined) ?? undefined,
    chapters: (((row as any).metadata?.chapters as { start_sec?: number; end_sec?: number; title?: string }[] | undefined) || []).map(function (c) { return { time: Math.round(Number(c.start_sec) || 0), label: c.title || undefined }; }),
    filmmakerNotes: row.filmmaker_notes || undefined,
    bts: row.bts || [],
    portraitPromo: row.poster_promo_url || undefined,
    landscapeArtwork: row.landscape_poster_url || undefined,
    landscapePromo: row.landscape_promo_url || undefined,
    premiereDate: (row as any).premiere_date || undefined,
    streamingDate: (row as any).streaming_date || undefined,
    releaseAt: (row as any).release_at || undefined,
    frames,
    activeFrameIndex,
    extras: Array.isArray(row.extras) ? (row.extras as ExtraItem[]) : ((row as any).extras ? JSON.parse((row as any).extras) as ExtraItem[] : []),
    crew: ensureArray(crew),
    cast: ensureArray(cast),
  };
}

function enrichFallback(f: Film): Film {
  const crew: FilmCrewMember[] = [];
  if (f.director) crew.push({ person: f.director, role: 'Director' });
  if (f.screenwriters) {
    f.screenwriters.split(', ').forEach(name => {
      if (name && !crew.some(c => c.person === name)) crew.push({ person: name, role: 'Screenwriter' });
    });
  }
  return { ...f, crew, cast: (f as any).cast || [] };
}

let cachedFilms: Film[] | null = null;
let cachedCollections: AppCollection[] | null = null;

const FILM_QUERY = '*, film_crew(person_id, role, people(name, photo_url)), film_cast(person_id, character_name, billing_order, people(name, photo_url))';

export async function getAllFilms(): Promise<Film[]> {
  if (cachedFilms) return cachedFilms;
  try {
    const supabase = createClient();
    const { data } = await supabase
      .from('films')
      .select(FILM_QUERY)
      .in('status', ['published', 'public'])
      .order('id') as unknown as { data: FilmWithJoins[] | null };
    if (data && data.length > 0) {
      cachedFilms = data.map(mapRowToFilm);
      return cachedFilms;
    }
  } catch {}
  return FALLBACK.map(enrichFallback);
}

export async function getFilmBySlug(slug: string): Promise<Film | null> {
  const numId = parseInt(slug);
  try {
    const supabase = createClient();
    const { data } = await supabase
      .from('films')
      .select(FILM_QUERY)
      .eq('id', numId)
      .single() as unknown as { data: FilmWithJoins | null };
    if (data) return mapRowToFilm(data);
  } catch {}
  const fallback = FALLBACK.find(f => String(f.id) === slug);
  return fallback ? enrichFallback(fallback) : null;
}

export async function getFilmsByTitles(titles: string[]): Promise<Film[]> {
  if (titles.length === 0) return [];
  try {
    const supabase = createClient();
    const { data } = await supabase
      .from('films')
      .select(FILM_QUERY)
      .in('title', titles) as unknown as { data: FilmWithJoins[] | null };
    if (data && data.length > 0) {
      const map = new Map(data.map(r => [r.title, mapRowToFilm(r)]));
      return titles.map(t => map.get(t)).filter(Boolean) as Film[];
    }
  } catch {}
  return titles.map(t => FALLBACK.find(f => f.title === t)).filter(Boolean) as Film[];
}

export type SortMode = 'ranked' | 'custom' | 'a-z' | 'year_new' | 'year_old';

export interface AppCollection {
  id: number;
  name: string;
  slug: string;
  description: string;
  coverUrl: string | null;
  isFeatured?: boolean;
  sort_mode: SortMode;
  films: Film[];
}

export async function getCollections(): Promise<AppCollection[]> {
  if (cachedCollections) return cachedCollections;
  try {
    const supabase = createClient();
    const { data: cols } = await supabase
      .from('collections')
      .select('*, film_collections(film_id, position)')
      .order('id') as unknown as { data: any[] | null };
    if (!cols || cols.length === 0) return [];
    const allFilms = await getAllFilms();
    const filmMap = new Map(allFilms.map(f => [f.id, f]));
    cachedCollections = cols.map(col => {
      const sortMode: SortMode =
        (['ranked', 'custom', 'a-z', 'year_new', 'year_old'] as SortMode[]).includes(col.sort_mode)
          ? col.sort_mode
          : (col.is_ranked ? 'ranked' : 'custom');
      const entries = (col.film_collections || []) as { film_id: number; position: number }[];
      const withFilms = entries
        .map(fc => ({ fc, film: filmMap.get(fc.film_id) }))
        .filter((x): x is { fc: { film_id: number; position: number }; film: Film } => !!x.film);
      const sorted = [...withFilms];
      if (sortMode === 'ranked' || sortMode === 'custom') {
        sorted.sort((a, b) => (a.fc.position || 0) - (b.fc.position || 0));
      } else if (sortMode === 'a-z') {
        sorted.sort((a, b) => a.film.title.localeCompare(b.film.title));
      } else {
        const yearNum = (f: Film) => parseInt(f.year, 10) || 0;
        sorted.sort((a, b) =>
          sortMode === 'year_old'
            ? yearNum(a.film) - yearNum(b.film) || a.film.title.localeCompare(b.film.title)
            : yearNum(b.film) - yearNum(a.film) || a.film.title.localeCompare(b.film.title));
      }
      return {
        id: col.id,
        name: col.name,
        slug: col.slug,
        description: col.description || '',
        coverUrl: col.cover_url || null,
        isFeatured: col.is_featured ?? false,
        sort_mode: sortMode,
        films: sorted.map(x => x.film),
      };
    });
    return cachedCollections;
  } catch {
    return [];
  }
}

export interface EditorialTheme { title: string; description: string; film_ids: number[] }

export interface EditorialSection {
  id: number;
  key: string;
  title: string;
  eyebrow: string;
  placement: 'home' | 'discover';
  source: 'curated' | 'algorithm';
  section_type: 'row' | 'themes' | 'director';
  meta: {
    name?: string;
    bio?: string;
    portrait_url?: string;
    role?: string;
    location?: string;
    person_id?: number;
    stats?: string[];
    themes?: EditorialTheme[];
    note?: string;
    system?: boolean;
    accent?: string;
    [k: string]: unknown;
  };
  film_ids: number[];
  enabled: boolean;
  sort_order: number;
  films: Film[];
  person?: {
    id: number;
    name: string;
    photo_url: string | null;
    bio: string;
    role: string;
    location: string;
    known_for: Film[];
  };
}

let cachedSections: EditorialSection[] | null = null;
let cachedDiscoverSections: EditorialSection[] | null = null;

function toCreditFilm(film: Film): CreditFilm {
  return {
    id: film.id,
    title: film.title,
    year: Number.isFinite(Number(film.year)) ? Number(film.year) : null,
    poster_url: film.portrait || null,
    status: film.status || 'draft',
  };
}

async function loadEditorialSections(placement: 'home' | 'discover'): Promise<EditorialSection[]> {
  try {
    const supabase = createClient();
    const { data } = await (supabase.from('editorial_sections') as any)
      .select('*')
      .eq('enabled', true)
      .eq('placement', placement)
      .order('sort_order') as { data: any[] | null };
    if (data && data.length > 0) {
      const allFilms = await getAllFilms();
      const filmMap = new Map(allFilms.map(f => [f.id, f]));
      const personIds = [...new Set(data
        .filter((r: any) => r.section_type === 'director')
        .map((r: any) => Number(r.meta?.person_id))
        .filter((n: number) => Number.isFinite(n) && n > 0))];
      const peopleMap = new Map<number, PersonRow>();
      const crewByPerson = new Map<number, RawCrewCredit[]>();
      const castByPerson = new Map<number, RawActingCredit[]>();
      if (personIds.length > 0) {
        const [{ data: peopleRows }, { data: crewRows }, { data: castRows }] = await Promise.all([
          (supabase.from('people') as any)
            .select('id, name, photo_url, bio, known_for_department, place_of_birth')
            .in('id', personIds) as Promise<{ data: PersonRow[] | null }>,
          (supabase.from('film_crew') as any)
            .select('person_id, role, film_id')
            .in('person_id', personIds) as Promise<{ data: any[] | null }>,
          (supabase.from('film_cast') as any)
            .select('person_id, character_name, billing_order, film_id')
            .in('person_id', personIds) as Promise<{ data: any[] | null }>,
        ]);
        if (peopleRows) for (const p of peopleRows) peopleMap.set(p.id, p);
        for (const row of crewRows || []) {
          const film = filmMap.get(Number(row.film_id));
          const personId = Number(row.person_id);
          if (!film) continue;
          const list = crewByPerson.get(personId) || [];
          list.push({ role: String(row.role || ''), film: toCreditFilm(film) });
          crewByPerson.set(personId, list);
        }
        for (const row of castRows || []) {
          const film = filmMap.get(Number(row.film_id));
          const personId = Number(row.person_id);
          if (!film) continue;
          const list = castByPerson.get(personId) || [];
          list.push({
            character_name: String(row.character_name || ''),
            billing_order: Number(row.billing_order) || 0,
            film: toCreditFilm(film),
          });
          castByPerson.set(personId, list);
        }
      }
      return data.map(row => {
        const meta = row.meta || {};
        const personId = Number(meta.person_id);
        const personRow = personId ? peopleMap.get(personId) : undefined;
        let person: EditorialSection['person'];
        let fallbackFilms: Film[] = [];
        if (personRow) {
          const credits = buildPersonCredits(crewByPerson.get(personId) || [], castByPerson.get(personId) || []);
          fallbackFilms = credits.known_for.map((credit) => filmMap.get(credit.id)).filter((film): film is Film => !!film);
          const manualFilmIds = Array.isArray(row.film_ids) ? row.film_ids as number[] : [];
          const knownFor = manualFilmIds.length > 0
            ? manualFilmIds.map((id) => filmMap.get(id)).filter((film): film is Film => !!film)
            : fallbackFilms;
          person = {
            id: personId,
            name: personRow.name || String(meta.name || 'Unknown'),
            photo_url: personRow.photo_url || (typeof meta.portrait_url === 'string' ? meta.portrait_url : null),
            bio: personRow.bio || String(meta.bio || ''),
            role: typeof meta.role === 'string' && meta.role.trim()
              ? meta.role.trim()
              : spotlightRole(credits, personRow.known_for_department),
            location: typeof meta.location === 'string' && meta.location.trim()
              ? meta.location.trim()
              : personRow.place_of_birth || '',
            known_for: knownFor,
          };
        }
        const selectedFilms = ((row.film_ids || []) as number[]).map(id => filmMap.get(id)).filter((f): f is Film => !!f);
        return {
          id: row.id,
          key: row.key,
          title: row.title,
          eyebrow: row.eyebrow || '',
          placement,
          source: row.source === 'algorithm' ? 'algorithm' : 'curated',
          section_type: (row.section_type === 'themes' || row.section_type === 'director' ? row.section_type : 'row'),
          meta,
          film_ids: row.film_ids || [],
          enabled: row.enabled,
          sort_order: row.sort_order,
          films: row.section_type === 'director' && selectedFilms.length === 0 ? fallbackFilms : selectedFilms,
          person,
        };
      });
    }
  } catch {}
  return [];
}

export async function getEditorialSections(): Promise<EditorialSection[]> {
  if (cachedSections) return cachedSections;
  cachedSections = await loadEditorialSections('home');
  return cachedSections;
}

export async function getDiscoverSections(): Promise<EditorialSection[]> {
  if (cachedDiscoverSections) return cachedDiscoverSections;
  cachedDiscoverSections = await loadEditorialSections('discover');
  return cachedDiscoverSections;
}

export async function searchFilms(query: string): Promise<Film[]> {
  if (!query.trim()) return getAllFilms();
  try {
    const supabase = createClient();
    const { data } = await (supabase.rpc as any)('search_films', { query }) as unknown as { data: any[] | null };
    if (data && data.length > 0) {
      const ids = data.map((r: any) => r.id);
      const { data: detailed } = await supabase
        .from('films')
        .select(FILM_QUERY)
        .in('id', ids) as unknown as { data: FilmWithJoins[] | null };
      if (detailed && detailed.length > 0) return detailed.map(mapRowToFilm);
    }
  } catch {}
  const q = query.toLowerCase();
  return FALLBACK.filter(f =>
    f.title.toLowerCase().includes(q) ||
    f.director?.toLowerCase().includes(q) ||
    f.genres?.some(g => g.toLowerCase().includes(q))
  ).map(enrichFallback);
}

export async function getSearchFilters() {
  const films = await getAllFilms();
  return {
    genres: [...new Set(films.flatMap(f => f.genres))].sort(),
    countries: [...new Set(films.map(f => f.originCountry).filter(Boolean))].sort(),
    languages: [...new Set(films.flatMap(f => f.language ? (Array.isArray(f.language) ? f.language : [f.language]) : []))].sort(),
    moods: [...new Set(films.flatMap(f => f.mood || []))].sort(),
    themes: [...new Set(films.flatMap(f => f.themes || []))].sort(),
    movements: [...new Set(films.map(f => f.movement).filter((m): m is string => !!m))].sort(),
    decades: [...new Set(films.map(f => Math.floor(parseInt(f.year) / 10) * 10))].sort(),
  };
}

export function clearCache() {
  cachedFilms = null;
  cachedCollections = null;
  cachedSections = null;
  cachedDiscoverSections = null;
}
