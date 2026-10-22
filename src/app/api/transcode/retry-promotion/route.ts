import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';
import { requireAal2 } from '@/lib/adminMfa';

// POST { job_id }
// Retry a promotion-only failure. The CMAF output already sits at its permanent
// path (cmaf/<filmId>/<jobId>/); re-running the whole encode would burn a full
// HEVC pass to fix a DB write that didn't land. This resets the retry budget
// and re-queues just the promotion transaction (Phase 2 §4).
export async function POST(request: NextRequest) {
  const supabase = createServiceClient();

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

  let body: { job_id?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }

  const jobId = Number(body.job_id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    return NextResponse.json({ error: 'job_id required' }, { status: 400 });
  }

  const { data: job } = await (supabase.from('transcode_jobs') as any)
    .select('*').eq('id', jobId).single();
  if (!job) {
    return NextResponse.json({ error: 'job not found' }, { status: 404 });
  }

  // Ownership: admins may retry any job; creators only their own film's job.
  const { data: film } = await (supabase.from('films') as any)
    .select('creator_id').eq('id', job.film_id).single();
  const actor = await getServerActor(supabase, userId);
  if (!actorCan(actor, 'content.films') && film?.creator_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (actorCan(actor, 'content.films')) {
    const mfaGate = await requireAal2(request, userId);
    if (mfaGate) return mfaGate;
  }

  if (job.status !== 'failed_promotion') {
    return NextResponse.json({ error: 'Job is not in failed_promotion state' }, { status: 409 });
  }

  const { error } = await (supabase.from('transcode_jobs') as any)
    .update({
      status: 'queued_for_promotion',
      promotion_retries: 0,
      next_retry_at: new Date().toISOString(),
      error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true, job_id: jobId });
}