import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getPublishedRate } from '@/lib/studio-server';
import {
  computeQualifyingView,
  completionFromDuration,
  accrualAllowed,
} from '@/lib/payout-formula';

// POST /api/studio/playback
//
// Observability + qualifying-view recording for the Studio pipeline.
//   { film_id, session_id, watched_seconds, duration? }
//
// The client NEVER reports completion % — only watched seconds + (optionally)
// the duration it measured. The server:
//   1. resolves canonical duration from film_assets.runtime_seconds (fallback
//      duration_sec, then films.runtime * 60),
//   2. computes completion from the same shared formula as the batch,
//   3. records a film_play (play start) + a qualifying_view only if it crosses
//      >= 30% AND the film isn't in "needs attention" (accrual paused),
//   4. dedupes one qualifying view per film_id+session_id.
//
// Auth-optional: the viewer may be logged out, but we still want plays counted.
// Eligible creators are denormalized from films.creator_id.
interface PlaybackBody { film_id?: number; session_id?: string; watched_seconds?: number; duration?: number | null }

export async function POST(request: NextRequest) {
  const supabase = createServiceClient();

  let body: PlaybackBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }
  const filmId = Number(body.film_id);
  const session = String(body.session_id || '').slice(0, 200);
  const watched = Number(body.watched_seconds || 0);
  const clientDuration = body.duration != null ? Number(body.duration) : null;
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }
  if (!session) {
    return NextResponse.json({ error: 'session_id required' }, { status: 400 });
  }

  // Resolve film + creator + canonical duration + needs-attention flag.
  const { data: film, error: filmErr } = await (supabase.from('films') as any)
    .select('id, creator_id, runtime, needs_attention_at, needs_attention_reason')
    .eq('id', filmId)
    .single();
  if (filmErr || !film) {
    return NextResponse.json({ error: 'film not found' }, { status: 404 });
  }
  const { data: sourceAsset } = await (supabase.from('film_assets') as any)
    .select('runtime_seconds, duration_sec')
    .eq('film_id', filmId)
    .eq('kind', 'source')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const canonicalDuration =
    (sourceAsset?.runtime_seconds != null && Number(sourceAsset.runtime_seconds) > 0)
      ? Number(sourceAsset.runtime_seconds)
      : (sourceAsset?.duration_sec != null && Number(sourceAsset.duration_sec) > 0)
        ? Number(sourceAsset.duration_sec)
        : (film.runtime != null && Number(film.runtime) > 0)
          ? Number(film.runtime) * 60
          : clientDuration;

  // Record the play start (dedupe per session; non-fatal if it fails).
  const { error: playErr } = await (supabase.from('film_plays') as any)
    .upsert(
      { film_id: filmId, session_id: session, user_id: null },
      { onConflict: 'film_id,session_id' },
    );
  if (playErr) {
    // Non-fatal — a failed play-start must not block the qualifying view.
    console.error('[studio/playback] film_plays upsert failed:', playErr.message);
  }

  // Determine qualifying view using the same configured rate as the batch.
  const completionPct = completionFromDuration(watched, canonicalDuration || 0);
  const publishedRate = await getPublishedRate(supabase);
  const qualifying = computeQualifyingView(completionPct, publishedRate);
  const allowed = accrualAllowed(film.needs_attention_at || null);
  const payout = qualifying !== null ? qualifying : null;

  const result: Record<string, unknown> = {
    film_id: filmId,
    completion_pct: Math.round(completionPct * 1000) / 1000, // 0.000 – 1.000
    qualifies: qualifying !== null && allowed,
    watched_seconds: Math.round(watched),
    duration_seconds: canonicalDuration != null ? Math.round(canonicalDuration) : null,
  };

  if (qualifying === null) {
    return NextResponse.json({ ...result, reason: 'below_threshold' });
  }
  if (!allowed) {
    return NextResponse.json({ ...result, reason: 'needs_attention' });
  }

  // Insert the qualifying-view ledger row (dedupe per film+session).
  const { data: inserted, error: qvErr } = await (supabase
    .from('qualifying_views') as any)
    .upsert(
      {
        creator_id: film.creator_id || null,
        film_id: filmId,
        session_id: session,
        user_id: null,
        completion_pct: Math.round(completionPct * 1000) / 1000,
        payout_whole_ksh: payout,
      },
      { onConflict: 'film_id,session_id' },
    )
    .select('id, payout_whole_ksh')
    .maybeSingle();
  if (qvErr) {
    return NextResponse.json({ ...result, error: qvErr.message }, { status: 500 });
  }

  return NextResponse.json({
    ...result,
    reason: 'qualifying',
    qualifying_view_id: inserted?.id ?? null,
    payout_ksh: inserted?.payout_whole_ksh ?? payout,
  });
}