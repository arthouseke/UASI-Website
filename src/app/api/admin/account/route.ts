import { NextResponse } from 'next/server';
import { getAdminAccess } from '@/lib/adminAuth';
import { hashPin, verifyPin } from '@/lib/adminPin';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import {
  countUnusedRecoveryCodes,
  deleteVerifiedTotp,
  listAdminFactors,
  replaceRecoveryCodes,
  requireAal2,
  deleteRecoveryCodes,
} from '@/lib/adminMfa';

// GET  /api/admin/account — the calling admin's identity, security state and own
//      recent audit.
// POST /api/admin/account — sensitive account actions. Every write requires an
//      AAL2 session once the admin has enrolled a TOTP factor (adminMfa.ts).
const ENTITY = 'profile';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STEP_UP_COOKIE = 'ah_admin_step_up';

export async function GET() {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const service = createServiceClient();
  const [{ data: identity }, factors, recoveryRemaining] = await Promise.all([
    service.auth.admin.getUserById(access.user.id),
    listAdminFactors(access.user.id),
    countUnusedRecoveryCodes(access.user.id),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (service.from('profiles') as any)
    .select('display_name, avatar_url, super_admin, admin_pin_hash, created_at')
    .eq('id', access.user.id)
    .maybeSingle();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: audit } = await (service.from('audit_log') as any)
    .select('id, action, entity, entity_id, detail, created_at')
    .eq('actor_id', access.user.id)
    .order('created_at', { ascending: false })
    .limit(25);

  const verified = factors.filter((f) => f.status === 'verified');
  const pending = factors.filter((f) => f.status === 'unverified');

  return NextResponse.json({
    email: identity?.user?.email || '',
    display_name: profile?.display_name || '',
    avatar_url: profile?.avatar_url || null,
    created_at: profile?.created_at || identity?.user?.created_at || null,
    last_sign_in_at: identity?.user?.last_sign_in_at || null,
    super_admin: profile?.super_admin === true,
    permissions: access.permissions,
    has_pin: Boolean(profile?.admin_pin_hash),
    mfa: {
      enabled: verified.length > 0,
      verified,
      pending,
      recovery_remaining: recoveryRemaining,
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    audit: (audit || []).map((r: any) => ({
      ...r,
      detail: typeof r.detail === 'string' || typeof r.detail === 'number' ? String(r.detail) : null,
    })),
  });
}

export async function POST(request: Request) {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const service = createServiceClient();
  const userId = access.user.id;
  const body: Record<string, unknown> = await request.json().catch(() => ({}));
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

  // Every account write is sensitive. This is a no-op for admins without 2FA.
  const mfaGate = await requireAal2(request, userId);
  if (mfaGate) return mfaGate;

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

  if (action === 'avatar') {
    const url = String(body.avatar_url || '').trim();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const valid = Boolean(url && url.length <= 500 && supabaseUrl && url.startsWith(`${supabaseUrl}/storage/v1/object/public/avatars/${userId}/`));
    if (!valid) return NextResponse.json({ error: 'Upload the image to your avatars folder first.' }, { status: 400 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (service.from('profiles') as any).update({ avatar_url: url }).eq('id', userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await log('admin_change_avatar', 'Admin profile photo updated');
    return NextResponse.json({ ok: true, avatar_url: url });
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
    if (me?.admin_pin_hash && !verifyPin(current, me.admin_pin_hash as string | null)) {
      return NextResponse.json({ error: 'Enter your current gate PIN to set a new one.' }, { status: 400 });
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (service.from('profiles') as any)
      .update({ admin_pin_hash: hashPin(pin), admin_pin_updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await log('admin_change_pin', 'Personal admin access PIN rotated');
    return NextResponse.json({ ok: true });
  }

  if (action === 'mfa_recovery_generate') {
    const factors = await listAdminFactors(userId);
    if (!factors.some((f) => f.status === 'verified')) {
      return NextResponse.json({ error: 'Enable two-factor authentication first.' }, { status: 400 });
    }
    const codes = await replaceRecoveryCodes(userId);
    await log('admin_mfa_recovery_generated', `${codes.length} recovery codes generated`);
    return NextResponse.json({ ok: true, codes });
  }

  if (action === 'mfa_disable') {
    const current = String(body.current_pin || '');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: me } = await (service.from('profiles') as any)
      .select('admin_pin_hash')
      .eq('id', userId)
      .maybeSingle();
    if (me?.admin_pin_hash && !verifyPin(current, me.admin_pin_hash as string | null)) {
      return NextResponse.json({ error: 'Enter your gate PIN to turn off two-factor.' }, { status: 400 });
    }
    const deleted = await deleteVerifiedTotp(userId);
    await deleteRecoveryCodes(userId);
    await log('admin_mfa_disabled', `Two-factor disabled (${deleted} factor${deleted === 1 ? '' : 's'} removed)`);
    return NextResponse.json({ ok: true });
  }

  if (action === 'mfa_remove_pending') {
    const factors = await listAdminFactors(userId);
    const pending = factors.filter((f) => f.status !== 'verified');
    for (const factor of pending) {
      await service.auth.admin.mfa.deleteFactor({ userId, id: factor.id });
    }
    if (pending.length) await log('admin_mfa_pending_removed', `Removed ${pending.length} pending factor(s)`);
    return NextResponse.json({ ok: true });
  }

  if (action === 'signout_all') {
    const supabase = await createClient();
    // Audit before revoking so the actor is still attributable.
    await log('admin_signout_all', 'Signed out of all devices');
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(STEP_UP_COOKIE, '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax' });
    return res;
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

async function identityEmail(service: ReturnType<typeof createServiceClient>, userId: string): Promise<string> {
  const { data } = await service.auth.admin.getUserById(userId);
  return data?.user?.email || '';
}
