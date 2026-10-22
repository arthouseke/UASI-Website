import { createClient } from '@/lib/supabase/client';
import { ALL_FILMS as FALLBACK } from '@/lib/allFilms';
import type { Film, FilmCrewMember, FilmCastMember } from '@/lib/allFilms';
import type { ExtraItem } from '@/lib/media';
import type { Database } from '@/lib/supabase/types';

type FilmRow = Database['public']['Tables']['films']['Row'];

interface FilmWithJoins extends FilmRow {
  film_crew: { person_id: number; role: string; people: { name: string; photo_url: string | null } | null }[];
  film_cast: { person_id: number; character_name: string; billing_order: number; people: { name: string; photo_url: string | null } | null }[];
}

function ensureArray<T>(val: T | T[]): T[] {
  return Array.isArray(val) ? val : val ? [val] : [];
}

const CREW_HIERARCHY: Record<string, { label: string; order: number }> = {
  'Director':                     { label: 'Director', order: 1 },
  'Screenwriter':                 { label: 'Screenwriter', order: 2 },
  'Writer':                       { label: 'Writer', order: 3 },
  'Novel':                        { label: 'Original Writer', order: 4 },
  'Original Story':               { label: 'Original Writer', order: 4 },
  'Short Story':                  { label: 'Original Writer', order: 4 },
  'Comic Book':                   { label: 'Original Writer', order: 4 },
  'Characters':                   { label: 'Original Writer', order: 4 },
  'Production':                   { label: 'Producer', order: 5 },
  'Cinematography':               { label: 'Cinematography', order: 6 },
  'Editing':                      { label: 'Editor', order: 7 },
  'Film Editor':                  { label: 'Film Editor', order: 8 },
  'Assistant Editor':             { label: 'Assistant Editor', order: 9 },
  'Music':                        { label: 'Composer', order: 10 },
  'Original Music Composer':      { label: 'Original Music Composer', order: 11 },
  'Musician':                     { label: 'Musician', order: 12 },
  'Music Editor':                 { label: 'Music Editor', order: 13 },
  'Music Supervisor':             { label: 'Music Supervisor', order: 14 },
  'Orchestrator':                 { label: 'Orchestrator', order: 15 },
  'Conductor':                    { label: 'Conductor', order: 16 },
  'Vocals':                       { label: 'Vocals', order: 17 },
  'Score Engineer':               { label: 'Score Engineer', order: 18 },
  'Additional Music':             { label: 'Additional Music', order: 19 },
  'Sound':                        { label: 'Sound', order: 20 },
  'Sound Design':                 { label: 'Sound Design', order: 21 },
  'Sound Designer':               { label: 'Sound Designer', order: 22 },
  'Sound Editor':                 { label: 'Sound Editor', order: 23 },
  'Sound Effects Editor':         { label: 'Sound Effects Editor', order: 24 },
  'Supervising Sound Editor':     { label: 'Supervising Sound Editor', order: 25 },
  'Sound Re-Recording Mixer':     { label: 'Sound Re-Recording Mixer', order: 26 },
  'ADR Editor':                   { label: 'ADR Editor', order: 27 },
  'ADR Supervisor':               { label: 'ADR Supervisor', order: 28 },
  'ADR Mixer':                    { label: 'ADR Mixer', order: 29 },
  'Foley':                        { label: 'Foley', order: 30 },
  'Foley Artist':                 { label: 'Foley Artist', order: 31 },
  'Foley Editor':                 { label: 'Foley Editor', order: 32 },
  'Dialogue Editor':              { label: 'Dialogue Editor', order: 33 },
  'Boom Operator':                { label: 'Boom Operator', order: 34 },
  'Sound Mixer':                  { label: 'Sound Mixer', order: 35 },
  'Sound Recordist':              { label: 'Sound Recordist', order: 36 },
  'Co-Producer':                  { label: 'Co-Producer', order: 37 },
  'Associate Producer':           { label: 'Associate Producer', order: 38 },
  'Line Producer':                { label: 'Line Producer', order: 39 },
  'Casting':                      { label: 'Casting', order: 40 },
  'Casting Assistant':            { label: 'Casting Assistant', order: 41 },
  'Casting Associate':            { label: 'Casting Associate', order: 42 },
  'Extras Casting':               { label: 'Extras Casting', order: 43 },
  'Additional Casting':           { label: 'Additional Casting', order: 44 },
  'ADR Voice Casting':            { label: 'ADR Voice Casting', order: 45 },
  'First Assistant Director':     { label: 'First Assistant Director', order: 46 },
  'Second Assistant Director':    { label: 'Second Assistant Director', order: 47 },
  'Third Assistant Director':     { label: 'Third Assistant Director', order: 48 },
  'Assistant Director':           { label: 'Assistant Director', order: 49 },
  'Second Second Assistant Director': { label: 'Second Second Assistant Director', order: 50 },
  'Additional Third Assistant Director': { label: 'Additional Third Assistant Director', order: 51 },
  'Additional Second Assistant Director': { label: 'Additional Second Assistant Director', order: 52 },
  'Second Unit Director':         { label: 'Second Unit Director', order: 53 },
  'Second Unit First Assistant Director': { label: 'Second Unit First Assistant Director', order: 54 },
  'Script Supervisor':            { label: 'Script Supervisor', order: 55 },
  'Executive Producer':           { label: 'Executive Producer', order: 56 },
  'Co-Executive Producer':        { label: 'Co-Executive Producer', order: 57 },
  'Executive Visual Effects Producer': { label: 'Executive Visual Effects Producer', order: 58 },
  'Executive In Charge Of Production': { label: 'Executive In Charge Of Production', order: 59 },
  'Lighting':                     { label: 'Lighting', order: 60 },
  'Lighting Technician':          { label: 'Lighting Technician', order: 61 },
  'Additional Lighting Technician': { label: 'Additional Lighting Technician', order: 62 },
  'Gaffer':                       { label: 'Gaffer', order: 63 },
  'Best Boy Electric':            { label: 'Best Boy Electric', order: 64 },
  'Electrician':                  { label: 'Electrician', order: 65 },
  'Rigging Gaffer':               { label: 'Rigging Gaffer', order: 66 },
  'Chief Lighting Technician':    { label: 'Chief Lighting Technician', order: 67 },
  'Camera Operator':              { label: 'Camera Operator', order: 68 },
  'First Assistant Camera':       { label: 'First Assistant Camera', order: 69 },
  'Additional First Assistant Camera': { label: 'Additional First Assistant Camera', order: 70 },
  'Second Assistant Camera':      { label: 'Second Assistant Camera', order: 71 },
  'Steadicam Operator':           { label: 'Steadicam Operator', order: 72 },
  'Camera Loader':                { label: 'Camera Loader', order: 73 },
  'Assistant Camera':             { label: 'Assistant Camera', order: 74 },
  'Additional Photography':       { label: 'Additional Photography', order: 75 },
  'Still Photographer':           { label: 'Still Photographer', order: 76 },
  'Second Unit Director of Photography': { label: 'Second Unit Director of Photography', order: 77 },
  'Aerial Director of Photography': { label: 'Aerial Director of Photography', order: 78 },
  'Additional Director of Photography': { label: 'Additional Director of Photography', order: 79 },
  'Digital Imaging Technician':   { label: 'Digital Imaging Technician', order: 80 },
  'Video Assist Operator':        { label: 'Video Assist Operator', order: 81 },
  'Production Design':            { label: 'Production Design', order: 82 },
  'Art Direction':                { label: 'Art Direction', order: 83 },
  'Assistant Art Director':       { label: 'Assistant Art Director', order: 84 },
  'Supervising Art Director':     { label: 'Supervising Art Director', order: 85 },
  'Standby Art Director':         { label: 'Standby Art Director', order: 86 },
  'Art Department Coordinator':   { label: 'Art Department Coordinator', order: 87 },
  'Art Department Assistant':     { label: 'Art Department Assistant', order: 88 },
  'Set Decoration':               { label: 'Set Decoration', order: 89 },
  'Set Dresser':                  { label: 'Set Dresser', order: 90 },
  'Set Designer':                 { label: 'Set Designer', order: 91 },
  'Set Decorating Coordinator':   { label: 'Set Decorating Coordinator', order: 92 },
  'Property Master':              { label: 'Property Master', order: 93 },
  'Assistant Property Master':    { label: 'Assistant Property Master', order: 94 },
  'Props':                        { label: 'Props', order: 95 },
  'Special Effects':              { label: 'Special Effects', order: 96 },
  'Special Effects Coordinator':  { label: 'Special Effects Coordinator', order: 97 },
  'Special Effects Technician':   { label: 'Special Effects Technician', order: 98 },
  'Special Effects Supervisor':   { label: 'Special Effects Supervisor', order: 99 },
  'Special Effects Assistant':    { label: 'Special Effects Assistant', order: 100 },
  'Visual Effects':               { label: 'Visual Effects', order: 101 },
  'Visual Effects Supervisor':    { label: 'Visual Effects Supervisor', order: 102 },
  'Visual Effects Producer':      { label: 'Visual Effects Producer', order: 103 },
  'Visual Effects Coordinator':   { label: 'Visual Effects Coordinator', order: 104 },
  'Visual Effects Technical Director': { label: 'Visual Effects Technical Director', order: 105 },
  'Visual Effects Production Manager': { label: 'Visual Effects Production Manager', order: 106 },
  'Visual Effects Production Assistant': { label: 'Visual Effects Production Assistant', order: 107 },
  'VFX Artist':                   { label: 'VFX Artist', order: 108 },
  'VFX Editor':                   { label: 'VFX Editor', order: 109 },
  'VFX Supervisor':               { label: 'VFX Supervisor', order: 110 },
  'CG Artist':                    { label: 'CG Artist', order: 111 },
  'CG Supervisor':                { label: 'CG Supervisor', order: 112 },
  'Compositor':                   { label: 'Compositor', order: 113 },
  'Digital Compositor':           { label: 'Digital Compositor', order: 114 },
  'Compositing Supervisor':       { label: 'Compositing Supervisor', order: 115 },
  'Compositing Lead':             { label: 'Compositing Lead', order: 116 },
  'Matte Painter':                { label: 'Matte Painter', order: 117 },
  'Rotoscoping Artist':           { label: 'Rotoscoping Artist', order: 118 },
  'Pipeline Technical Director':  { label: 'Pipeline Technical Director', order: 119 },
  '3D Artist':                    { label: '3D Artist', order: 120 },
  'Modeling':                     { label: 'Modeling', order: 121 },
  'Concept Artist':               { label: 'Concept Artist', order: 122 },
  'Storyboard Artist':            { label: 'Storyboard Artist', order: 123 },
  'Animation':                    { label: 'Animation', order: 124 },
  'Key Animation':                { label: 'Key Animation', order: 125 },
  'Animation Supervisor':         { label: 'Animation Supervisor', order: 126 },
  'Animation Director':           { label: 'Animation Director', order: 127 },
  'Character Designer':           { label: 'Character Designer', order: 128 },
  'Stunts':                       { label: 'Stunts', order: 129 },
  'Stunt Coordinator':            { label: 'Stunt Coordinator', order: 130 },
  'Stunt Double':                 { label: 'Stunt Double', order: 131 },
  'Stunt Driver':                 { label: 'Stunt Driver', order: 132 },
  'Utility Stunts':               { label: 'Utility Stunts', order: 133 },
  'Fight Choreographer':          { label: 'Fight Choreographer', order: 134 },
  'Choreographer':                { label: 'Choreographer', order: 135 },
  'Costume Design':               { label: 'Costume Design', order: 136 },
  'Costume Supervisor':           { label: 'Costume Supervisor', order: 137 },
  'Costumer':                     { label: 'Costumer', order: 138 },
  'Set Costumer':                 { label: 'Set Costumer', order: 139 },
  'Costume Assistant':            { label: 'Costume Assistant', order: 140 },
  'Wardrobe Supervisor':          { label: 'Wardrobe Supervisor', order: 141 },
  'Makeup':                       { label: 'Makeup', order: 142 },
  'Makeup Artist':                { label: 'Makeup Artist', order: 143 },
  'Makeup Supervisor':            { label: 'Makeup Supervisor', order: 144 },
  'Makeup Department Head':       { label: 'Makeup Department Head', order: 145 },
  'Key Makeup Artist':            { label: 'Key Makeup Artist', order: 146 },
  'Special Effects Makeup Artist': { label: 'Special Effects Makeup Artist', order: 147 },
  'Prosthetic Makeup Artist':     { label: 'Prosthetic Makeup Artist', order: 148 },
  'Assistant Makeup Artist':      { label: 'Assistant Makeup Artist', order: 149 },
  'Hairstylist':                  { label: 'Hairstylist', order: 150 },
  'Hair Designer':                { label: 'Hair Designer', order: 151 },
  'Hair Supervisor':              { label: 'Hair Supervisor', order: 152 },
  'Hair Department Head':         { label: 'Hair Department Head', order: 153 },
  'Key Hair Stylist':             { label: 'Key Hair Stylist', order: 154 },
  'Key Hairdresser':              { label: 'Key Hairdresser', order: 155 },
  'Production Manager':           { label: 'Production Manager', order: 156 },
  'Unit Production Manager':      { label: 'Unit Production Manager', order: 157 },
  'Production Supervisor':        { label: 'Production Supervisor', order: 158 },
  'Production Coordinator':       { label: 'Production Coordinator', order: 159 },
  'Production Assistant':         { label: 'Production Assistant', order: 160 },
  'Production Accountant':        { label: 'Production Accountant', order: 161 },
  'Post Production Supervisor':   { label: 'Post Production Supervisor', order: 162 },
  'Post Production Coordinator':  { label: 'Post Production Coordinator', order: 163 },
  'Post Production Assistant':    { label: 'Post Production Assistant', order: 164 },
  'Location Manager':             { label: 'Location Manager', order: 165 },
  'Location Scout':               { label: 'Location Scout', order: 166 },
  'Location Coordinator':         { label: 'Location Coordinator', order: 167 },
  'Location Assistant':           { label: 'Location Assistant', order: 168 },
  'Transportation Coordinator':   { label: 'Transportation Coordinator', order: 169 },
  'Driver':                       { label: 'Driver', order: 170 },
  'Transportation Captain':       { label: 'Transportation Captain', order: 171 },
  'Picture Car Coordinator':      { label: 'Picture Car Coordinator', order: 172 },
  'Aerial Coordinator':           { label: 'Aerial Coordinator', order: 173 },
  'Construction Coordinator':     { label: 'Construction Coordinator', order: 174 },
  'Carpenter':                    { label: 'Carpenter', order: 175 },
  'Construction Foreman':         { label: 'Construction Foreman', order: 176 },
  'Construction Manager':         { label: 'Construction Manager', order: 177 },
  'Grip':                         { label: 'Grip', order: 178 },
  'Key Grip':                     { label: 'Key Grip', order: 179 },
  'Dolly Grip':                   { label: 'Dolly Grip', order: 180 },
  'Best Boy Grip':                { label: 'Best Boy Grip', order: 181 },
  'Rigging Grip':                 { label: 'Rigging Grip', order: 182 },
  'Construction Grip':            { label: 'Construction Grip', order: 183 },
  'Key Rigging Grip':             { label: 'Key Rigging Grip', order: 184 },
  'Unit Publicist':               { label: 'Unit Publicist', order: 185 },
};

