import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';
import { requireAal2 } from '@/lib/adminMfa';

const run = promisify(execFile);

// POST { job_id }
// Resume a failed packaging job from its existing work directory. Only
// failed_stage4 jobs with stages 0–3 complete are eligible.
// Two gate steps, both delegated to scripts/recover-job.mjs:
//   1. validate — probe every on-disk intermediate; reject if anything corrupt
//   2. resume   — flip the job to 'queued_for_encode' so the live worker
//                 re-runs packaging → promotion in one pass
// Stage 4 charges atomically through finalize_transcode_stage4, so resuming
// re-uploads safely without double-charging the storage budget.
// A corrupt rung would fail Shaka Packager and escalate the failure, so the
// endpoint refuses to resume until every artifact validates.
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

  if (job.status !== 'failed_stage4') {
    return NextResponse.json({
      error: `Only failed packaging jobs can be resumed (${job.status})`,
    }, { status: 409 });
  }

  const stagesComplete = job.stage0_status === 'complete'
    && job.stage1_status === 'complete'
    && job.stage2_status === 'complete'
    && job.stage3_status === 'complete';
  if (!stagesComplete) {
    return NextResponse.json({
      error: 'Packaging cannot resume until all source preparation and encode stages are complete',
    }, { status: 409 });
  }

  const cwd = process.cwd();

  let validation: string;
  try {
    const { stdout } = await run('node', ['scripts/recover-job.mjs', 'validate', String(jobId)], { cwd, timeout: 180_000 });
    validation = stdout;
  } catch (err: any) {
    return NextResponse.json({ error: `artifact validation failed: ${err.message}` }, { status: 500 });
  }

  if (!validation.includes('ALL ARTIFACTS VALID')) {
    return NextResponse.json({
      error: 'Repair corrupt intermediates first (scripts/recover-job.mjs encode <jobId> <rung>)',
      validation,
    }, { status: 409 });
  }

  try {
    await run('node', ['scripts/recover-job.mjs', 'resume', String(jobId)], { cwd, timeout: 180_000 });
  } catch (err: any) {
    return NextResponse.json({ error: `resume failed: ${err.message}` }, { status: 500 });
  }

  return NextResponse.json({ ok: true, job_id: jobId });
}
