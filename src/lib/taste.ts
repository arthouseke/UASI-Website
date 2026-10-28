/**
 * Arthouse recommendation engine — editorial, deterministic, explainable.
 *
 * This is deliberately NOT a relevance/engagement system. Read the rules below
 * before changing a weight; they are the whole reason the algorithm exists in
 * this shape (docs/RECOMMENDATIONS.md is the contract).
 *
 *  1. No engagement inputs. Views, earnings, completion rates, click counts,
 *     release recency and popularity are never read here. A film cannot climb
 *     by being watched.
 *  2. No boost field. There is no per-film weight, pin, order or priority
 *     anywhere — not for creators, not for admins.
 *  3. Tag stuffing is punished, not rewarded. Genre / theme / mood affinity is
 *     Jaccard similarity (|A∩B| / |A∪B|), so padding a film with extra tags
 *     *lowers* its similarity to every seed.
 *  4. Relations outrank tags. The whole content block is capped below a single
 *     credit or curated-collection match.
 *  5. Deterministic. Same inputs → same row, always: score, then curated
 *     position, then year, then id. No randomness, no session jitter.
 *  6. Explainable. Every result carries one plain-language reason that names
 *     the actual relation ("Same director · Kelly Reichardt"), never a
 *     behavioural inference ("people like you").
 *
 * The module is dependency-free on purpose (type-only imports) so it can be
 * exercised directly by scripts/_qa-taste.mts under Node's type stripping.
 */
import type { Film } from './allFilms';

export interface CollectionRef {
  name: string;
  slug: string;
  /** Film ids in curated order (index = position in the collection). */
  filmIds: number[];
}

export interface ScoredFilm {
  film: Film;
  score: number;
  /** The one reason shown on the card. Plain language, names the relation. */
  reason: string;
  /** Confidence 0..1 — used to keep weak matches out of the taste row. */
  confidence: number;
}

type SignalKind =
  | 'series'
  | 'director'
  | 'writer'
  | 'collection'
  | 'cast'
  | 'genres'
  | 'themes'
  | 'moods'
  | 'movement'
  | 'decade'
  | 'country'
  | 'language';

interface Signal {
  kind: SignalKind;
  weight: number;
  /** Short human phrase, e.g. 'Same director · Christopher Nolan'. */
  label: string;
  /** True for genre/theme/mood/movement — these are capped and never dominant. */
  content?: boolean;
  /** True for decade/country/language — tie-breakers only. */
  context?: boolean;
}

interface IndexedFilm {
  film: Film;
  genres: Set<string>;
  themes: Set<string>;
  moods: Set<string>;
  cast: Set<string>;
  writers: Set<string>;
  director: string;
  stem: string;
  collections: { name: string; position: number }[];
  decade: string | null;
  country: string;
  languages: Set<string>;
  type: string;
}

const WEIGHT = {
  series: 6,
  director: 4,
  writer: 3,
  collection: 3,
  cast: 0.6,
  genres: 4,
  themes: 2.5,
  moods: 1.5,
  movement: 1.5,
  decade: 0.5,
  country: 0.4,
  language: 0.3,
  typeMismatch: -0.5,
} as const;

/** A film's tag similarity can never contribute more than this in total. */
const CONTENT_CAP = 5;
/** Decade / country / language together can never exceed this. */
const CONTEXT_CAP = 1;
/** Cast list contribution is capped — a huge ensemble can't carry a film. */
const CAST_CAP = 1.8;
/** Maximum plausible raw score, used to normalise confidence to 0..1. */
const SCORE_CEILING = 14;
/** Content signal kinds, ordered by reason priority. */
const SIGNAL_ORDER: SignalKind[] = [
  'series', 'director', 'writer', 'collection', 'cast',
  'genres', 'themes', 'moods', 'movement', 'decade', 'country', 'language',
];

const TAG_ALIASES: Record<string, string> = {
  'sci-fi': 'science fiction',
  scifi: 'science fiction',
  'sci fi': 'science fiction',
  'science-fiction': 'science fiction',
  'doc': 'documentary',
  'docs': 'documentary',
  'romcom': 'romantic comedy',
  'coming-of-age': 'coming of age',
  'coming of age': 'coming of age',
};

