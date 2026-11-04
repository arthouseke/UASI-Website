/**
 * Discover's rules, in one place.
 *
 * `/browse` and the admin editor both read this module, which is the only way
 * the editor's preview can be trusted: an admin has to be able to see the films
 * a door will actually render, and a door that "looks right" in the console but
 * resolves to something else on the page is worse than no preview at all.
 *
 * Same principle as `draftReadiness()` in the upload wizard and `resolveResume()`
 * on the film page: one definition, every caller.
 *
 * `DoorFilm` is structural on purpose. The public page has `Film`, the admin
 * console has `AdminFilmRow`, and both already carry these seven fields — so the
 * rules can be shared without an adapter or a cast.
 */

export interface DoorFilm {
  id: number;
  title: string;
  year: string;
  portrait: string;
  /** Optional: the public `Film` type carries it as a maybe, the admin row as a boolean. */
  isDebut?: boolean;
  originCountry: string;
  publishedAt?: string | null;
}

export type DoorKind = 'films' | 'collections' | 'essays';

/** Doors are key-bound: a key decides the *shape* of the door, not its copy. */
export function doorKind(key: string): DoorKind {
  if (key === 'discover-collections') return 'collections';
  if (key === 'discover-first-draft') return 'essays';
  return 'films';
}

/**
 * African territories, used by the Continent door. Kept here (not in the page)
 * so the editor can resolve the same set client-side.
 */
export const AFRICA = [
  'Kenya', 'Nigeria', 'South Africa', 'Senegal', 'Congo', 'Ghana', 'Ethiopia', 'Tanzania',
  'Uganda', 'Egypt', 'Morocco', 'Tunisia', 'Algeria', 'Zimbabwe', 'Rwanda', 'Cameroon',
  'Zambia', 'Mozambique', 'Madagascar', 'Mali', 'Burkina Faso', 'Ivory Coast', 'Côte d\'Ivoire',
];

export const NEW_ARRIVALS_LIMIT = 24;

/**
 * Used only when the database has no `discover` rows at all — a fresh install.
 * Editorial rows are content the admin owns, so nothing seeds them; the page
 * still has to be a page. The editor offers these same four as its empty state,
 * so "what you see with no rows" and "what you can create" are one list.
 */
export interface DefaultDoor {
  key: string;
  label: string;
  note: string;
  gold: boolean;
}

export const DEFAULT_DOORS: readonly DefaultDoor[] = [
  { key: 'discover-collections', label: 'Curated Collections', note: 'Not algorithms. Someone actually chose these.', gold: false },
  { key: 'discover-new-arrivals', label: 'New Arrivals', note: 'Recently added to the library.', gold: false },
  { key: 'discover-continent', label: 'The Continent', note: 'Films from Kenya and across Africa — the reason this platform exists.', gold: true },
  { key: 'discover-first-draft', label: 'From The First Draft', note: 'Essays that led us to a film, not the other way around.', gold: false },
];

export interface DoorPool<T extends DoorFilm = DoorFilm> {
  newArrivals: T[];
  continent: T[];
  debut: T[];
}

function newestFirst<T extends DoorFilm>(a: T, b: T): number {
  return (b.publishedAt || '').localeCompare(a.publishedAt || '') || b.id - a.id;
}

/**
 * Build the rule-backed sets once per catalogue read.
 *
 * The caller decides which films go in: the page passes what the public read
 * returns (published, and released via RLS), while the admin editor must filter
 * its own wider list to the same set so the counts match.
 */
export function buildDoorPool<T extends DoorFilm>(films: readonly T[]): DoorPool<T> {
  return {
    newArrivals: [...films].sort(newestFirst).slice(0, NEW_ARRIVALS_LIMIT),
    continent: films.filter(f => AFRICA.includes(f.originCountry)),
    debut: films.filter(f => f.isDebut),
  };
}

/** Keys whose content is chosen by a rule rather than by an admin. */
export function hasRule(key: string): boolean {
  return key === 'discover-new-arrivals' || key === 'discover-continent';
}

/** The rule, stated in words, for the editor to print next to the resolved set. */
export function ruleLabel(key: string): string | null {
  if (key === 'discover-new-arrivals') return `the ${NEW_ARRIVALS_LIMIT} most recently published films`;
  if (key === 'discover-continent') return 'films from Kenya and across Africa';
  return null;
}

/**
 * What a door renders.
 *
 * Hand-picked films always win — that is what "Pick these myself" writes. With
 * no films, the two rule-backed keys resolve from the pool, and **everything
 * else resolves to nothing**.
 *
 * That last clause used to be a `newArrivals` fallback, which meant a newly
 * added door with no films rendered the same 24 newest films a second time.
 * An empty door is not a duplicate door: it is a door with nothing to show, so
 * the page drops it.
 *
 * `discover-newcomers` is retired for the same reason — it resolved to
 * `films.filter(isDebut)`, identical to the Debut lens, so it could only ever
 * duplicate a set already on the page.
 */
export function resolveDoorFilms<T extends DoorFilm>(
  key: string,
  curated: readonly T[],
  pool: DoorPool<T>,
): T[] {
  if (curated.length > 0) return [...curated];
  if (key === 'discover-new-arrivals') return pool.newArrivals;
  if (key === 'discover-continent') return pool.continent;
  return [];
}
