import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimit, recordFailure, clearRateLimit } from '@/lib/rateLimit';

const COOKIE_NAME = 'ah_studio_step_up';
const COOKIE_MAX_AGE = 60 * 60 * 6; // 6h; "first entry per session" window

/**
 * Step-up verification for the Studio (Creator) surface.
 *
 * This is NOT the access guard — the /studio route is already gated to
 * is_creator by the middleware. This answers "did a human just confirm it's
 * really them, right now", triggered on first /studio entry per session.
 *
 * Development: the flow renders, but verification accepts a fixed dummy code.
 * Production: verification is real (constant-time PIN compare) every time.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (supabase.from('profiles') as any)
    .select('is_creator')
    .eq('id', user.id)
    .single();
  if (!profile?.is_creator) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const isProd = process.env.NODE_ENV === 'production';
  const body = await request.json().catch(() => ({}));
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const expected = process.env.STUDIO_STEP_UP_PIN ?? '';

  const rlKey = `step_up_studio:${user.id}`;
  const rl = await checkRateLimit(rlKey, { max: 5, windowMs: 10 * 60 * 1000, lockMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${Math.ceil((rl.retryAfterSec || 60) / 60)} min.` },
      { status: 429 }
    );
  }

  let ok = false;
  if (isProd) {
    if (!expected) {
      return NextResponse.json(
        { error: 'STUDIO_STEP_UP_PIN is not configured' },
        { status: 500 }
      );
    }
    const a = Buffer.from(code);
    const b = Buffer.from(expected);
    ok = a.length === b.length && timingSafeEqual(a, b);
  } else {
    // Development: screen still renders, but accepts a set dummy code.
    ok = code === '000000';
  }

  if (!ok) {
    await recordFailure(rlKey, 10 * 60 * 1000);
    return NextResponse.json({ error: 'Invalid access code' }, { status: 401 });
  }

  await clearRateLimit(rlKey);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, '1', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  });
  return res;
}