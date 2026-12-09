import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';

// Canonical terminal states — the single server-side source of truth (§1).
// The UI never maintains its own list; it stops polling when is_terminal is true.
const TERMINAL = new Set([
  'failed_probe',
  'rejected_budget',
  'pending_manual_review',
  'failed_stage1',
  'failed_stage2',
  'failed_stage3',
  'failed_stage4',
  'failed_budget_overshoot',
  'failed_promotion',
  'promoted',
]);

// GET /api/transcode/status?film_id=N
// Returns the latest transcode job in the Phase-1 contract shape. Caller must
// be the film's creator or an admin.
export async function GET(request: NextRequest) {
  const supabase = createServiceClient();

  const filmId = Number(new URL(request.url).searchParams.get('film_id'));
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }

  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = userData.user.id;

  const { data: film, error: filmErr } = await (supabase.from('films') as any)
    .select('id, title, creator_id, metadata, video_url, movie_file_url, runtime, resolution, audio, status, poster_url')
    .eq('id', filmId)
    .single();
  if (filmErr || !film) {
    return NextResponse.json({ error: 'film not found' }, { status: 404 });
  }
  const actor = await getServerActor(supabase, userId);
  const isAdmin = actorCan(actor, 'content.films');
  if (!isAdmin && film.creator_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { data: jobs } = await (supabase.from('transcode_jobs') as any)
    .select('*')
    .eq('film_id', filmId)
    .order('id', { ascending: false })
    .limit(1);
  const { data: assets } = await (supabase.from('film_assets') as any)
    .select('*')
    .eq('film_id', filmId)
    .order('id');

  const source = assets?.find((a: any) => a.kind === 'source') || null;
  const rungs = assets?.filter((a: any) => a.kind === 'rung') || [];

  const job = jobs?.[0] || null;
  const status = job?.status || null;
  const isTerminal = status != null && TERMINAL.has(status);

  // Build stage sub-status from the concurrent-encode columns (§2).
  const stageStatus = (s?: string | null, pct?: number | null) => {
    const statusName = !s ? 'pending' : (s === 'running' || s === 'complete' || s === 'failed') ? s : 'pending';
    return { status: statusName, pct: pct != null ? Number(pct) : statusName === 'complete' ? 100 : 0 };
  };

  let stageLabel = null;
  if (job) {
    if (status === 'encoding') {
      const run = (n: number) => ['running', 'complete'].includes(job[`stage${n}_status`]);
      if (run(2)) stageLabel = `Encoding. HQ tier in progress`;
      else if (run(1) || run(3)) stageLabel = 'Encoding. Rungs in progress';
      else stageLabel = 'Encoding. Preparing rungs';
    } else {
      stageLabel = job.stage_label || null;
    }
  }

  // preset block — suggested + reason surfaced on pending_manual_review (§6).
  const preset = job ? {
    requested: job.requested_preset || 'premium',
    selected: job.selected_preset || null,
    downgraded: job.preset_downgraded === true,
    suggested: job.suggested_preset || null,
  } : null;

  let error: string | null = null;
  if (job?.error) error = job.error;
  else if (status === 'rejected_budget') error = 'No preset fits the remaining storage budget.';
  else if (status === 'pending_manual_review') {
    error = `The requested ${job.requested_preset} preset exceeds the remaining budget. A ${job.suggested_preset} preset is available for approval.`;
  }

  return NextResponse.json({
    job_id: job?.id ?? null,
    status,
    total_pct: job?.total_pct != null ? Number(job.total_pct) : null,
    stage_label: stageLabel,
    is_terminal: isTerminal,
    stages: {
      probe: { status: job?.stage0_status === 'complete' ? 'complete' : status === 'probing' ? 'running' : status && ['queued', 'queued_for_encode', 'encoding', 'packaging', 'promoting', 'promoted'].includes(status) ? 'complete' : 'pending' },
      encode: {
        status: status === 'encoding' ? 'running' : (status === 'queued_for_encode') ? 'pending' : (status && ['packaging', 'promoting', 'promoted'].includes(status)) ? 'complete' : status && status.startsWith('failed_stage') ? 'failed' : 'pending',
        standard: stageStatus(job?.stage1_status, job?.stage1_pct),
        hq: stageStatus(job?.stage2_status, job?.stage2_pct),
        audio: stageStatus(job?.stage3_status, job?.stage3_pct),
      },
      package: { status: status === 'packaging' ? 'running' : (status === 'promoting' || status === 'queued_for_promotion' || status === 'promoted') ? 'complete' : status === 'failed_stage4' || status === 'failed_budget_overshoot' ? 'failed' : 'pending' },
      promote: { status: status === 'promoting' || status === 'queued_for_promotion' ? 'running' : status === 'promoted' ? 'complete' : status === 'failed_promotion' ? 'failed' : 'pending' },
    },
    preset,
    error,
    film: {
      id: film.id,
      title: film.title,
      video_url: film.video_url,
      movie_file_url: film.movie_file_url,
      runtime: film.runtime,
      resolution: film.resolution,
      audio: film.audio,
      status: film.status,
      metadata: film.metadata || {},
    },
    source,
    rungs,
  });
}