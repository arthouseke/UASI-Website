import { NextRequest, NextResponse } from 'next/server';
import { requireStudioCaller, rangeWindow, filmScopeQuery, isFullCompletion } from '@/lib/studio-server';
import { createServiceClient } from '@/lib/supabase/server';

// GET /api/studio/analytics?range=7d|month|all
// Engagement/audience metrics — entirely separate from money (spec §5).
//   funnel: total_plays → qualifying_views (>=30%) → full_completions
//   trend:  daily qualifying views across the trailing 7 days
//   per_film table + funnel_dropoff_* labelled.
export async function GET(request: NextRequest) {
  const supabase = createServiceClient();
  const caller = await requireStudioCaller(request);
  if (caller instanceof Response) return caller;

  const requestedRange = request.nextUrl.searchParams.get('range');
  const range = requestedRange === '7d' || requestedRange === 'month' || requestedRange === 'all' ? requestedRange : 'all';
  const { since } = rangeWindow(range);
  const now = new Date();

  // Own films
  const { data: films } = await filmScopeQuery(supabase, caller, 'id,title,runtime')
    .order('created_at', { ascending: false });
  const ids = (films || []).map((f: any) => f.id);
  const idIn = ids.length ? ids : [-1];

  // Base builders
  let playsQ = (supabase.from('film_plays') as any).select('id, watched_at, film_id').in('film_id', idIn);
  let qvQ = (supabase.from('qualifying_views') as any).select('id, completion_pct, watched_at, film_id').in('film_id', idIn);
  if (since) { playsQ = playsQ.gte('watched_at', since.toISOString()).lt('watched_at', now.toISOString()); qvQ = qvQ.gte('watched_at', since.toISOString()).lt('watched_at', now.toISOString()); }

  const [{ data: plays }, { data: qvs }] = await Promise.all([playsQ, qvQ]);
  const playsList: any[] = plays || [];
  const qvList: any[] = qvs || [];

  const totalPlays = playsList.length;
  // Keep the funnel monotonic even if historical/session data is inconsistent.
  const qualifyingViews = Math.min(qvList.length, totalPlays);
  const fullCompletions = Math.min(
    qvList.filter((v: any) => isFullCompletion(Number(v.completion_pct))).length,
    qualifyingViews,
  );

  // Drop-off percentages between funnel stages (labeled in Red on the UI).
  const playsToQualifyDrop = totalPlays > 0 ? Math.round(((totalPlays - qualifyingViews) / totalPlays) * 100) : 0;
  const qualifyToFullDrop = qualifyingViews > 0 ? Math.round(((qualifyingViews - fullCompletions) / qualifyingViews) * 100) : 0;

  // 7-day qualifying-views trend.
  const trend: { day: string; qualifying_views: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dStart = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dEnd = new Date(dStart.getTime() + 24 * 3600 * 1000);
    const count = qvList.filter((v: any) => {
      const t = new Date(v.watched_at).getTime();
      return t >= dStart.getTime() && t < dEnd.getTime();
    }).length;
    trend.push({ day: dStart.toISOString().slice(0, 10), qualifying_views: count });
  }

  // Per-film table.
  const perFilm = (films || []).map((f: any) => {
    const fPlays = playsList.filter((p: any) => p.film_id === f.id).length;
    const fQv = qvList.filter((v: any) => v.film_id === f.id);
    const fFull = fQv.filter((v: any) => isFullCompletion(Number(v.completion_pct))).length;
    const fAvg = fQv.length ? fQv.reduce((a: number, v: any) => a + Number(v.completion_pct), 0) / fQv.length : 0;
    return {
      film_id: f.id, title: f.title,
      plays: fPlays, qualifying_views: fQv.length, full_completions: fFull,
      avg_completion_pct: Math.round(fAvg * 1000) / 1000,
    };
  });

  // Insight callout (actionable read, not just restat numbers).
  let insight: string;
  if (totalPlays === 0) {
    insight = 'No plays yet in this range. Once people watch, you will see how many stay past the point that turns a play into a paid view.';
  } else if (qualifyingViews === 0) {
    insight = 'No qualifying views yet. Viewers watched under 30% of the film. Look for where the first drop-off happens.';
  } else {
    insight = `${Math.round((qualifyingViews / totalPlays) * 100)}% of plays stay past the point that turns a play into a paid view (≥30%). ${fullCompletions === qualifyingViews ? 'Every qualifying view reached the end.' : `${Math.round((fullCompletions / qualifyingViews) * 100)}% of those viewers then watched to the end.`}`;
  }

  return NextResponse.json({
    range,
    funnel: {
      total_plays: totalPlays,
      qualifying_views: qualifyingViews,
      full_completions: fullCompletions,
      plays_to_qualify_drop_pct: playsToQualifyDrop,
      qualify_to_full_drop_pct: qualifyToFullDrop,
    },
    trend,
    per_film: perFilm,
    insight,
  });
}