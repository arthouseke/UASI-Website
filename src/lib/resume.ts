/**
 * One resume rule, two surfaces.
 *
 * The watch page decides where playback begins, and the film page decides
 * whether its primary action says "Watch Now" or "Resume · 1h 12m left". Those
 * two answers must never disagree — a button that offers to resume and then
 * starts the film from zero is a lie — so the arithmetic lives here and both
 * callers read it.
 *
 * Rules:
 *  - A film you finished starts over. Resuming someone into the closing credits
 *    is not a courtesy, so at or past `RESUME_FINISHED_PERCENT` we start at 0.
 *  - Anything under `RESUME_MIN_SECONDS` is noise from a stray timeupdate.
 *  - The last `RESUME_TAIL_SECONDS` are trimmed, so a stored position at the very
 *    end cannot fire `ended` the instant playback begins.
 *
 * Dependency-free (no React, no Supabase) so it can be unit-tested directly.
 */

export const RESUME_MIN_SECONDS = 5;
export const RESUME_FINISHED_PERCENT = 95;
export const RESUME_TAIL_SECONDS = 10;

/** The shape `/api/watch-history?film_id=` returns for one film. */
export interface WatchProgressEntry {
  progress?: number | null;
  position_seconds?: number | null;
}

export interface ResumePlan {
  /** Where playback should begin, in seconds. 0 = start from the top. */
  startAt: number;
  /** True when `startAt > 0`, i.e. this really is a resume. */
  isResuming: boolean;
}

/**
 * Where playback should start for a stored watch-history entry.
 *
 * `runtimeMinutes` is the catalogue runtime, used only to trim the tail; when it
 * is missing the stored position is trusted as-is.
 */
export function resolveResume(
  entry: WatchProgressEntry | null | undefined,
  runtimeMinutes?: number | null,
): ResumePlan {
  const position = Math.round(Number(entry?.position_seconds) || 0);
  const progress = Number(entry?.progress) || 0;
  if (!entry || position < RESUME_MIN_SECONDS) return { startAt: 0, isResuming: false };
  if (progress >= RESUME_FINISHED_PERCENT) return { startAt: 0, isResuming: false };
  const total = (Number(runtimeMinutes) || 0) * 60;
  const startAt = total > 0 ? Math.min(position, Math.max(0, total - RESUME_TAIL_SECONDS)) : position;
  return { startAt, isResuming: startAt > 0 };
}

/** `72` → `1h 12m`, `9` → `9m`. Whole minutes; null when there is nothing to say. */
export function formatMinutes(minutes: number | null | undefined): string | null {
  const value = Number(minutes);
  if (!Number.isFinite(value)) return null;
  const total = Math.round(value);
  if (total < 1) return null;
  if (total >= 60) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${total}m`;
}

/**
 * How much of the film is left, from progress × the catalogue runtime.
 * Returns null when either half of the sum is unknown — a rail that cannot do
 * the arithmetic should say nothing rather than guess.
 */
export function remainingLabel(
  runtimeMinutes: number | null | undefined,
  progressPercent: number | null | undefined,
): string | null {
  const runtime = Number(runtimeMinutes);
  const progress = Number(progressPercent);
  if (!Number.isFinite(runtime) || runtime <= 0 || !Number.isFinite(progress)) return null;
  const clamped = Math.min(Math.max(progress, 0), 100);
  const left = formatMinutes(runtime * (1 - clamped / 100));
  return left ? `${left} left` : null;
}
