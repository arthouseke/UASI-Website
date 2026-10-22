import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';
import { requireAal2 } from '@/lib/adminMfa';

export async function POST(request: NextRequest) {
  const supabase = createServiceClient();
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: authError } = await (supabase.auth as any).getUser(token);
  if (authError || !userData?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = userData.user.id;

  const actor = await getServerActor(supabase, userId);
  if (!actorCan(actor, 'content.films')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const mfaGate = await requireAal2(request, userId);
  if (mfaGate) return mfaGate;

  let body: { film_id?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }

  const filmId = Number(body.film_id);
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }

  // Get the job
  const { data: job } = await (supabase.from('transcode_jobs') as any).select('*').eq('film_id', filmId).order('id', { ascending: false }).limit(1).single();
  if (!job || job.status !== 'pending_manual_review') {
    return NextResponse.json({ error: 'Job is not pending manual review' }, { status: 404 });
  }

  // Update job — resume the pipeline AND record the approval for audit (§5).
  const { error: jobErr } = await (supabase.from('transcode_jobs') as any).update({
      status: 'queued_for_encode',
      selected_preset: job.suggested_preset,
      preset_downgraded: true,
      approved_by: userId,
      approved_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq('id', job.id);

  if (jobErr) return NextResponse.json({ error: jobErr.message }, { status: 500 });
  
  const { error: assetErr } = await (supabase.from('film_assets') as any).update({
      encode_preset: job.suggested_preset,
      preset_downgraded: true,
    }).eq('film_id', filmId).eq('kind', 'source');

    if (assetErr) return NextResponse.json({ error: assetErr.message }, { status: 500 });

  // Mark this film's actionable review notification(s) as handled so the banner stops asking.
  await (supabase.from('admin_notifications') as any)
    .update({ is_read: true })
    .eq('film_id', filmId)
    .eq('type', 'manual_review')
    .eq('is_read', false);

  return NextResponse.json({ ok: true });
}

