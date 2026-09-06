import { NextRequest, NextResponse } from 'next/server';
import { requireStudioCaller, monthStart, filmScopeQuery, getPublishedRate } from '@/lib/studio-server';
import { createServiceClient } from '@/lib/supabase/server';

// GET /api/studio/revenue
// Flat-rate revenue model (spec §6): KSh 45 per qualifying view scaled by %
// watched, rounded to the nearest shilling. Money-only stats. No pool-share
// or creator-score concepts.
export async function GET(request: NextRequest) {
  const supabase = createServiceClient();
  const caller = await requireStudioCaller(request);
  if (caller instanceof Response) return caller;

  const start = monthStart();
  const now = new Date();

  // Own films (or all for admin)
  const { data: films } = await filmScopeQuery(supabase, caller, 'id,title,poster_url,arthouse')
    .order('created_at', { ascending: false });
  const ids = (films || []).map((f: any) => f.id);
  const idIn = ids.length ? ids : [-1];

  // Qualifying-view ledger for the month
  const { data: qvs } = await (supabase.from('qualifying_views') as any)
    .select('id, film_id, completion_pct, payout_whole_ksh, watched_at')
    .in('film_id', idIn)
    .gte('watched_at', start.toISOString())
    .lt('watched_at', now.toISOString());

  const qvList: any[] = qvs || [];
  const rate = await getPublishedRate(supabase);
  const { data: cfg } = await (supabase.from('payout_config') as any).select('coverage_pct').eq('id', 1).maybeSingle();

  // Rental / premiere fixed-split tx this month
  const { data: rentals } = await supabase
    .from('rentals')
    .select('amount, film:films(creator_id, distribution_model)')
    .gte('created_at', start.toISOString())
    .lt('created_at', now.toISOString());
  let streamingTotal = 0;
  let rentalTotal = 0;
  let premiereTotal = 0;
  for (const r of (rentals || []) as any[]) {
    if (!caller.isAdmin && r.film?.creator_id !== caller.userId) continue;
    const amt = Number(r.amount || 0);
    if (r.film?.distribution_model === 'premiere') { premiereTotal += amt * 0.8; }
    else { rentalTotal += amt * 0.75; }
  }
  streamingTotal = qvList.reduce((s: number, v: any) => s + Number(v.payout_whole_ksh || 0), 0);

  // Per-film earned this month (from real per-view sums, not avg approximation)
  const perFilm = (films || []).map((f: any) => {
    const rows = qvList.filter((v: any) => v.film_id === f.id);
    return {
      film_id: f.id,
      title: f.title,
      poster_url: f.poster_url,
      standard_met: f.arthouse === true,
      earned_this_month: Math.round(rows.reduce((s: number, v: any) => s + Number(v.payout_whole_ksh || 0), 0)),
      qualifying_views: rows.length,
    };
  }).filter((f: any) => f.earned_this_month > 0 || f.qualifying_views > 0);

  const filmsEarning = perFilm.filter((f: any) => f.earned_this_month > 0).length;
  const qualifyingViewsThisMonth = qvList.length;
  const earnedSoFar = Math.round(streamingTotal + rentalTotal + premiereTotal);

  // Proactive coverage-status line: shown even when nothing is wrong.
  const coverageActive = cfg?.coverage_pct != null && cfg.coverage_pct < 1;
  const coverageStatus = coverageActive
    ? `Paid at about ${Math.round(Number(cfg.coverage_pct) * 100)}% of the published rate this month (coverage adjustment active).`
    : 'Paid at full published rate this month — no coverage adjustment active.';

  return NextResponse.json({
    published_rate_ksh: rate,
    stats: {
      published_rate_ksh: rate,
      films_currently_earning: filmsEarning,
      qualifying_views_this_month: qualifyingViewsThisMonth,
    },
    earned_so_far_this_month: earnedSoFar,
    streaming_earned_this_month: Math.round(streamingTotal),
    rental_earned_this_month: Math.round(rentalTotal),
    premiere_earned_this_month: Math.round(premiereTotal),
    coverage_status: coverageStatus,
    coverage_active: coverageActive,
    per_film: perFilm,
  });
}