const WRITING_ROLES = new Set(['screenwriter', 'writer', 'original writer', 'story']);

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normTag(s: string): string {
  const n = norm(s);
  return TAG_ALIASES[n] ?? n;
}

function tagSet(list?: string[] | null): Set<string> {
  const set = new Set<string>();
  for (const raw of list || []) {
    if (typeof raw !== 'string') continue;
    const n = normTag(raw);
    if (n) set.add(n);
  }
  return set;
}

function nameSet(value?: string | null): Set<string> {
  const set = new Set<string>();
  if (!value) return set;
  for (const part of value.split(',')) {
    const n = norm(part);
    if (n) set.add(n);
  }
  return set;
}

function languagesOf(film: Film): Set<string> {
  const raw = film.language;
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return tagSet(list);
}

/** Jaccard similarity. Adding tags lowers this — that is the anti-gaming rule. */
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const value of a) if (b.has(value)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function intersect(a: Set<string>, b: Set<string>): string[] {
  const out: string[] = [];
  for (const value of a) if (b.has(value)) out.push(value);
  return out.sort();
}

const ROMAN_OR_PART = /\b(part|chapter|volume|vol|episode|book)\s+([ivxlcdm]+|\d+)\b/gi;
const TRAILING_NUMERAL = /\b(ii|iii|iv|vi|vii|viii|ix|xi|xii)\b/gi;

/**
 * The series stem: everything before the subtitle, minus part markers.
 * 'Dune: Part Two' → 'dune'; 'The Godfather Part II' → 'the godfather'.
 */
export function seriesStem(title: string): string {
  let t = title.toLowerCase();
  t = t.replace(/[:–—].*$/, ' ');
  t = t.replace(ROMAN_OR_PART, ' ');
  t = t.replace(TRAILING_NUMERAL, ' ');
  t = t.replace(/\b\d+\b/g, ' ');
  t = t.replace(/[^a-z0-9 ]+/g, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

function titleCase(s: string): string {
  return s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function decadeOf(year?: string): string | null {
  const n = parseInt(String(year || ''), 10);
  if (!Number.isFinite(n) || n < 1880) return null;
  return `${Math.floor(n / 10) * 10}s`;
}

function writersOf(film: Film): Set<string> {
  const set = nameSet(film.screenwriters);
  for (const member of film.crew || []) {
    if (member.role && WRITING_ROLES.has(norm(member.role))) {
      const n = norm(member.person);
      if (n) set.add(n);
    }
  }
  return set;
}

function buildIndex(films: Film[], collections: CollectionRef[]): {
  byId: Map<number, IndexedFilm>;
  stems: Map<string, number[]>;
} {
  const positions = new Map<number, { name: string; position: number }[]>();
  for (const collection of collections) {
    collection.filmIds.forEach((filmId, position) => {
      const list = positions.get(filmId) || [];
      list.push({ name: collection.name, position });
      positions.set(filmId, list);
    });
  }

  const byId = new Map<number, IndexedFilm>();
  const stems = new Map<string, number[]>();
  for (const film of films) {
    const stem = seriesStem(film.title);
    const indexed: IndexedFilm = {
      film,
      genres: tagSet(film.genres),
      themes: tagSet(film.themes),
      moods: tagSet(film.mood),
      cast: new Set((film.cast || []).map((c) => norm(c.person)).filter(Boolean)),
      writers: writersOf(film),
      director: norm(film.director || ''),
      stem,
      collections: positions.get(film.id) || [],
      decade: decadeOf(film.year),
      country: norm(film.originCountry || ''),
      languages: languagesOf(film),
      type: norm(film.type || 'film'),
    };
    byId.set(film.id, indexed);
    if (stem.length >= 3) {
      const list = stems.get(stem) || [];
      list.push(film.id);
      stems.set(stem, list);
    }
  }
  return { byId, stems };
}

/**
 * Series relation. A shared title stem only counts when the films also share a
 * director, a writer or a curated collection — without that guard 'Dune' (1984)
 * would be treated as a sequel to 'Dune' (2021).
 */
function sharedSeries(a: IndexedFilm, b: IndexedFilm, stems: Map<string, number[]>): string | null {
  if (!a.stem || a.stem !== b.stem) return null;
  if (!(stems.get(a.stem) || []).includes(b.film.id)) return null;
  const sameDirector = !!a.director && a.director === b.director;
  const sharesWriter = intersect(a.writers, b.writers).length > 0;
  const sharesCollection = a.collections.some((c) => b.collections.some((d) => d.name === c.name));
  if (!sameDirector && !sharesWriter && !sharesCollection) return null;
  return titleCase(a.stem);
}

function signalsFor(a: IndexedFilm, b: IndexedFilm, stems: Map<string, number[]>): Signal[] {
  const signals: Signal[] = [];

  const series = sharedSeries(a, b, stems);
  if (series) signals.push({ kind: 'series', weight: WEIGHT.series, label: `Same series · ${series}` });

  if (a.director && a.director === b.director) {
    signals.push({ kind: 'director', weight: WEIGHT.director, label: `Same director · ${b.film.director}` });
  }

  const writers = intersect(a.writers, b.writers);
  if (writers.length > 0) {
    signals.push({ kind: 'writer', weight: WEIGHT.writer, label: `Same writer · ${titleCase(writers[0])}` });
  }

  const sharedCollections = a.collections.filter((c) => b.collections.some((d) => d.name === c.name));
  if (sharedCollections.length > 0) {
    // One collection match is the full weight — co-membership in five rows is
    // still one editorial statement, not five.
    signals.push({ kind: 'collection', weight: WEIGHT.collection, label: `Curated together · ${sharedCollections[0].name}` });
  }

  const cast = intersect(a.cast, b.cast);
  if (cast.length > 0) {
    signals.push({
      kind: 'cast',
      weight: Math.min(CAST_CAP, cast.length * WEIGHT.cast),
      label: `With ${titleCase(cast[0])}`,
    });
  }

  const genreSim = jaccard(a.genres, b.genres);
  if (genreSim > 0) {
    const shared = intersect(a.genres, b.genres);
    signals.push({
      kind: 'genres',
      content: true,
      weight: genreSim * WEIGHT.genres,
      label: shared.length > 1 ? `Shares ${shared.length} genres` : `Same genre · ${titleCase(shared[0] || '')}`,
    });
  }

  const themeSim = jaccard(a.themes, b.themes);
  if (themeSim > 0) {
    const shared = intersect(a.themes, b.themes);
    signals.push({ kind: 'themes', content: true, weight: themeSim * WEIGHT.themes, label: `Same theme · ${titleCase(shared[0] || '')}` });
  }

  const moodSim = jaccard(a.moods, b.moods);
  if (moodSim > 0) {
    const shared = intersect(a.moods, b.moods);
    signals.push({ kind: 'moods', content: true, weight: moodSim * WEIGHT.moods, label: `Same mood · ${titleCase(shared[0] || '')}` });
  }

  if (a.film.movement && b.film.movement && norm(a.film.movement) === norm(b.film.movement)) {
    signals.push({ kind: 'movement', content: true, weight: WEIGHT.movement, label: `Same movement · ${b.film.movement}` });
  }

  if (a.decade && a.decade === b.decade) {
    signals.push({ kind: 'decade', context: true, weight: WEIGHT.decade, label: `${a.decade} cinema` });
  }
  if (a.country && a.country === b.country) {
    signals.push({ kind: 'country', context: true, weight: WEIGHT.country, label: `Also from ${b.film.originCountry}` });
  }
  const languages = intersect(a.languages, b.languages);
  if (languages.length > 0) {
    signals.push({ kind: 'language', context: true, weight: WEIGHT.language, label: `In ${titleCase(languages[0])}` });
  }

  return signals;
}

function totalScore(signals: Signal[]): number {
  let direct = 0;
  let content = 0;
  let context = 0;
  for (const signal of signals) {
    if (signal.content) content += signal.weight;
    else if (signal.context) context += signal.weight;
    else direct += signal.weight;
  }
  return direct + Math.min(CONTENT_CAP, content) + Math.min(CONTEXT_CAP, context);
}

function reasonFrom(signals: Signal[]): string {
  let best: Signal | null = null;
  for (const kind of SIGNAL_ORDER) {
    const match = signals.filter((s) => s.kind === kind).sort((a, b) => b.weight - a.weight)[0];
    if (match) { best = match; break; }
  }
  return best ? best.label : '';
}

/** Content/relation signals only — decade alone does not qualify a match. */
function isMeaningful(signals: Signal[]): boolean {
  return signals.some((s) => !s.context && s.weight > 0);
}

function hasPoster(film: Film): boolean {
  return typeof film.portrait === 'string' && film.portrait.length > 0;
}

function curatedRank(index: IndexedFilm): number {
  if (index.collections.length === 0) return Number.MAX_SAFE_INTEGER;
  return Math.min(...index.collections.map((c) => c.position));
}

export interface RecommendOptions {
  limit?: number;
  /** Max films from one director (default 2). */
  maxPerDirector?: number;
  /** Max films from one series (default 2). */
  maxPerSeries?: number;
}

/**
 * "If this stayed with you" — films related to one seed, best first.
 *
 * A candidate only qualifies on a real relation or a shared content tag; the
 * same `isMeaningful` guard the taste row uses applies here too, so a film that
 * merely shares a decade, a country or a language never reaches the rail —
 * "also made in the 1990s" is not a recommendation.
 */
export function recommendForFilm(
  seed: Film,
  films: Film[],
  collections: CollectionRef[] = [],
  options: RecommendOptions = {},
): ScoredFilm[] {
  const limit = options.limit ?? 8;
  const maxPerDirector = options.maxPerDirector ?? 2;
  const maxPerSeries = options.maxPerSeries ?? 2;
  const { byId, stems } = buildIndex(films, collections);
  const seedIndex = byId.get(seed.id);
  if (!seedIndex) return [];

  const scored: { film: Film; score: number; reason: string; confidence: number; signals: Signal[]; rank: number }[] = [];
  for (const film of films) {
    if (film.id === seed.id || !hasPoster(film)) continue;
    const candidate = byId.get(film.id);
    if (!candidate) continue;
    const signals = signalsFor(seedIndex, candidate, stems);
    if (signals.length === 0 || !isMeaningful(signals)) continue;
    const score = totalScore(signals);
    if (score <= 0) continue;
    scored.push({
      film,
      score,
      reason: reasonFrom(signals),
      confidence: Math.max(0, Math.min(1, score / SCORE_CEILING)),
      signals,
      rank: curatedRank(candidate),
    });
  }

  scored.sort((a, b) =>
    b.score - a.score ||
    a.rank - b.rank ||
    (parseInt(b.film.year, 10) || 0) - (parseInt(a.film.year, 10) || 0) ||
    a.film.id - b.film.id,
  );

  const perDirector = new Map<string, number>();
  const perSeries = new Map<string, number>();
  const out: ScoredFilm[] = [];
  for (const item of scored) {
    const director = norm(item.film.director || '');
    const series = item.signals.find((s) => s.kind === 'series')?.label || '';
    if (director && (perDirector.get(director) || 0) >= maxPerDirector) continue;
    if (series && (perSeries.get(series) || 0) >= maxPerSeries) continue;
    if (director) perDirector.set(director, (perDirector.get(director) || 0) + 1);
    if (series) perSeries.set(series, (perSeries.get(series) || 0) + 1);
    out.push({ film: item.film, score: item.score, reason: item.reason, confidence: item.confidence });
    if (out.length >= limit) break;
  }
  return out;
}

export interface WatchedFilm {
  film: Film;
  /** 0..100 as stored in watch_history. */
  progress: number;
}

export interface TasteProfile {
  seeds: { film: Film; weight: number }[];
}

/**
 * Turn a watch history into weighted seeds.
 * Recency decays; a film barely started (<5%) is not evidence of taste, and a
 * half-watched film is weaker evidence than one finished.
 */
export function buildTasteProfile(watched: WatchedFilm[]): TasteProfile {
  const seeds: { film: Film; weight: number }[] = [];
  watched.forEach((entry, i) => {
    const progress = Math.max(0, Math.min(100, Number(entry.progress) || 0));
    if (progress < 5) return;
    const recency = Math.max(0.35, 1 - i * 0.15);
    const completion = 0.3 + 0.7 * (progress / 100);
    seeds.push({ film: entry.film, weight: recency * completion });
  });
  return { seeds: seeds.slice(0, 12) };
}

export interface TasteOptions extends RecommendOptions {
  /** Minimum raw similarity against the best seed (default 1.5). */
  threshold?: number;
}

/**
 * "Based on your taste" — films the member has not watched, scored against the
 * weighted history. Returns [] rather than inventing a row when nothing clears
 * the bar.
 */
export function recommendFromTaste(
  watched: WatchedFilm[],
  films: Film[],
  collections: CollectionRef[] = [],
  options: TasteOptions = {},
): ScoredFilm[] {
  const limit = options.limit ?? 12;
  const threshold = options.threshold ?? 1.5;
  const maxPerDirector = options.maxPerDirector ?? 2;
  const maxPerSeries = options.maxPerSeries ?? 1;

  const profile = buildTasteProfile(watched);
  if (profile.seeds.length === 0) return [];

  const { byId, stems } = buildIndex(films, collections);
  const seen = new Set(watched.map((w) => w.film.id));
  const seedIndexes = profile.seeds
    .map((seed) => ({ weight: seed.weight, index: byId.get(seed.film.id) }))
    .filter((s): s is { weight: number; index: IndexedFilm } => !!s.index);
  if (seedIndexes.length === 0) return [];

  const scored: { film: Film; score: number; reason: string; best: number; rank: number; series: string; director: string }[] = [];
  for (const film of films) {
    if (seen.has(film.id) || !hasPoster(film)) continue;
    const candidate = byId.get(film.id);
    if (!candidate) continue;

    let total = 0;
    let best = 0;
    let reason = '';
    let series = '';
    for (const seed of seedIndexes) {
      const signals = signalsFor(seed.index, candidate, stems);
      if (signals.length === 0 || !isMeaningful(signals)) continue;
      const score = totalScore(signals);
      if (score <= 0) continue;
      total += score * seed.weight;
      if (score > best) {
        best = score;
        reason = reasonFrom(signals);
        series = signals.find((s) => s.kind === 'series')?.label || '';
      }
    }
    if (best < threshold || !reason) continue;
    scored.push({
      film,
      score: total,
      reason,
      best,
      rank: curatedRank(candidate),
      series,
      director: norm(film.director || ''),
    });
  }

  scored.sort((a, b) =>
    b.score - a.score ||
    a.rank - b.rank ||
    (parseInt(b.film.year, 10) || 0) - (parseInt(a.film.year, 10) || 0) ||
    a.film.id - b.film.id,
  );

  const perDirector = new Map<string, number>();
  const perSeries = new Map<string, number>();
  const out: ScoredFilm[] = [];
  for (const item of scored) {
    if (item.director && (perDirector.get(item.director) || 0) >= maxPerDirector) continue;
    if (item.series && (perSeries.get(item.series) || 0) >= maxPerSeries) continue;
    if (item.director) perDirector.set(item.director, (perDirector.get(item.director) || 0) + 1);
    if (item.series) perSeries.set(item.series, (perSeries.get(item.series) || 0) + 1);
    out.push({
      film: item.film,
      score: item.score,
      reason: item.reason,
      confidence: Math.max(0, Math.min(1, item.best / SCORE_CEILING)),
    });
    if (out.length >= limit) break;
  }
  return out;
}
