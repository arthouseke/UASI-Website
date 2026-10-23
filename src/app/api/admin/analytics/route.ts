import { NextRequest, NextResponse } from 'next/server';
import { getAdminAccess } from '@/lib/adminAuth';
import { createServiceClient } from '@/lib/supabase/server';
import {
  buildDailyActivity,
  isFullCompletion,
  normalizeAnalyticsRange,
  rangeWindow,
  type AnalyticsRange,
} from '@/lib/analytics';

interface FilmRow {
  id: number;
  title: string;
  status: string;
  genres: string[] | null;
  origin_country: string | null;
  creator_id: string | null;
  created_at: string | null;
  published_at: string | null;
  arthouse: boolean;
  needs_attention_at: string | null;
}

interface PlayRow {
  id: number;
  film_id: number;
  user_id: string | null;
  session_id: string;
  watched_at: string;
}

interface ViewRow {
  id: number;
  film_id: number;
  user_id: string | null;
  creator_id: string | null;
  completion_pct: number;
  payout_whole_ksh: number;
  watched_at: string;
}

interface JobRow {
  id: number;
  film_id: number;
  status: string;
  started_at: string | null;
  finished_at: string | null;
}

interface ProfileRow {
  id: string;
  display_name: string | null;
  country: string | null;
  gender: string | null;
  date_of_birth: string | null;
  is_creator: boolean;
  created_at: string | null;
}

interface RentalRow {
  id: string;
  film_id: number;
  amount: number;
  currency: string;
  created_at: string;
  film: { creator_id: string | null; distribution_model: string | null } | null;
}

interface PayoutRow {
  user_id: string;
  period_start: string;
  period_end: string;
  total_amount: number;
  coverage_pct: number | null;
}

interface SubscriptionRow {
  status: string;
  amount: number;
  currency: string;
  current_period_end: string;
}

const RANGE_LABEL: Record<AnalyticsRange, string> = {
  '7d': 'the last 7 days',
  month: 'this month',
  all: 'all time',
};

const IN_FLIGHT = new Set(['queued', 'probing', 'queued_for_encode', 'encoding', 'packaging', 'promoting', 'queued_for_promotion']);

function inWindow(iso: string | null | undefined, since: Date | null, now: Date): boolean {
  if (!iso) return false;
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return false;
  if (time > now.getTime()) return false;
  return since ? time >= since.getTime() : true;
}

function avg(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function pct(numerator: number, denominator: number, digits = 0): number {
  if (denominator <= 0) return 0;
  const factor = 10 ** digits;
  return Math.round((numerator / denominator) * 100 * factor) / factor;
}

function round(value: number, digits = 0): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function chunks<T>(values: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size));
  return out;
}

async function readRows<T>(query: PromiseLike<{ data: T[] | null; error: { message: string } | null }>, label: string): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data || [];
}

function ageFromDob(dob: string | null, now: Date): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const month = now.getUTCMonth() - birth.getUTCMonth();
  if (month < 0 || (month === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
  return age >= 0 && age < 130 ? age : null;
}

function ageBand(dob: string | null, now: Date): string {
  const age = ageFromDob(dob, now);
  if (age == null) return 'Unknown';
  if (age < 18) return 'Under 18';
  if (age < 25) return '18–24';
  if (age < 35) return '25–34';
  if (age < 45) return '35–44';
  if (age < 55) return '45–54';
  return '55+';
}

function topCounts(map: Map<string, number>, limit = 8): { label: string; value: number }[] {
  return [...map.entries()]
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, value]) => ({ label, value }));
}

