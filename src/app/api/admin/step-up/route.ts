import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { createClient } from '@/lib/supabase/server';

const COOKIE_NAME = 'ah_admin_step_up';
const COOKIE_MAX_AGE = 60 * 60 * 6; // 6h; "first entry per session" window

/**
 * Step-up verification for the Admin surface.
 *
 * This is NOT the access guard — the /admin route is already gated to
 * is_admin by the middleware. This answers "did a human just confirm it's
 * really them, right now", triggered purely by hitting /admin (direct URL).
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
    .select('is_admin')
    .eq('id', user.id)
    .single();
  if (!profile?.is_admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const isProd = process.env.NODE_ENV === 'production';
  const body = await request.json().catch(() => ({}));
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const expected = process.env.ADMIN_STEP_UP_PIN ?? '';

  if (isProd) {
    if (!expected) {
      return NextResponse.json(
        { error: 'ADMIN_STEP_UP_PIN is not configured' },
        { status: 500 }
      );
    }
    const a = Buffer.from(code);
    const b = Buffer.from(expected);
    const ok = a.length === b.length && timingSafeEqual(a, b);
    if (!ok) {
      return NextResponse.json({ error: 'Invalid access code' }, { status: 401 });
    }
  } else {
    // Development: screen still renders, but accepts a set dummy code.
    if (code !== '000000') {
      return NextResponse.json({ error: 'Invalid access code' }, { status: 401 });
    }
  }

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