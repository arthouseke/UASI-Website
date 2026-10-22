import { createServiceClient } from '@/lib/supabase/server';

// Server-side profile summary. The subscriber profile used to download the full
// 289-film catalogue and every join just to render a handful of cards; this
// loader fetches only the films the member actually touched.

export interface ProfileFilm {
  id: number;
  title: string;
  year: string;
  poster: string;
  hero: string;
  runtime: number | null;
  genres: string[];
  type: string | null;
  progress?: number;
  watchedAt?: string;
}

export interface ProfileBundle {
  profile: {
    display_name: string;
    avatar_url: string | null;
    bio: string;
    gender: string;
    date_of_birth: string;
    country: string;
    is_creator: boolean;
    is_admin: boolean;
    super_admin: boolean;
    created_at: string | null;
    notification_prefs: Record<string, { email?: boolean; sms?: boolean }>;
  };
  email: string;
  subscription: { plan: string; status: string; current_period_end: string; currency: string; amount: number } | null;
  stats: { started: number; completed: number; list: number; hours: number };
  continueWatching: ProfileFilm[];
  myList: ProfileFilm[];
}

interface FilmRow {
  id: number;
  title: string;
  year: string | null;
  poster_url: string | null;
  poster_promo_url: string | null;
  hero_url: string | null;
  landscape_poster_url: string | null;
  runtime: number | null;
  genres: string[] | null;
  film_type: string | null;
}

function toCard(row: FilmRow): ProfileFilm {
  return {
    id: row.id,
    title: row.title,
    year: row.year || '',
    poster: row.poster_url || row.poster_promo_url || row.landscape_poster_url || row.hero_url || '',
    hero: row.hero_url || row.landscape_poster_url || row.poster_url || '',
    runtime: row.runtime ?? null,
    genres: row.genres || [],
    type: row.film_type || null,
  };
}

export async function getProfileBundle(userId: string, email: string): Promise<ProfileBundle> {
  const service = createServiceClient();

  const { data: profile } = await (service.from('profiles') as unknown as {
    select: (cols: string) => {
      eq: (col: string, value: string) => { maybeSingle: () => Promise<{ data: Record<string, unknown> | null }> };
    };
  })
    .select('display_name, avatar_url, bio, gender, date_of_birth, country, is_creator, is_admin, super_admin, created_at, notification_prefs')
    .eq('id', userId)
    .maybeSingle();

  const [subscriptionResult, { data: listRows }, { data: historyRows }] = await Promise.all([
    service
      .from('subscriptions')
      .select('plan, status, current_period_end, currency, amount')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    (service.from('watchlist') as unknown as {
      select: (cols: string) => {
        eq: (col: string, value: string) => {
          order: (col: string, opts: { ascending: boolean }) => Promise<{ data: Array<{ film_id: number }> | null }>;
        };
      };
    })
      .select('film_id')
      .eq('user_id', userId)
      .order('added_at', { ascending: false }),
    (service.from('watch_history') as unknown as {
      select: (cols: string) => {
        eq: (col: string, value: string) => {
          order: (col: string, opts: { ascending: boolean }) => Promise<{ data: Array<{ film_id: number; progress: number; watched_at: string }> | null }>;
        };
      };
    })
      .select('film_id, progress, watched_at')
      .eq('user_id', userId)
      .order('watched_at', { ascending: false }),
  ]);

  const subscription = subscriptionResult.data as {
    plan: string;
    status: string;
    current_period_end: string;
    currency: string;
    amount: number;
  } | null;

  const history = new Map<number, { progress: number; watched_at: string }>();
  for (const row of historyRows || []) {
    if (!history.has(row.film_id)) history.set(row.film_id, { progress: Number(row.progress) || 0, watched_at: row.watched_at });
  }

  const ids = [...new Set([...(listRows || []).map((r) => r.film_id), ...history.keys()])];
  let films: FilmRow[] = [];
  if (ids.length > 0) {
    const { data } = await (service.from('films') as unknown as {
      select: (cols: string) => {
        in: (col: string, values: number[]) => Promise<{ data: FilmRow[] | null }>;
      };
    })
      .select('id, title, year, poster_url, poster_promo_url, hero_url, landscape_poster_url, runtime, genres, film_type')
      .in('id', ids);
    films = data || [];
  }
  const byId = new Map(films.map((row) => [row.id, toCard(row)]));

  const continueWatching: ProfileFilm[] = [];
  for (const [filmId, entry] of history) {
    const card = byId.get(filmId);
    if (!card || entry.progress <= 0 || entry.progress >= 100) continue;
    continueWatching.push({ ...card, progress: entry.progress, watchedAt: entry.watched_at });
    if (continueWatching.length >= 8) break;
  }

  const myList = (listRows || [])
    .map((row) => byId.get(row.film_id))
    .filter((card): card is ProfileFilm => Boolean(card))
    .slice(0, 12);

  let minutes = 0;
  for (const [filmId, entry] of history) {
    const runtime = byId.get(filmId)?.runtime;
    if (runtime && Number.isFinite(runtime)) minutes += runtime * (Math.min(entry.progress, 100) / 100);
  }

  return {
    profile: {
      display_name: String(profile?.display_name || ''),
      avatar_url: (profile?.avatar_url as string | null) || null,
      bio: String(profile?.bio || ''),
      gender: String(profile?.gender || ''),
      date_of_birth: String(profile?.date_of_birth || ''),
      country: String(profile?.country || ''),
      is_creator: profile?.is_creator === true,
      is_admin: profile?.is_admin === true,
      super_admin: profile?.super_admin === true,
      created_at: (profile?.created_at as string | null) || null,
      notification_prefs: (profile?.notification_prefs as Record<string, { email?: boolean; sms?: boolean }>) || {},
    },
    email,
    subscription: subscription
      ? {
          plan: subscription.plan,
          status: subscription.status,
          current_period_end: subscription.current_period_end,
          currency: subscription.currency,
          amount: Number(subscription.amount) || 0,
        }
      : null,
    stats: {
      started: history.size,
      completed: [...history.values()].filter((entry) => entry.progress >= 90).length,
      list: (listRows || []).length,
      hours: Math.round((minutes / 60) * 10) / 10,
    },
    continueWatching,
    myList,
  };
}
