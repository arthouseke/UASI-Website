/** Shared analytics vocabulary for Studio and Admin. */

export type AnalyticsRange = '7d' | 'month' | 'all';

export const ANALYTICS_RANGES: { key: AnalyticsRange; label: string }[] = [
  { key: '7d', label: '7 days' },
  { key: 'month', label: 'This month' },
  { key: 'all', label: 'All time' },
];

export function normalizeAnalyticsRange(value: string | null): AnalyticsRange {
  return value === '7d' || value === 'month' || value === 'all' ? value : 'all';
}

/** Inclusive start of the current month (UTC). */
export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
}

/** Convert a range param into `{ since: Date | null }`. */
export function rangeWindow(range: string | null, now = new Date()): { since: Date | null } {
  if (range === '7d') return { since: new Date(now.getTime() - 7 * 24 * 3600 * 1000) };
  if (range === 'month') return { since: monthStart(now) };
  return { since: null };
}

/** True if a completion percentage means a full completion (99.9%+). */
export function isFullCompletion(completionPct: number): boolean {
  return completionPct >= 0.999;
}

export interface DailyActivityPoint {
  day: string;
  plays: number;
  qualifying_views: number;
  full_completions: number;
}

/**
 * Daily buckets for the trailing `days` window. Dates are UTC days; the final
 * bucket includes today. Callers pass rows already filtered to the range.
 */
export function buildDailyActivity(
  days: number,
  plays: { watched_at: string }[],
  views: { watched_at: string; completion_pct: number }[],
  now = new Date(),
): DailyActivityPoint[] {
  const buckets: DailyActivityPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const start = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    buckets.push({
      day: start.toISOString().slice(0, 10),
      plays: 0,
      qualifying_views: 0,
      full_completions: 0,
    });
  }

  const index = new Map(buckets.map((b) => [b.day, b]));
  const dayKey = (iso: string) => new Date(iso).toISOString().slice(0, 10);

  for (const p of plays) {
    const hit = index.get(dayKey(p.watched_at));
    if (hit) hit.plays += 1;
  }
  for (const v of views) {
    const hit = index.get(dayKey(v.watched_at));
    if (!hit) continue;
    hit.qualifying_views += 1;
    if (isFullCompletion(Number(v.completion_pct))) hit.full_completions += 1;
  }

  return buckets;
}
