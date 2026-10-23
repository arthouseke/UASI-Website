import { NextResponse } from 'next/server';
import { getAdminAccess } from '@/lib/adminAuth';
import { createServiceClient } from '@/lib/supabase/server';
import { buildDailyActivity, isFullCompletion } from '@/lib/analytics';

interface FilmRow {
  id: number;
  title: string;
  status: string;
  creator_id: string | null;
  created_at: string | null;
  published_at: string | null;
  arthouse: boolean;
  needs_attention_at: string | null;
}

interface PlayRow {
  film_id: number;
  user_id: string | null;
  watched_at: string;
}

interface ViewRow {
  film_id: number;
  completion_pct: number;
  payout_whole_ksh: number;
  watched_at: string;
}

interface JobRow {
  id: number;
  film_id: number;
  status: string;
  finished_at: string | null;
}

interface PayoutRow {
  total_amount: number;
  period_start: string;
  coverage_pct: number | null;
}

interface AttentionItem {
  key: string;
  label: string;
  count: number;
  detail: string;
  href: string;
  capability: 'films' | 'submissions' | 'creators' | 'payouts';
  severity: 'high' | 'medium' | 'low';
}

const IN_FLIGHT = new Set(['queued', 'probing', 'queued_for_encode', 'encoding', 'packaging', 'promoting', 'queued_for_promotion']);
const DAY = 86400000;

function delta(cur: number, prev: number) {
  if (prev > 0) {
    const pct = Math.round(((cur - prev) / prev) * 100);
    if (pct === 0) return { dir: 'flat' as const, pct: null };
    return { dir: pct > 0 ? 'up' as const : 'down' as const, pct: Math.abs(pct) };
  }
  return { dir: cur > 0 ? 'up' as const : 'flat' as const, pct: null };
}

function inRange(iso: string | null | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const time = new Date(iso).getTime();
  return Number.isFinite(time) && time >= start.getTime() && time < end.getTime();
}

function uniqueUsers(rows: PlayRow[]): Set<string> {
  return new Set(rows.map((row) => row.user_id).filter((id): id is string => Boolean(id)));
}

