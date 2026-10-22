import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { requireAal2 } from '@/lib/adminMfa';

// GET  /api/admin/submissions — review queue (trust.submissions or super_admin).
// POST /api/admin/submissions — approve / publish / reject. Decisions run on the
//      service role and are AAL2-gated so a stolen admin session cannot publish
//      or reject work without an authenticator code.

async function requireReviewer() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null };
  const [{ data: isSuper }, { data: canReview }] = await Promise.all([
    supabase.rpc('is_super_admin'),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase.rpc as any)('has_admin_permission', { key: 'trust.submissions' }),
  ]);
  if (!isSuper && !canReview) return { user: null };
  return { user };
}

export async function GET() {
  const { user } = await requireReviewer();
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (service.from('submissions') as any)
    .select('id,film_id,submitter_id,reviewer_id,status,rejection_reason,rejection_notes,required_changes,reviewed_at,created_at,films(id,title,status,poster_url,video_url),submitter:profiles!submissions_submitter_id_fkey(display_name)')
    .order('created_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ submissions: data || [] });
}

export async function POST(request: Request) {
  const { user } = await requireReviewer();
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const mfaGate = await requireAal2(request, user.id);
  if (mfaGate) return mfaGate;

  const body: Record<string, unknown> = await request.json().catch(() => ({}));
  const action = typeof body.action === 'string' ? body.action : '';
  const id = Number(body.id);
  const filmId = Number(body.film_id);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'id and film_id are required' }, { status: 400 });
  }
  if (!['approve', 'publish', 'reject'].includes(action)) {
    return NextResponse.json({ error: 'invalid action' }, { status: 400 });
  }

  const service = createServiceClient();
  const now = new Date().toISOString();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const submissions = service.from('submissions') as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const films = service.from('films') as any;

  if (action === 'approve') {
    const { error: filmError } = await films.update({ status: 'approved' }).eq('id', filmId);
    if (filmError) return NextResponse.json({ error: filmError.message }, { status: 500 });
    const { error } = await submissions
      .update({ status: 'approved', reviewer_id: user.id, reviewed_at: now })
      .eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await audit(user.id, 'submission_approved', filmId, `Submission ${id} approved`);
    return NextResponse.json({ ok: true });
  }

  if (action === 'publish') {
    const { error: filmError } = await films.update({ status: 'published', published_at: now }).eq('id', filmId);
    if (filmError) return NextResponse.json({ error: filmError.message }, { status: 500 });
    const { error } = await submissions.update({ reviewed_at: now }).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await audit(user.id, 'submission_published', filmId, `Film ${filmId} published from submission ${id}`);
    return NextResponse.json({ ok: true });
  }

  const requiredChanges = Array.isArray(body.required_changes)
    ? body.required_changes.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const reason = String(body.reason || '').trim().slice(0, 200) || 'Changes required';
  const notes = String(body.notes || '').trim().slice(0, 2000);

  const { error: filmError } = await films.update({ status: 'rejected' }).eq('id', filmId);
  if (filmError) return NextResponse.json({ error: filmError.message }, { status: 500 });
  const { error } = await submissions
    .update({
      status: 'rejected',
      reviewer_id: user.id,
      reviewed_at: now,
      rejection_reason: reason,
      rejection_notes: notes,
      required_changes: requiredChanges,
    })
    .eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await audit(user.id, 'submission_rejected', filmId, `Submission ${id} rejected: ${reason}`);
  return NextResponse.json({ ok: true });
}

async function audit(actorId: string, action: string, filmId: number, detail: string) {
  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (service.from('audit_log') as any).insert({
    actor_id: actorId,
    action,
    entity: 'film',
    entity_id: String(filmId),
    detail,
  });
}
