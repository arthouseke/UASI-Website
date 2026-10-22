import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { requireAal2 } from '@/lib/adminMfa';

// Creator application review (people.creators permission or super_admin).
// Writes run as the service role so the profiles privilege columns
// (role / is_creator) are changed through an audited server path — never an
// anon-key RLS write, which the column-tampering guards now reject.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [{ data: isSuper }, { data: canReview }] = await Promise.all([
    supabase.rpc('is_super_admin'),
    (supabase.rpc as any)('has_admin_permission', { key: 'people.creators' }),
  ]);
  if (!isSuper && !canReview) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const mfaGate = await requireAal2(request, user.id);
  if (mfaGate) return mfaGate;

  const body = await request.json().catch(() => ({}));
  const applicationId = Number(body.applicationId);
  const decision = body.decision;
  if (!Number.isInteger(applicationId) || applicationId <= 0) {
    return NextResponse.json({ error: 'applicationId required' }, { status: 400 });
  }
  if (decision !== 'approved' && decision !== 'rejected') {
    return NextResponse.json({ error: 'invalid decision' }, { status: 400 });
  }

  const admin = createServiceClient();
  const { data: app } = await (admin.from('creator_applications') as any)
    .select('user_id')
    .eq('id', applicationId)
    .single();
  if (!app) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

  const { error: appErr } = await (admin.from('creator_applications') as any)
    .update({ status: decision, reviewer_id: user.id, reviewed_at: new Date().toISOString() })
    .eq('id', applicationId);
  if (appErr) return NextResponse.json({ error: appErr.message }, { status: 500 });

  if (decision === 'approved') {
    const { error: profErr } = await (admin.from('profiles') as any)
      .update({ role: 'creator', is_creator: true })
      .eq('id', app.user_id);
    if (profErr) return NextResponse.json({ error: profErr.message }, { status: 500 });
  }

  await (admin.from('audit_log') as any).insert({
    actor_id: user.id,
    action: decision === 'approved' ? 'approve_creator' : 'reject_creator',
    entity: 'creator_application',
    entity_id: String(applicationId),
  });

  return NextResponse.json({ ok: true });
}