export async function GET(request: NextRequest) {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!access.superAdmin && !access.permissions.includes('overview.analytics')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const range = normalizeAnalyticsRange(request.nextUrl.searchParams.get('range'));
  const { since } = rangeWindow(range);
  const now = new Date();
  const supabase = createServiceClient();

  try {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const filmsQuery = (supabase.from('films') as any)
      .select('id,title,status,genres,origin_country,creator_id,created_at,published_at,arthouse,needs_attention_at')
      .order('created_at', { ascending: false });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let playsQuery = (supabase.from('film_plays') as any)
      .select('id,film_id,user_id,session_id,watched_at');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let viewsQuery = (supabase.from('qualifying_views') as any)
      .select('id,film_id,user_id,creator_id,completion_pct,payout_whole_ksh,watched_at');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let rentalsQuery = (supabase.from('rentals') as any)
      .select('id,film_id,amount,currency,created_at,film:films(creator_id,distribution_model)');

    if (since) {
      playsQuery = playsQuery.gte('watched_at', since.toISOString()).lt('watched_at', now.toISOString());
      viewsQuery = viewsQuery.gte('watched_at', since.toISOString()).lt('watched_at', now.toISOString());
      rentalsQuery = rentalsQuery.gte('created_at', since.toISOString()).lt('created_at', now.toISOString());
    } else {
      playsQuery = playsQuery.lte('watched_at', now.toISOString());
      viewsQuery = viewsQuery.lte('watched_at', now.toISOString());
      rentalsQuery = rentalsQuery.lte('created_at', now.toISOString());
    }

    const [
      films,
      plays,
      views,
      rentals,
      subscriptions,
      payouts,
      submissions,
      creatorApplications,
      jobs,
      config,
      creatorProfiles,
    ] = await Promise.all([
      readRows<FilmRow>(filmsQuery, 'films'),
      readRows<PlayRow>(playsQuery, 'plays'),
      readRows<ViewRow>(viewsQuery, 'qualifying views'),
      readRows<RentalRow>(rentalsQuery, 'rentals'),
      readRows<SubscriptionRow>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from('subscriptions') as any)
          .select('status,amount,currency,current_period_end')
          .eq('status', 'active')
          .gt('current_period_end', now.toISOString()),
        'subscriptions',
      ),
      readRows<PayoutRow>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from('payouts') as any)
          .select('user_id,period_start,period_end,total_amount,coverage_pct')
          .order('period_start', { ascending: false })
          .limit(2000),
        'payouts',
      ),
      readRows<{ status: string; reviewed_at: string | null; created_at: string }>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from('submissions') as any).select('status,reviewed_at,created_at'),
        'submissions',
      ),
      readRows<{ status: string; created_at: string; reviewed_at: string | null }>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from('creator_applications') as any).select('status,created_at,reviewed_at'),
        'creator applications',
      ),
      readRows<JobRow>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from('transcode_jobs') as any).select('id,film_id,status,started_at,finished_at'),
        'transcode jobs',
      ),
      readRows<{ published_rate_ksh: number; creator_pool_pct: number; coverage_pct: number | null }>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from('payout_config') as any).select('published_rate_ksh,creator_pool_pct,coverage_pct').eq('id', 1).maybeSingle()
          .then((result: { data: { published_rate_ksh: number; creator_pool_pct: number; coverage_pct: number | null } | null; error: { message: string } | null }) => ({
            data: result.data ? [result.data] : [],
            error: result.error,
          })),
        'payout config',
      ),
      readRows<ProfileRow>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from('profiles') as any)
          .select('id,display_name,country,gender,date_of_birth,is_creator,created_at')
          .eq('is_creator', true),
        'creator profiles',
      ),
    ]);

    const filmById = new Map(films.map((film) => [film.id, film]));
    const totalPlays = plays.length;
    const qualifyingViews = Math.min(views.length, totalPlays);
    const fullCompletions = Math.min(
      views.filter((view) => isFullCompletion(Number(view.completion_pct))).length,
      qualifyingViews,
    );
    const playsToQualifyDrop = totalPlays > 0 ? Math.round(((totalPlays - qualifyingViews) / totalPlays) * 100) : 0;
    const qualifyToFullDrop = qualifyingViews > 0 ? Math.round(((qualifyingViews - fullCompletions) / qualifyingViews) * 100) : 0;

    const trendDays = range === '7d' ? 7 : range === 'month' ? Math.min(now.getUTCDate(), 30) : 30;
    const trend = buildDailyActivity(trendDays, plays, views, now);

    const playsByFilm = new Map<number, number>();
    for (const play of plays) playsByFilm.set(play.film_id, (playsByFilm.get(play.film_id) || 0) + 1);

    const viewsByFilm = new Map<number, ViewRow[]>();
    for (const view of views) {
      const list = viewsByFilm.get(view.film_id) || [];
      list.push(view);
      viewsByFilm.set(view.film_id, list);
    }

    const viewerIds = [...new Set(plays.map((play) => play.user_id).filter((id): id is string => Boolean(id)))];
    const anonymousSessions = new Set(plays.filter((play) => !play.user_id).map((play) => play.session_id)).size;

    const viewerProfiles: ProfileRow[] = [];
    if (viewerIds.length > 0) {
      for (const group of chunks(viewerIds, 400)) {
        viewerProfiles.push(...await readRows<ProfileRow>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (supabase.from('profiles') as any)
            .select('id,display_name,country,gender,date_of_birth,is_creator,created_at')
            .in('id', group),
          'viewer profiles',
        ));
      }
    }
    const profileById = new Map(viewerProfiles.map((profile) => [profile.id, profile]));

    let returningIds = new Set<string>();
    if (since && viewerIds.length > 0) {
      const priorRows: { user_id: string | null }[] = [];
      for (const group of chunks(viewerIds, 400)) {
        priorRows.push(...await readRows<{ user_id: string | null }>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (supabase.from('film_plays') as any)
            .select('user_id')
            .in('user_id', group)
            .lt('watched_at', since.toISOString()),
          'prior plays',
        ));
      }
      returningIds = new Set(priorRows.map((row) => row.user_id).filter((id): id is string => Boolean(id)));
    }

    const countryCounts = new Map<string, number>();
    const genderCounts = new Map<string, number>();
    const ageCounts = new Map<string, number>();
    for (const viewerId of viewerIds) {
      const profile = profileById.get(viewerId);
      countryCounts.set(profile?.country?.trim() || 'Unknown', (countryCounts.get(profile?.country?.trim() || 'Unknown') || 0) + 1);
      genderCounts.set(profile?.gender?.trim() || 'Unknown', (genderCounts.get(profile?.gender?.trim() || 'Unknown') || 0) + 1);
      const band = ageBand(profile?.date_of_birth || null, now);
      ageCounts.set(band, (ageCounts.get(band) || 0) + 1);
    }

    const perFilm = films.map((film) => {
      const filmViews = viewsByFilm.get(film.id) || [];
      const filmPlays = playsByFilm.get(film.id) || 0;
      const filmFull = filmViews.filter((view) => isFullCompletion(Number(view.completion_pct))).length;
      const earnings = filmViews.reduce((sum, view) => sum + Number(view.payout_whole_ksh || 0), 0);
      return {
        film_id: film.id,
        title: film.title,
        status: film.status,
        creator_id: film.creator_id,
        creator_name: film.creator_id ? creatorProfiles.find((profile) => profile.id === film.creator_id)?.display_name || 'Unknown creator' : 'Unassigned',
        genres: film.genres || [],
        origin_country: film.origin_country || null,
        arthouse: film.arthouse === true,
        plays: filmPlays,
        qualifying_views: filmViews.length,
        full_completions: filmFull,
        avg_completion_pct: round(avg(filmViews.map((view) => Number(view.completion_pct) || 0)), 3),
        qualifying_rate_pct: pct(filmViews.length, filmPlays, 1),
        full_completion_rate_pct: pct(filmFull, filmViews.length, 1),
        earnings_ksh: Math.round(earnings),
      };
    }).sort((a, b) => b.plays - a.plays || b.qualifying_views - a.qualifying_views || a.title.localeCompare(b.title));

    const genreCounts = new Map<string, number>();
    const countryContentCounts = new Map<string, number>();
    for (const film of perFilm) {
      const playCount = film.plays;
      for (const genre of film.genres) {
        const label = genre?.trim() || 'Unclassified';
        genreCounts.set(label, (genreCounts.get(label) || 0) + playCount);
      }
      const country = film.origin_country?.trim() || 'Unknown';
      countryContentCounts.set(country, (countryContentCounts.get(country) || 0) + playCount);
    }

    const creatorStats = new Map<string, {
      creator_id: string;
      name: string;
      films: Set<number>;
      plays: number;
      views: number;
      completion: number[];
      earnings: number;
    }>();
    const ensureCreator = (creatorId: string | null) => {
      if (!creatorId) return null;
      let stat = creatorStats.get(creatorId);
      if (!stat) {
        stat = {
          creator_id: creatorId,
          name: creatorProfiles.find((profile) => profile.id === creatorId)?.display_name || 'Unknown creator',
          films: new Set<number>(),
          plays: 0,
          views: 0,
          completion: [],
          earnings: 0,
        };
        creatorStats.set(creatorId, stat);
      }
      return stat;
    };
    for (const film of films) {
      const stat = ensureCreator(film.creator_id);
      if (stat) stat.films.add(film.id);
    }
    for (const play of plays) {
      const stat = ensureCreator(filmById.get(play.film_id)?.creator_id || null);
      if (stat) stat.plays += 1;
    }
    for (const view of views) {
      const stat = ensureCreator(view.creator_id || filmById.get(view.film_id)?.creator_id || null);
      if (!stat) continue;
      stat.views += 1;
      stat.completion.push(Number(view.completion_pct) || 0);
      stat.earnings += Number(view.payout_whole_ksh || 0);
    }
    const totalCreatorViews = [...creatorStats.values()].reduce((sum, stat) => sum + stat.views, 0);
    const topCreators = [...creatorStats.values()]
      .filter((stat) => stat.plays > 0 || stat.views > 0)
      .sort((a, b) => b.views - a.views || b.plays - a.plays || a.name.localeCompare(b.name))
      .slice(0, 12)
      .map((stat) => ({
        creator_id: stat.creator_id,
        name: stat.name,
        films: stat.films.size,
        plays: stat.plays,
        qualifying_views: stat.views,
        avg_completion_pct: round(avg(stat.completion), 3),
        earnings_ksh: Math.round(stat.earnings),
        share_pct: pct(stat.views, totalCreatorViews, 1),
      }));
    const topCreatorShare = topCreators.slice(0, 5).reduce((sum, creator) => sum + creator.share_pct, 0);

    const rentalGross = rentals.reduce((sum, rental) => sum + Number(rental.amount || 0), 0);
    const premiereGross = rentals
      .filter((rental) => rental.film?.distribution_model === 'premiere')
      .reduce((sum, rental) => sum + Number(rental.amount || 0), 0);
    const nonPremiereGross = rentalGross - premiereGross;
    const transactionCreatorShare = rentals.reduce((sum, rental) => {
      const amount = Number(rental.amount || 0);
      const share = rental.film?.distribution_model === 'premiere' ? 0.8 : 0.75;
      return sum + Math.floor((Math.round(amount * share * 100) + 50) / 100);
    }, 0);
    const streamingEarnings = views.reduce((sum, view) => sum + Number(view.payout_whole_ksh || 0), 0);

    const payoutPeriods = [...new Set(payouts.map((payout) => payout.period_start))].sort().reverse();
    const latestPayoutPeriod = payoutPeriods[0] || null;
    const latestPayouts = latestPayoutPeriod ? payouts.filter((payout) => payout.period_start === latestPayoutPeriod) : [];
    const latestPayoutTotal = latestPayouts.reduce((sum, payout) => sum + Number(payout.total_amount || 0), 0);
    const latestCoverage = latestPayouts.find((payout) => payout.coverage_pct != null)?.coverage_pct ?? null;
    const subscriptionByCurrency = new Map<string, number>();
    for (const subscription of subscriptions) {
      subscriptionByCurrency.set(subscription.currency || 'KES', (subscriptionByCurrency.get(subscription.currency || 'KES') || 0) + Number(subscription.amount || 0));
    }

    const reviewedSubmissions = submissions.filter((submission) =>
      (submission.status === 'approved' || submission.status === 'rejected') && inWindow(submission.reviewed_at, since, now),
    );
    const approvedSubmissions = reviewedSubmissions.filter((submission) => submission.status === 'approved').length;
    const rejectedSubmissions = reviewedSubmissions.filter((submission) => submission.status === 'rejected').length;
    const pendingSubmissions = submissions.filter((submission) => submission.status === 'pending').length;

    const applicationsReviewed = creatorApplications.filter((application) =>
      (application.status === 'approved' || application.status === 'rejected') && inWindow(application.reviewed_at, since, now),
    );
    const pendingApplications = creatorApplications.filter((application) => application.status === 'pending').length;

    const latestJobByFilm = new Map<number, JobRow>();
    for (const job of jobs) {
      const current = latestJobByFilm.get(job.film_id);
      if (!current || job.id > current.id) latestJobByFilm.set(job.film_id, job);
    }
    const processingFilms = [...latestJobByFilm.values()].filter((job) => IN_FLIGHT.has(job.status)).length;
    const failedJobs = jobs.filter((job) => job.status.startsWith('failed') || job.status === 'rejected_budget');
    const inFlightJobs = jobs.filter((job) => IN_FLIGHT.has(job.status)).length;
    const promotedJobs = jobs.filter((job) => job.status === 'promoted').length;

    const publishedInRange = films.filter((film) => inWindow(film.published_at, since, now));
    const timeToPublish = publishedInRange
      .map((film) => {
        if (!film.created_at || !film.published_at) return null;
        const days = (new Date(film.published_at).getTime() - new Date(film.created_at).getTime()) / 86400000;
        return Number.isFinite(days) && days >= 0 ? days : null;
      })
      .filter((days): days is number => days != null);
    const medianTimeToPublish = median(timeToPublish);

    const statusCounts = films.reduce<Record<string, number>>((counts, film) => {
      counts[film.status] = (counts[film.status] || 0) + 1;
      return counts;
    }, {});
    const reviewStatuses = new Set(['submitted', 'approved', 'rejected']);
    const catalog = {
      total: films.length,
      published: films.filter((film) => film.status === 'published').length,
      draft: films.filter((film) => film.status === 'draft').length,
      review: films.filter((film) => reviewStatuses.has(film.status)).length,
      arthouse: films.filter((film) => film.arthouse === true).length,
      needs_attention: films.filter((film) => film.needs_attention_at != null).length,
      processing: processingFilms,
    };

    const topGenre = topCounts(genreCounts, 1)[0]?.label || null;
    const insight = totalPlays === 0
      ? `No plays recorded in ${RANGE_LABEL[range]} yet. Playback, audience, creator and revenue signals will appear here once viewers start watching.`
      : `${pct(qualifyingViews, totalPlays)}% of plays reached the qualifying threshold (30%+) and ${pct(fullCompletions, qualifyingViews || 1)}% of those finished the film.${topGenre ? ` ${topGenre} is the most-watched genre in this range.` : ''}`;

    const recentFailedJobs = failedJobs
      .sort((a, b) => b.id - a.id)
      .slice(0, 6)
      .map((job) => ({
        id: job.id,
        film_id: job.film_id,
        title: filmById.get(job.film_id)?.title || `Film ${job.film_id}`,
        status: job.status,
        finished_at: job.finished_at,
      }));

    return NextResponse.json({
      range,
      generated_at: now.toISOString(),
      playback: {
        funnel: {
          total_plays: totalPlays,
          qualifying_views: qualifyingViews,
          full_completions: fullCompletions,
          plays_to_qualify_drop_pct: playsToQualifyDrop,
          qualify_to_full_drop_pct: qualifyToFullDrop,
        },
        trend_days: trendDays,
        trend,
        insight,
      },
      content: {
        per_film: perFilm,
        top_films: perFilm.slice(0, 25),
        by_genre: topCounts(genreCounts, 10),
        by_country: topCounts(countryContentCounts, 10),
        total_films: films.length,
      },
      audience: {
        stats: {
          unique_viewers: viewerIds.length,
          new_viewers: viewerIds.filter((id) => !returningIds.has(id)).length,
          returning_viewers: viewerIds.filter((id) => returningIds.has(id)).length,
          anonymous_sessions: anonymousSessions,
          plays_per_viewer: viewerIds.length ? round(totalPlays / viewerIds.length, 1) : 0,
          total_plays: totalPlays,
        },
        by_country: topCounts(countryCounts, 10),
        by_gender: topCounts(genderCounts, 8),
        by_age: topCounts(ageCounts, 8),
      },
      creators: {
        stats: {
          total_creators: creatorProfiles.length,
          new_creators: creatorProfiles.filter((profile) => inWindow(profile.created_at, since, now)).length,
          active_creators: new Set([...creatorStats.values()].filter((stat) => stat.plays > 0 || stat.views > 0).map((stat) => stat.creator_id)).size,
          top_five_view_share_pct: round(topCreatorShare, 1),
          qualifying_views: totalCreatorViews,
        },
        top_creators: topCreators,
      },
      revenue: {
        stats: {
          published_rate_ksh: Number(config[0]?.published_rate_ksh || 45),
          creator_pool_pct: Number(config[0]?.creator_pool_pct || 0.6),
          coverage_pct: config[0]?.coverage_pct ?? latestCoverage,
          streaming_creator_earnings_ksh: Math.round(streamingEarnings),
          rental_gross_ksh: Math.round(nonPremiereGross),
          premiere_gross_ksh: Math.round(premiereGross),
          transaction_gross_ksh: Math.round(rentalGross),
          transaction_creator_share_ksh: Math.round(transactionCreatorShare),
          active_subscriptions: subscriptions.length,
        },
        subscriptions_by_currency: [...subscriptionByCurrency.entries()].map(([currency, amount]) => ({ currency, amount: Math.round(amount) })),
        payouts: {
          latest_period: latestPayoutPeriod,
          period_end: latestPayouts[0]?.period_end || null,
          total_ksh: Math.round(latestPayoutTotal),
          creators: new Set(latestPayouts.map((payout) => payout.user_id)).size,
          coverage_pct: latestCoverage,
        },
      },
      operations: {
        stats: {
          uploads_in_range: films.filter((film) => inWindow(film.created_at, since, now)).length,
          pending_submissions: pendingSubmissions,
          approved_submissions: approvedSubmissions,
          rejected_submissions: rejectedSubmissions,
          approval_rate_pct: pct(approvedSubmissions, reviewedSubmissions.length, 1),
          pending_creator_applications: pendingApplications,
          reviewed_creator_applications: applicationsReviewed.length,
          failed_transcodes: failedJobs.length,
          in_flight_transcodes: inFlightJobs,
          promoted_transcodes: promotedJobs,
          median_time_to_publish_days: medianTimeToPublish == null ? null : round(medianTimeToPublish, 1),
        },
        catalog,
        status_counts: statusCounts,
        recent_failed_jobs: recentFailedJobs,
      },
    });
  } catch (error) {
    console.error('[admin/analytics]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Unable to load analytics.' }, { status: 500 });
  }
}
