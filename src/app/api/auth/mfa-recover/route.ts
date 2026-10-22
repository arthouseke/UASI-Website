import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { checkRateLimit, recordFailure, clearRateLimit } from '@/lib/rateLimit';
import {
  consumeRecoveryCode,
  deleteRecoveryCodes,
  deleteVerifiedTotp,
  hasVerifiedTotp,
} from '@/lib/adminMfa';

// POST /api/auth/mfa-recover
// Password + one unused recovery code. There is no session requirement: an admin
// who lost their authenticator can still sign in with their password (AAL1) and
// use this page. Success removes every verified factor and the whole code set,
// so the next sign-in starts from password-only and can enrol a new device.
export async function POST(request: Request) {
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  const rlKey = `mfa_recover:${ip}`;
  const rl = await checkRateLimit(rlKey, { max: 6, windowMs: 15 * 60 * 1000, lockMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${Math.ceil((rl.retryAfterSec || 60) / 60)} minutes.` },
      { status: 429 },
    );
  }

  const body: Record<string, unknown> = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const code = String(body.code || '');

  if (!email || !password || !code) {
    return NextResponse.json({ error: 'Enter your email, password and one recovery code.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: signIn, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError || !signIn.user) {
    await recordFailure(rlKey, 15 * 60 * 1000);
    return NextResponse.json({ error: 'Email or password is incorrect.' }, { status: 401 });
  }

  const userId = signIn.user.id;
  if (!(await hasVerifiedTotp(userId))) {
    await supabase.auth.signOut({ scope: 'global' }).catch(() => null);
    return NextResponse.json({ error: 'Two-factor authentication is not enabled for this account.' }, { status: 400 });
  }

  const accepted = await consumeRecoveryCode(userId, code);
  if (!accepted) {
    await recordFailure(rlKey, 15 * 60 * 1000);
    await supabase.auth.signOut({ scope: 'global' }).catch(() => null);
    return NextResponse.json({ error: 'That recovery code is not valid or has already been used.' }, { status: 401 });
  }

  const removed = await deleteVerifiedTotp(userId);
  await deleteRecoveryCodes(userId);

  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (service.from('audit_log') as any).insert({
    actor_id: userId,
    action: 'admin_mfa_recovered',
    entity: 'profile',
    entity_id: userId,
    detail: `Recovery code used; ${removed} authenticator factor${removed === 1 ? '' : 's'} removed`,
  });

  await supabase.auth.signOut({ scope: 'global' }).catch(() => null);
  await clearRateLimit(rlKey);

  return NextResponse.json({ ok: true });
}
