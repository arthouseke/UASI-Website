import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { getProfileBundle } from '@/lib/profile';
import { checkRateLimit, recordFailure } from '@/lib/rateLimit';

const NOTIFICATION_KEYS = ['new_releases', 'platform_updates', 'account_notices'] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const bundle = await getProfileBundle(user.id, user.email || '');
  return NextResponse.json(bundle);
}

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body: Record<string, unknown> = await request.json().catch(() => ({}));
  const action = typeof body.action === 'string' ? body.action : 'profile';
  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const profiles = service.from('profiles') as any;

  if (action === 'password') {
    const password = String(body.password || '');
    if (password.length < 6) return NextResponse.json({ error: 'Use at least 6 characters.' }, { status: 400 });
    const { error } = await service.auth.admin.updateUserById(user.id, { password });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (action === 'signout_all') {
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const res = NextResponse.json({ ok: true });
    const cookie = { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' };
    res.cookies.set('ah_studio_step_up', '', cookie);
    res.cookies.set('ah_admin_step_up', '', cookie);
    return res;
  }

  const updates: Record<string, unknown> = {};

  if (typeof body.display_name === 'string') {
    const name = body.display_name.trim().slice(0, 120);
    if (!name) return NextResponse.json({ error: 'A display name is required.' }, { status: 400 });
    updates.display_name = name;
  }
  if (typeof body.gender === 'string') updates.gender = body.gender.trim().slice(0, 40);
  if (typeof body.date_of_birth === 'string') {
    const dob = body.date_of_birth.trim();
    if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      return NextResponse.json({ error: 'Enter a valid date of birth.' }, { status: 400 });
    }
    updates.date_of_birth = dob;
  }
  if (typeof body.country === 'string') updates.country = body.country.trim().slice(0, 80);
  if (typeof body.avatar_url === 'string') {
    const url = body.avatar_url.trim();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    if (!url || !supabaseUrl || !url.startsWith(`${supabaseUrl}/storage/v1/object/public/avatars/${user.id}/`) || url.length > 500) {
      return NextResponse.json({ error: 'Upload the image to your avatars folder first.' }, { status: 400 });
    }
    updates.avatar_url = url;
  }
  if (body.notifications && typeof body.notifications === 'object') {
    const incoming = body.notifications as Record<string, { email?: boolean; sms?: boolean }>;
    const prefs: Record<string, { email: boolean; sms: boolean }> = {};
    for (const key of NOTIFICATION_KEYS) {
      prefs[key] = {
        email: key === 'account_notices' ? true : incoming[key]?.email !== false,
        sms: incoming[key]?.sms === true,
      };
    }
    updates.notification_prefs = prefs;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 });
  }

  const { error } = await profiles.update(updates).eq('id', user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rlKey = `profile_delete:${user.id}`;
  const rl = await checkRateLimit(rlKey, { max: 5, windowMs: 15 * 60 * 1000, lockMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json({ error: `Too many attempts. Try again in ${Math.ceil((rl.retryAfterSec || 60) / 60)} minutes.` }, { status: 429 });
  }

  const body: Record<string, unknown> = await request.json().catch(() => ({}));
  const password = String(body.password || '');
  if (!password) return NextResponse.json({ error: 'Enter your password to confirm.' }, { status: 400 });
  if (!user.email) return NextResponse.json({ error: 'This account has no email on file.' }, { status: 400 });

  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (service.from('profiles') as any)
    .select('is_creator, is_admin, super_admin')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.is_creator || profile?.is_admin || profile?.super_admin) {
    return NextResponse.json(
      { error: 'Creator and admin accounts cannot be deleted here. Resolve your films or ask another super admin to remove admin access first.' },
      { status: 403 },
    );
  }

  const subscriptionResult = await service
    .from('subscriptions')
    .select('status, current_period_end')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const subscription = subscriptionResult.data as { status: string; current_period_end: string } | null;

  const active = subscription && ['active', 'trialing', 'past_due'].includes(subscription.status)
    && new Date(subscription.current_period_end).getTime() > Date.now();
  if (active) {
    return NextResponse.json(
      { error: 'Cancel your active plan before deleting the account.' },
      { status: 409 },
    );
  }

  if (!EMAIL_RE.test(user.email)) {
    return NextResponse.json({ error: 'This account email cannot be verified.' }, { status: 400 });
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({ email: user.email, password });
  if (signInError) {
    await recordFailure(rlKey, 15 * 60 * 1000);
    return NextResponse.json({ error: 'Password is incorrect.' }, { status: 401 });
  }

  const { error: deleteError } = await service.auth.admin.deleteUser(user.id);
  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 });

  const res = NextResponse.json({ ok: true });
  res.cookies.set('ah_admin_step_up', '', { path: '/', maxAge: 0 });
  res.cookies.set('ah_studio_step_up', '', { path: '/', maxAge: 0 });
  return res;
}
