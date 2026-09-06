import { NextRequest, NextResponse } from 'next/server';
import { requireStudioCaller, monthStart, filmScopeQuery } from '@/lib/studio-server';
import { createServiceClient } from '@/lib/supabase/server';

// GET /api/studio/films
// Full creator catalog (spec §4): one row per film with the aggregates the
// Films page shows — thumbnail, title, upload date, lifecycle phase
// (live/processing/needs_attention), total qualifying views, avg completion,
// this month's earnings, standards seal.
//
// Phase classification:
//   needs_attention → films.needs_attention_at set (status stays published)
//   processing      → a non-terminal transcode job is in flight
//   live            → status published, no flag, no in-flight job
//   review          → status approved/submitted/rejected (awaiting/under review)
//   draft           → status draft
export async function GET(request: NextRequest) {
  const supabase = createServiceClient();
  const caller = await requireStudioCaller(request);
  if (caller instanceof Response) return caller;

  const { userId, isAdmin } = caller;
  const start = monthStart();
  const now = new Date();

  const { data: films } = await filmScopeQuery(
    supabase,
    caller,
    'id,title,poster_url,status,arthouse,created_at,needs_attention_at,needs_attention_reason,needs_attention_cleared_at,runtime',
  ).order('created_at', { ascending: false });

  const ids = (films || []).map((f: any) => f.id);
  const idIn = ids.length ? ids : [-1];

  // Latest job per film (for the processing phase)
  const { data: jobs } = await (supabase.from('transcode_jobs') as any)
    .select('id, film_id, status')
    .in('film_id', idIn)
    .order('id', { ascending: true }); // oldest→newest; fold to latest below

  // Aggregate ledger per film
  const { data: qvs } = await (supabase.from('qualifying_views') as any)
    .select('film_id, completion_pct, payout_whole_ksh, watched_at')
    .in('film_id', idIn);
  const { data: plays } = await (supabase.from('film_plays') as any)
    .select('film_id')
    .in('film_id', idIn);

  const latestJobByFilm = new Map<number, string>();
  for (const j of (jobs || []) as any[]) {
    latestJobByFilm.set(j.film_id, j.status);
  }

  const IN_FLIGHT = new Set(['queued', 'probing', 'queued_for_encode', 'encoding', 'packaging', 'promoting', 'queued_for_promotion']);

  const perFilm = (films || []).map((f: any) => {
    const fQv = (qvs || []).filter((v: any) => v.film_id === f.id);
    const fPlays = (plays || []).filter((p: any) => p.film_id === f.id).length;
    const monthQv = fQv.filter((v: any) => {
      const t = new Date(v.watched_at).getTime();
      return t >= start.getTime() && t < now.getTime();
    });
    const earnedThisMonth = monthQv.reduce((s: number, v: any) => s + Number(v.payout_whole_ksh || 0), 0);

    const jobStatus = latestJobByFilm.get(f.id) || null;
    const processing = jobStatus != null && IN_FLIGHT.has(jobStatus);
    const needsAttention = f.needs_attention_at != null;
    const live = f.status === 'published' && !processing && !needsAttention;
    const review = ['submitted', 'approved', 'rejected'].includes(f.status);
    const phase = needsAttention ? 'needs_attention' : processing ? 'processing' : live ? 'live' : review ? 'review' : 'draft';

    return {
      id: f.id,
      title: f.title,
      poster_url: f.poster_url,
      status: f.status,
      phase,
      standard_met: f.arthouse === true,
      upload_date: f.created_at,
      needs_attention_reason: f.needs_attention_reason || null,
      needs_attention_at: f.needs_attention_at || null,
      qualifying_views: fQv.length,
      plays: fPlays,
      avg_completion_pct: fQv.length
        ? Math.round((fQv.reduce((a: number, v: any) => a + Number(v.completion_pct), 0) / fQv.length) * 1000) / 1000
        : 0,
      earned_this_month: Math.round(earnedThisMonth),
    };
  });

  return NextResponse.json({
    films: perFilm,
    is_admin: isAdmin,
  });
}