function mapRowToFilm(row: FilmWithJoins): Film {
  const crew = (row.film_crew || [])
    .map(c => ({ person: c.people?.name || 'Unknown', role: CREW_HIERARCHY[c.role]?.label || c.role, photoUrl: c.people?.photo_url || undefined, _sortOrder: CREW_HIERARCHY[c.role]?.order ?? 999 }))
    .sort((a, b) => a._sortOrder - b._sortOrder)
    .map(({ _sortOrder, ...rest }) => rest as FilmCrewMember);
  const cast = (row.film_cast || [])
    .sort((a, b) => a.billing_order - b.billing_order || a.person_id - b.person_id)
    .map(c => ({ person: c.people?.name || 'Unknown', character: c.character_name || undefined, photoUrl: c.people?.photo_url || undefined } as FilmCastMember));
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
  person?: { name: string; photo_url: string | null; bio: string };
}

let cachedSections: EditorialSection[] | null = null;
let cachedDiscoverSections: EditorialSection[] | null = null;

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
      const peopleMap = new Map<number, { name: string; photo_url: string | null; bio: string }>();
      if (personIds.length > 0) {
        const { data: peopleRows } = await (supabase.from('people') as any)
          .select('id, name, photo_url, bio')
          .in('id', personIds) as { data: any[] | null };
        if (peopleRows) for (const p of peopleRows) peopleMap.set(p.id, p);
      }
      return data.map(row => {
        const meta = row.meta || {};
        const personId = Number(meta.person_id);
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
          films: ((row.film_ids || []) as number[]).map(id => filmMap.get(id)).filter((f): f is Film => !!f),
          person: personId && peopleMap.has(personId) ? peopleMap.get(personId) : undefined,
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
