import { NextRequest, NextResponse } from 'next/server';
import { requireStudioCaller, monthStart, filmScopeQuery, getPublishedRate } from '@/lib/studio-server';
import { createServiceClient } from '@/lib/supabase/server';

// GET /api/studio/overview
// Creator dashboard snapshot: month stat strip + estimated payout + recent
// activity + "your films" teaser (spec §3). Always scoped to the caller's films.
export async function GET(request: NextRequest) {
  const supabase = createServiceClient();
  const caller = await requireStudioCaller(request);
  if (caller instanceof Response) return caller;

  const start = monthStart();
  const now = new Date();

  // Own films — id, title, poster, status, arthouse
  const { data: films } = await filmScopeQuery(supabase, caller, 'id,title,poster_url,status,arthouse,runtime,creator_id')
    .order('created_at', { ascending: false });

  const ids = (films || []).map((f: any) => f.id);
  const idIn = ids.length ? ids : [-1];

  // Qualifying views this month across the films
  const { data: qvs } = await (supabase.from('qualifying_views') as any)
    .select('id, completion_pct, payout_whole_ksh, watched_at')
    .in('film_id', idIn)
    .gte('watched_at', start.toISOString())
    .lt('watched_at', now.toISOString());

  const qualifyingViews = (qvs || []).length;
  const avgCompletion = qualifyingViews
    ? (qvs as any[]).reduce((a, v) => a + Number(v.completion_pct), 0) / qualifyingViews
    : 0;
  const earningsThisMonth = (qvs || []).reduce((s: number, v: any) => s + Number(v.payout_whole_ksh || 0), 0);

  // Rental/premiere fixed-split tx this month (creator share)
  const { data: rentals } = await supabase
    .from('rentals')
    .select('amount, film:films(creator_id, distribution_model)')
    .in('film_id', idIn)
    .gte('created_at', start.toISOString())
    .lt('created_at', now.toISOString());
  let txThisMonth = 0;
  for (const r of (rentals || []) as any[]) {
    if (r.film?.creator_id !== caller.userId) continue;
    const pct = r.film?.distribution_model === 'premiere' ? 0.8 : 0.75;
    txThisMonth += Math.floor((Math.round(Number(r.amount || 0) * pct * 100) + 50) / 100);
  }

  const filmsLive = (films || []).filter((f: any) => f.status === 'published').length;
  const standardsMet = (films || []).filter((f: any) => f.arthouse === true).length;

  const rate = await getPublishedRate(supabase);
  const { data: cfg } = await (supabase.from('payout_config') as any).select('coverage_pct').eq('id', 1).maybeSingle();

  // Recent activity feed
  const recent: { type: string; label: string; at: string }[] = [];
  const { data: qvRecent } = await (supabase.from('qualifying_views') as any)
    .select('watched_at, completion_pct, film:films(title)')
    .in('film_id', idIn)
    .order('watched_at', { ascending: false })
    .limit(3);
  for (const v of (qvRecent || []) as any[]) {
    recent.push({ type: 'qualifying', label: `New qualifying view on “${v.film?.title || 'film'}” at ${Math.round(Number(v.completion_pct) * 100)}% complete`, at: v.watched_at });
  }
  const { data: playsRecent } = await (supabase.from('film_plays') as any)
    .select('watched_at, film:films(title)')
    .in('film_id', idIn)
    .order('watched_at', { ascending: false })
    .limit(3);
  for (const p of (playsRecent || []) as any[]) {
    recent.push({ type: 'play', label: `New play on “${p.film?.title || 'film'}”`, at: p.watched_at });
  }
  const { data: jobsRecent } = await (supabase.from('transcode_jobs') as any)
    .select('finished_at, status, film:films(title)')
    .in('film_id', idIn)
    .eq('status', 'promoted')
    .order('finished_at', { ascending: false })
    .limit(2);
  for (const j of (jobsRecent || []) as any[]) {
    recent.push({ type: 'processed', label: `“${j.film?.title || 'Film'}” finished processing and is now streaming`, at: j.finished_at });
  }
  recent.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const recentActivity = recent.slice(0, 8);

  return NextResponse.json({
    period: { start: start.toISOString(), end: now.toISOString() },
    stats: {
      qualifying_views: qualifyingViews,
      avg_completion_pct: Math.round(avgCompletion * 1000) / 1000,
      films_live: filmsLive,
      standards_met: standardsMet,
    },
    estimated_payout_this_month: Math.round(earningsThisMonth + txThisMonth),
    streaming_earnings_this_month: Math.round(earningsThisMonth),
    transaction_earnings_this_month: Math.round(txThisMonth),
    published_rate_ksh: rate,
    coverage_active: cfg?.coverage_pct != null && cfg.coverage_pct < 1,
    recent_activity: recentActivity,
    films_teaser: (films || []).slice(0, 3).map((f: any) => ({
      id: f.id, title: f.title, poster_url: f.poster_url, status: f.status, standard_met: f.arthouse === true,
    })),
  });
}