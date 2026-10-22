import { NextResponse } from 'next/server';
import { getAdminAccess } from '@/lib/adminAuth';
import { listAdminFactors, countUnusedRecoveryCodes, decodeAal } from '@/lib/adminMfa';
import { createClient } from '@/lib/supabase/server';

// GET /api/admin/mfa — lightweight authenticator state for the admin challenge
// modal. Kept separate from /api/admin/account so opening the modal never pulls
// the audit trail.
export async function GET() {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const supabase = await createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const [factors, recoveryRemaining] = await Promise.all([
    listAdminFactors(access.user.id),
    countUnusedRecoveryCodes(access.user.id),
  ]);

  return NextResponse.json({
    enabled: factors.some((f) => f.status === 'verified'),
    aal: decodeAal(session?.access_token),
    factors: factors.filter((f) => f.status === 'verified'),
    recovery_remaining: recoveryRemaining,
  });
}
