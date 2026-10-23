import { NextRequest, NextResponse } from 'next/server';
import { requireStudioCaller } from '@/lib/studio-server';
import { createServiceClient } from '@/lib/supabase/server';
import { encryptSecret, decryptSecret } from '@/lib/crypto';

// GET /api/studio/settings — read the creator's profile + payout + notifications
// PUT  /api/studio/settings — update profile/payout fields (account security is
//   shared with the Subscriber account — the same login — so password/2FA/session
//   are handled there, not duplicated here).
const NOTIF_CATEGORIES = ['payout_processed', 'standards_review', 'platform_updates'] as const;

export async function GET(request: NextRequest) {
  const supabase = createServiceClient();
  const caller = await requireStudioCaller(request);
  if (caller instanceof Response) return caller;

  const { data: profile } = await (supabase.from('profiles') as any)
    .select('display_name, bio, avatar_url, mpesa_phone, payout_method, bank_name, bank_account_name, bank_account_number, kra_pin, notification_prefs')
    .eq('id', caller.userId)
    .maybeSingle();

  const prefs = (profile?.notification_prefs && typeof profile.notification_prefs === 'object') ? profile.notification_prefs : {};
  const notifications = NOTIF_CATEGORIES.map((key) => ({
    key,
    email: prefs[key]?.email !== false,   // default on
    sms: prefs[key]?.sms === true,        // default off
  }));

  return NextResponse.json({
    profile: {
      display_name: profile?.display_name || '',
      bio: profile?.bio || '',
      avatar_url: profile?.avatar_url || null,
      email: caller.email,
      public_page_url: null, // public creator page not built yet
    },
    payout: {
      method: profile?.payout_method === 'bank' ? 'bank' : 'mpesa',
      mpesa_phone: profile?.mpesa_phone || '',
      bank_name: profile?.bank_name || '',
      bank_account_name: profile?.bank_account_name || '',
      bank_account_number: decryptSecret(profile?.bank_account_number),
      kra_pin: decryptSecret(profile?.kra_pin),
    },
    notifications,
    account_security: {
      shared: true, // same login as Subscriber (is_creator is a flag, not separate credentials)
      note: 'Password and global sign-out live in your shared Subscriber account. Two-factor authentication is coming soon.',
    },
    creator_agreement: {
      available: false, // the legal document does not exist yet
    },
  });
}

export async function PUT(request: NextRequest) {
  const supabase = createServiceClient();
  const caller = await requireStudioCaller(request);
  if (caller instanceof Response) return caller;

  let body: {
    display_name?: string; bio?: string; avatar_url?: string | null;
    payout_method?: string; mpesa_phone?: string;
    bank_name?: string; bank_account_name?: string; bank_account_number?: string; kra_pin?: string;
    notifications?: { key: string; email?: boolean; sms?: boolean }[];
  };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'bad json' }, { status: 400 }); }

  const patch: Record<string, unknown> = {};
  if (typeof body.display_name === 'string') {
    const displayName = body.display_name.trim();
    if (!displayName) return NextResponse.json({ error: 'Name is required.' }, { status: 400 });
    patch.display_name = displayName.slice(0, 120);
  }
  if (typeof body.bio === 'string') patch.bio = body.bio.trim().slice(0, 500);
  if (body.avatar_url === null || typeof body.avatar_url === 'string') {
    if (body.avatar_url) {
      let valid = false;
      try {
        const url = new URL(body.avatar_url);
        valid = (url.protocol === 'https:' || url.protocol === 'http:')
          && url.pathname.includes(`/storage/v1/object/public/avatars/${caller.userId}/`);
      } catch { valid = false; }
      if (!valid) return NextResponse.json({ error: 'Invalid portrait URL.' }, { status: 400 });
      patch.avatar_url = body.avatar_url.slice(0, 2048);
    } else {
      patch.avatar_url = null;
    }
  }
  if (body.payout_method === 'bank' || body.payout_method === 'mpesa') patch.payout_method = body.payout_method;
  if (typeof body.mpesa_phone === 'string') {
    const phone = body.mpesa_phone.replace(/[^\d+]/g, '').slice(0, 20);
    const digits = phone.replace(/\D/g, '');
    if (digits.length > 0 && digits.length < 7) return NextResponse.json({ error: 'Enter a valid M-Pesa number.' }, { status: 400 });
    patch.mpesa_phone = phone;
  }
  if (typeof body.bank_name === 'string') patch.bank_name = body.bank_name.trim().slice(0, 120);
  if (typeof body.bank_account_name === 'string') patch.bank_account_name = body.bank_account_name.trim().slice(0, 120);
  if (typeof body.bank_account_number === 'string') patch.bank_account_number = encryptSecret(body.bank_account_number.replace(/[^\d-]/g, '').slice(0, 30));
  if (typeof body.kra_pin === 'string') patch.kra_pin = encryptSecret(body.kra_pin.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20));

  if (Array.isArray(body.notifications)) {
    const { data: cur } = await (supabase.from('profiles') as any).select('notification_prefs').eq('id', caller.userId).maybeSingle();
    const prefs = (cur?.notification_prefs && typeof cur.notification_prefs === 'object') ? { ...cur.notification_prefs } : {};
    for (const n of body.notifications) {
      if (!NOTIF_CATEGORIES.includes(n.key as any)) continue;
      prefs[n.key] = { email: n.email !== false, sms: n.sms === true };
    }
    patch.notification_prefs = prefs;
  }

  if (Object.keys(patch).length === 0) return NextResponse.json({ error: 'nothing to update' }, { status: 400 });

  const { error } = await (supabase.from('profiles') as any).update(patch).eq('id', caller.userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}