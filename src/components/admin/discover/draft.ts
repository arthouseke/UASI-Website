/**
 * Discover's editor vocabulary.
 *
 * A **door** is the unit `/browse` renders. That is not the same unit as an
 * `editorial_sections` row: the page derives a door's shape from its `key`,
 * resolves rule-backed keys from the catalogue, drops doors with nothing to
 * show, and reads `eyebrow || title` for the label. This module holds the
 * mapping between the two so the panel only ever reasons about doors.
 */

import type { AdminFilmRow } from '@/lib/adminFilms';
import type { StripFilm } from './PosterStrip';

export interface DoorDraft {
  id: number | null;
  key: string;
  /** What the page prints — persisted on `eyebrow`, which is what it reads. */
  label: string;
  /** The mono supporting line under the label. */
  note: string;
  /** Hand-picked films. Non-empty means "curated"; empty means "use the rule". */
  filmIds: number[];
  enabled: boolean;
  /** Preserved verbatim so a save never strips `meta.system` or a person ref. */
  meta: Record<string, unknown>;
}

export interface FrontDoorDraft {
  id: number | null;
  filmId: number | null;
  /** Body copy, replacing the film's own tagline/synopsis. */
  blurb: string;
  /** The mono caption between the paragraph and the CTAs. */
  note: string;
  meta: Record<string, unknown>;
}

/** The statuses `getAllFilms()` accepts, i.e. what the public page can show. */
const PUBLIC_STATUSES = new Set(['published', 'public']);

/**
 * Would `/browse` be able to show this film right now?
 *
 * The admin list deliberately includes drafts, scheduled and unpublished films,
 * while the public read is `status in ('published','public')` **and** time-gated
 * by RLS on `release_at`. Without this filter the editor would promise a door
 * that renders empty, or a front door the page silently replaces.
 */
export function isPubliclyVisible(film: AdminFilmRow, now = Date.now()): boolean {
  if (!PUBLIC_STATUSES.has(film.status)) return false;
  if (!film.releaseAt) return true;
  const at = Date.parse(film.releaseAt);
  return Number.isFinite(at) ? at <= now : true;
}

export function toStripFilm(film: AdminFilmRow): StripFilm {
  return { id: film.id, title: film.title, year: film.year, portrait: film.portrait };
}

/** `2008 · 90m · Animation · Documentary` — the same line the page prints. */
export function metaLine(film: AdminFilmRow): string {
  return [
    film.year,
    film.runtime ? `${film.runtime}m` : null,
    ...film.genres.slice(0, 2),
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Structural fingerprint of everything this panel can write. Comparing it to
 * the loaded baseline is what makes "3 unsaved changes" honest — a counter that
 * increments on keystrokes would disagree with the save.
 */
export function fingerprint(doors: DoorDraft[], front: FrontDoorDraft, goldKey: string | null): string {
  return JSON.stringify({
    doors: doors.map(d => ({
      key: d.key,
      label: d.label,
      note: d.note,
      filmIds: d.filmIds,
      enabled: d.enabled,
    })),
    front: { filmId: front.filmId, blurb: front.blurb, note: front.note },
    goldKey,
  });
}

/** How many fields differ from the baseline — the sticky bar's count. */
export function changeCount(doors: DoorDraft[], front: FrontDoorDraft, goldKey: string | null, baseline: string): number {
  let parsed: ReturnType<typeof parseFingerprint>;
  try {
    parsed = parseFingerprint(JSON.parse(baseline));
  } catch {
    return 0;
  }
  let count = 0;

  const byKey = new Map(parsed.doors.map(d => [d.key, d]));
  for (const door of doors) {
    const before = byKey.get(door.key);
    if (!before) { count += 4; continue; }
    if (before.label !== door.label) count += 1;
    if (before.note !== door.note) count += 1;
    if (before.enabled !== door.enabled) count += 1;
    if (JSON.stringify(before.filmIds) !== JSON.stringify(door.filmIds)) count += 1;
    byKey.delete(door.key);
  }
  count += byKey.size; // removed doors

  if (parsed.front.filmId !== front.filmId) count += 1;
  if (parsed.front.blurb !== front.blurb) count += 1;
  if (parsed.front.note !== front.note) count += 1;
  if (parsed.goldKey !== goldKey) count += 1;

  return count;
}

function parseFingerprint(value: unknown) {
  const v = (value || {}) as {
    doors?: { key: string; label: string; note: string; filmIds: number[]; enabled: boolean }[];
    front?: { filmId: number | null; blurb: string; note: string };
    goldKey?: string | null;
  };
  return {
    doors: Array.isArray(v.doors) ? v.doors : [],
    front: { filmId: v.front?.filmId ?? null, blurb: v.front?.blurb ?? '', note: v.front?.note ?? '' },
    goldKey: v.goldKey ?? null,
  };
}
