import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';

/**
 * POST /api/onboarding/activate — Step 1 of creator onboarding.
 *
 * Take the existing account (Subscriber and Creator are the SAME login — the
 * role model is locked to one account) and grant the Creator surface by setting
 * `is_creator = true`. Privileged writes go through the service role, which is
 * exempt from the column-tampering guard (00038) that blocks self-service role
 * changes. We never re-ask for information already on file.
 */
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (service.from('profiles') as any)
    .select('is_creator')
    .eq('id', user.id)
    .single();

  if (!profile) {
    return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
  }
  if (profile.is_creator) {
    return NextResponse.json({ ok: true, already: true });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (service.from('profiles') as any)
    .update({ is_creator: true, role: 'creator', onboarding_status: 'active' })
    .eq('id', user.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (service.from('audit_log') as any).insert({
    actor_id: user.id,
    action: 'become_creator',
    entity: 'profile',
    entity_id: user.id,
  });

  return NextResponse.json({ ok: true });
}