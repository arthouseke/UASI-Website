'use client';

import { createClient } from '@/lib/supabase/client';

// Studio destinations now live in one place (routes, not a view state) — the
// old `view` union is kept as an alias so the views' callbacks read unchanged.
// `upload` maps to /studio/films/new.
export type { StudioView as StatsView } from '@/lib/studioNav';

// Client fetch for Studio APIs — attaches the session Bearer token.
export async function studioFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status}). Try again.`;
    try { const j = await res.json(); if (j?.error) message = j.error; } catch { /* keep default */ }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

// ── Shared types (shapes returned by /api/studio/*) ───────────────────────────

export interface OverviewData {
  period: { start: string; end: string };
  stats: { qualifying_views: number; avg_completion_pct: number; films_live: number; standards_met: number };
  estimated_payout_this_month: number;
  streaming_earnings_this_month: number;
  transaction_earnings_this_month: number;
  published_rate_ksh: number;
  coverage_active: boolean;
  recent_activity: { type: string; label: string; at: string }[];
  films_teaser: { id: number; title: string; poster_url: string | null; status: string; standard_met: boolean }[];
}

export interface StudioFilm {
  id: number; title: string; slug: string | null; year: string | null;
  poster_url: string | null; status: string;
  phase: 'live' | 'processing' | 'needs_attention' | 'review' | 'draft';
  standard_met: boolean; upload_date: string;
  updated_at: string | null; release_at: string | null;
  /** True only when the public film page would actually resolve right now. */
  released: boolean;
  needs_attention_reason: string | null; needs_attention_at: string | null;
  /** The reviewer's note on the most recent rejection, when there is one. */
  review_note: string | null;
  qualifying_views: number; plays: number; avg_completion_pct: number;
  earned_this_month: number;
}

export interface AnalyticsData {
  range: string;
  funnel: { total_plays: number; qualifying_views: number; full_completions: number; plays_to_qualify_drop_pct: number; qualify_to_full_drop_pct: number };
  trend: { day: string; qualifying_views: number }[];
  per_film: { film_id: number; title: string; plays: number; qualifying_views: number; full_completions: number; avg_completion_pct: number }[];
  insight: string;
}

export interface RevenueData {
  published_rate_ksh: number;
  stats: { published_rate_ksh: number; films_currently_earning: number; qualifying_views_this_month: number };
  earned_so_far_this_month: number;
  streaming_earned_this_month: number;
  rental_earned_this_month: number;
  premiere_earned_this_month: number;
  coverage_status: string;
  coverage_active: boolean;
  per_film: { film_id: number; title: string; poster_url: string | null; standard_met: boolean; earned_this_month: number; qualifying_views: number }[];
}

export interface SettingsData {
  profile: { display_name: string; bio: string; avatar_url: string | null; email: string | null; public_page_url: string | null };
  payout: { method: 'mpesa' | 'bank'; mpesa_phone: string; bank_name: string; bank_account_name: string; bank_account_number: string; kra_pin: string };
  notifications: { key: string; email: boolean; sms: boolean }[];
  creator_agreement: { available: boolean };
}

// ── Formatting / display helpers (numbers always Plex Mono) ───────────────────

export const fmtKsh = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 0 });

export const fmtPct = (n: number) => `${Math.round(n * 100)}%`;

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}