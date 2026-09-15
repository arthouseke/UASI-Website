import { NextResponse } from 'next/server';
import { getAdminAccess } from '@/lib/adminAuth';
import { hashPin, verifyPin } from '@/lib/adminPin';
import { createServiceClient } from '@/lib/supabase/server';

// GET  /api/admin/account — the calling admin's identity + their own recent audit.
// POST /api/admin/account — { action: 'email'|'password'|'display_name'|'pin', ... }.
// Gated to any admin (super_admin OR a permission). Every change is audited with
// actor_id = this admin, so per-admin attribution is real.
const ENTITY = 'profile';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const service = createServiceClient();
  const { data: identity } = await service.auth.admin.getUserById(access.user.id);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (service.from('profiles') as any)
    .select('display_name, super_admin, admin_pin_hash')
    .eq('id', access.user.id)
    .maybeSingle();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: audit } = await (service.from('audit_log') as any)
    .select('id, action, entity, entity_id, detail, created_at')
    .eq('actor_id', access.user.id)
    .order('created_at', { ascending: false })
    .limit(25);

  return NextResponse.json({
    email: identity?.user?.email || '',
    display_name: profile?.display_name || '',
    super_admin: profile?.super_admin === true,
    permissions: access.permissions,
    has_pin: Boolean(profile?.admin_pin_hash),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    audit: (audit || []).map((r: any) => ({ ...r, detail: typeof r.detail === 'string' || typeof r.detail === 'number' ? String(r.detail) : null })),
  });
}

export async function POST(request: Request) {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const service = createServiceClient();
  const userId = access.user.id;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body: any = await request.json().catch(() => ({}));
  const action = typeof body.action === 'string' ? body.action : '';

  const log = async (label: string, detail: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (service.from('audit_log') as any).insert({
      actor_id: userId,
      action: label,
      entity: ENTITY,
      entity_id: userId,
      detail,
    });
  };

  if (action === 'email') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    const before = await identityEmail(service, userId);
    const { error } = await service.auth.admin.updateUserById(userId, { email });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await log('admin_change_email', `Email change requested ${before ? `${before} → ` : ''}${email}`);
    return NextResponse.json({ ok: true, emailPending: true });
  }

  if (action === 'password') {
    const pw = String(body.password || '');
    if (pw.length < 6) return NextResponse.json({ error: 'Use at least 6 characters.' }, { status: 400 });
    const { error } = await service.auth.admin.updateUserById(userId, { password: pw });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await log('admin_change_password', 'Password updated');
    return NextResponse.json({ ok: true });
  }

  if (action === 'display_name') {
    const name = String(body.display_name || '').trim().slice(0, 120);
    if (!name) return NextResponse.json({ error: 'A display name is required.' }, { status: 400 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (service.from('profiles') as any).update({ display_name: name }).eq('id', userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await log('admin_change_display_name', `Display name set to ${name}`);
    return NextResponse.json({ ok: true });
  }

  if (action === 'pin') {
    const current = String(body.current || '');
    const pin = String(body.pin || '');
    if (pin.length < 4) return NextResponse.json({ error: 'Use at least 4 characters.' }, { status: 400 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: me } = await (service.from('profiles') as any)
      .select('admin_pin_hash')
      .eq('id', userId)
      .maybeSingle();
    if (!me?.admin_pin_hash || !verifyPin(current, me.admin_pin_hash as string | null)) {
      return NextResponse.json({ error: 'Your current gate PIN is required to rotate it.' }, { status: 400 });
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (service.from('profiles') as any)
      .update({ admin_pin_hash: hashPin(pin), admin_pin_updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await log('admin_change_pin', 'Personal admin access PIN rotated');
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

async function identityEmail(service: ReturnType<typeof createServiceClient>, userId: string): Promise<string> {
  const { data } = await service.auth.admin.getUserById(userId);
  return data?.user?.email || '';
}