export async function GET() {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!access.superAdmin && !access.permissions.includes('overview.dashboard')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const can = (permission: string) => access.superAdmin || access.permissions.includes(permission);
  const capabilities = {
    films: can('content.films'),
    submissions: can('trust.submissions'),
    creators: can('people.creators'),
    payouts: can('money.payouts'),
    analytics: can('overview.analytics'),
    people: can('people.people'),
    homepage: can('content.homepage_sections'),
    firstDraft: can('content.first_draft'),
    team: access.superAdmin,
  };

  const admin = createServiceClient();
  const now = new Date();
  const nowTime = now.getTime();
  const weekStart = new Date(nowTime - 7 * DAY);
  const priorWeekStart = new Date(nowTime - 14 * DAY);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const priorMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filmsQuery = (admin.from('films') as any)
    .select('id,title,status,creator_id,created_at,published_at,arthouse,needs_attention_at')
    .order('created_at', { ascending: false });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const playsQuery = (admin.from('film_plays') as any)
    .select('film_id,user_id,watched_at')
    .gte('watched_at', priorWeekStart.toISOString())
    .lt('watched_at', now.toISOString());

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const viewsQuery = (admin.from('qualifying_views') as any)
    .select('film_id,completion_pct,payout_whole_ksh,watched_at')
    .gte('watched_at', priorWeekStart.toISOString())
    .lt('watched_at', now.toISOString());

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const submissionsQuery = (admin.from('submissions') as any).select('status');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const applicationsQuery = (admin.from('creator_applications') as any).select('status');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const jobsQuery = (admin.from('transcode_jobs') as any).select('id,film_id,status,finished_at');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const payoutsQuery = (admin.from('payouts') as any)
    .select('total_amount,period_start,coverage_pct')
    .gte('period_start', priorMonthStart.toISOString())
    .lt('period_start', nextMonth.toISOString())
    .order('period_start', { ascending: false });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subscriptionsQuery = (admin.from('subscriptions') as any)
    .select('id')
    .eq('status', 'active')
    .gt('current_period_end', now.toISOString());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const creatorsQuery = (admin.from('profiles') as any)
    .select('id', { count: 'exact', head: true })
    .eq('is_creator', true);

  const [filmsRes, playsRes, viewsRes, submissionsRes, applicationsRes, jobsRes, payoutsRes, subscriptionsRes, creatorsRes] = await Promise.all([
    filmsQuery,
    playsQuery,
    viewsQuery,
    submissionsQuery,
    applicationsQuery,
    jobsQuery,
    payoutsQuery,
    subscriptionsQuery,
    creatorsQuery,
  ]);

  const firstError = [
    filmsRes.error, playsRes.error, viewsRes.error, submissionsRes.error,
    applicationsRes.error, jobsRes.error, payoutsRes.error, subscriptionsRes.error,
    creatorsRes.error,
  ].find(Boolean);
  if (firstError) {
    console.error('[admin/overview]', firstError.message);
    return NextResponse.json({ error: 'Unable to load the dashboard.' }, { status: 500 });
  }

  const films: FilmRow[] = filmsRes.data || [];
  const plays: PlayRow[] = playsRes.data || [];
  const views: ViewRow[] = viewsRes.data || [];
  const submissions: { status: string }[] = submissionsRes.data || [];
  const applications: { status: string }[] = applicationsRes.data || [];
  const jobs: JobRow[] = jobsRes.data || [];
  const payouts: PayoutRow[] = payoutsRes.data || [];
  const activeSubscriptions = subscriptionsRes.count || (subscriptionsRes.data || []).length;
  const creators = creatorsRes.count || 0;

  const currentWeekPlays = plays.filter((play) => inRange(play.watched_at, weekStart, now));
  const priorWeekPlays = plays.filter((play) => inRange(play.watched_at, priorWeekStart, weekStart));
  const currentWeekViews = views.filter((view) => inRange(view.watched_at, weekStart, now));
  const priorWeekViews = views.filter((view) => inRange(view.watched_at, priorWeekStart, weekStart));
  const currentWeekUploads = films.filter((film) => inRange(film.created_at, weekStart, now)).length;
  const priorWeekUploads = films.filter((film) => inRange(film.created_at, priorWeekStart, weekStart)).length;

  const currentViewers = uniqueUsers(currentWeekPlays).size;
  const priorViewers = uniqueUsers(priorWeekPlays).size;
  const currentEarnings = currentWeekViews.reduce((sum, view) => sum + Number(view.payout_whole_ksh || 0), 0);
  const priorEarnings = priorWeekViews.reduce((sum, view) => sum + Number(view.payout_whole_ksh || 0), 0);

  const payoutsThisMonth = payouts
    .filter((payout) => inRange(payout.period_start, monthStart, nextMonth))
    .reduce((sum, payout) => sum + Number(payout.total_amount || 0), 0);
  const payoutsPriorMonth = payouts
    .filter((payout) => inRange(payout.period_start, priorMonthStart, monthStart))
    .reduce((sum, payout) => sum + Number(payout.total_amount || 0), 0);

  const pendingSubmissions = submissions.filter((submission) => submission.status === 'pending').length;
  const pendingApplications = applications.filter((application) => application.status === 'pending').length;
  const failedJobs = jobs.filter((job) => job.status.startsWith('failed') || job.status === 'rejected_budget');
  const inFlightJobs = jobs.filter((job) => IN_FLIGHT.has(job.status));
  const needsAttention = films.filter((film) => film.needs_attention_at != null).length;
  const drafts = films.filter((film) => film.status === 'draft').length;
  const submittedFilms = films.filter((film) => film.status === 'submitted').length;
  const approvedFilms = films.filter((film) => film.status === 'approved').length;
  const publishedFilms = films.filter((film) => film.status === 'published').length;

  const allActions: AttentionItem[] = [
    { key: 'submissions', label: 'Submissions to review', count: pendingSubmissions, detail: 'Waiting for a decision', href: '/admin/submissions', capability: 'submissions', severity: 'high' },
    { key: 'transcodes', label: 'Failed transcodes', count: failedJobs.length, detail: 'A film may be stuck', href: '/admin/films', capability: 'films', severity: 'high' },
    { key: 'quality', label: 'Films flagged for attention', count: needsAttention, detail: 'Needs a quality check', href: '/admin/films', capability: 'films', severity: 'high' },
    { key: 'applications', label: 'Creator applications', count: pendingApplications, detail: 'Waiting for approval', href: '/admin/creators', capability: 'creators', severity: 'medium' },
    { key: 'drafts', label: 'Draft films', count: drafts, detail: 'Not submitted yet', href: '/admin/films', capability: 'films', severity: 'low' },
    { key: 'processing', label: 'Transcodes in flight', count: inFlightJobs.length, detail: 'Processing now', href: '/admin/films', capability: 'films', severity: 'low' },
  ];
  const severityOrder: Record<AttentionItem['severity'], number> = { high: 0, medium: 1, low: 2 };
  const actions = allActions
    .filter((action) => action.count > 0 && capabilities[action.capability])
    .sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || b.count - a.count)
    .map(({ key, label, count, detail, href, severity }) => ({ key, label, count, detail, href, severity }));
  const attentionTotal = actions.reduce((sum, action) => sum + action.count, 0);

  const trend = buildDailyActivity(
    14,
    plays.filter((play) => inRange(play.watched_at, new Date(nowTime - 14 * DAY), now)).map((play, index) => ({
      id: index,
      film_id: 0,
      user_id: play.user_id,
      session_id: '',
      watched_at: play.watched_at,
    })),
    views.filter((view) => inRange(view.watched_at, new Date(nowTime - 14 * DAY), now)).map((view, index) => ({
      id: index,
      film_id: view.film_id,
      user_id: null,
      creator_id: null,
      completion_pct: Number(view.completion_pct),
      payout_whole_ksh: Number(view.payout_whole_ksh),
      watched_at: view.watched_at,
    })),
    now,
  ).map((point) => ({ day: point.day, plays: point.plays, qualifying_views: point.qualifying_views }));

  const filmById = new Map(films.map((film) => [film.id, film]));
  const playsByFilm = new Map<number, number>();
  const viewsByFilm = new Map<number, number>();
  const earningsByFilm = new Map<number, number>();
  for (const play of currentWeekPlays) playsByFilm.set(play.film_id, (playsByFilm.get(play.film_id) || 0) + 1);
  for (const view of currentWeekViews) {
    viewsByFilm.set(view.film_id, (viewsByFilm.get(view.film_id) || 0) + 1);
    earningsByFilm.set(view.film_id, (earningsByFilm.get(view.film_id) || 0) + Number(view.payout_whole_ksh || 0));
  }
  const topFilms = [...new Set([...playsByFilm.keys(), ...viewsByFilm.keys()])]
    .filter((filmId) => filmId > 0)
    .map((filmId) => ({
      film_id: filmId,
      title: filmById.get(filmId)?.title || `Film ${filmId}`,
      plays: playsByFilm.get(filmId) || 0,
      qualifying_views: viewsByFilm.get(filmId) || 0,
      earnings_ksh: capabilities.payouts ? Math.round(earningsByFilm.get(filmId) || 0) : null,
    }))
    .sort((a, b) => b.qualifying_views - a.qualifying_views || b.plays - a.plays || a.title.localeCompare(b.title))
    .slice(0, 6);

  const latestPayoutPeriod = payouts[0]?.period_start || null;
  const latestPayouts = latestPayoutPeriod ? payouts.filter((payout) => payout.period_start === latestPayoutPeriod) : [];

  return NextResponse.json({
    generated_at: now.toISOString(),
    capabilities,
    attention: {
      total: attentionTotal,
      actions,
    },
    pulse: {
      plays_7d: currentWeekPlays.length,
      plays_prior_7d: priorWeekPlays.length,
      plays_delta: delta(currentWeekPlays.length, priorWeekPlays.length),
      qualifying_views_7d: currentWeekViews.length,
      qualifying_views_prior_7d: priorWeekViews.length,
      qualifying_views_delta: delta(currentWeekViews.length, priorWeekViews.length),
      active_viewers_7d: currentViewers,
      active_viewers_prior_7d: priorViewers,
      active_viewers_delta: delta(currentViewers, priorViewers),
      creator_earnings_7d_ksh: capabilities.payouts ? Math.round(currentEarnings) : null,
      creator_earnings_prior_7d_ksh: capabilities.payouts ? Math.round(priorEarnings) : null,
      creator_earnings_delta: capabilities.payouts ? delta(currentEarnings, priorEarnings) : null,
      uploads_7d: currentWeekUploads,
      uploads_prior_7d: priorWeekUploads,
      uploads_delta: delta(currentWeekUploads, priorWeekUploads),
      full_completions_7d: currentWeekViews.filter((view) => isFullCompletion(Number(view.completion_pct))).length,
      active_subscriptions: capabilities.payouts ? activeSubscriptions : null,
      creators,
      published_films: publishedFilms,
      pending_actions: attentionTotal,
    },
    activity: trend,
    catalogue: {
      total: films.length,
      published: publishedFilms,
      draft: drafts,
      submitted: submittedFilms,
      approved: approvedFilms,
      arthouse: films.filter((film) => film.arthouse === true).length,
      needs_attention: needsAttention,
      processing: new Set(inFlightJobs.map((job) => job.film_id)).size,
      failed_jobs: capabilities.films ? failedJobs.length : null,
      in_flight_jobs: capabilities.films ? inFlightJobs.length : null,
    },
    top_films_7d: topFilms,
    settlements: capabilities.payouts ? {
      latest_period: latestPayoutPeriod,
      latest_total_ksh: Math.round(latestPayouts.reduce((sum, payout) => sum + Number(payout.total_amount || 0), 0)),
      latest_coverage_pct: latestPayouts.find((payout) => payout.coverage_pct != null)?.coverage_pct ?? null,
      payouts_this_month_ksh: Math.round(payoutsThisMonth),
      payouts_prior_month_ksh: Math.round(payoutsPriorMonth),
      payouts_delta: delta(payoutsThisMonth, payoutsPriorMonth),
    } : null,
  });
}
