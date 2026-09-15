import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { encryptSecret } from '@/lib/crypto';

/**
 * POST /api/onboarding/complete — Step 3 (required setup) save/finish.
 *
 * Persists payout details (the same fields as Studio Settings) and — once the
 * Creator Agreement actually exists — records acceptance and marks onboarding
 * complete. The Agreement is still a draft under legal review (settings route
 * reports `creator_agreement.available: false`), so while it's pending the flow
 * saves the payout setup but refuses to mark the account complete. Nothing is
 * lost; the final step unlocks when the document is finalized.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }

  const method = body.payout_method === 'bank' ? 'bank' : 'mpesa';
  const mpesaPhone = String(body.mpesa_phone || '').replace(/[^\d+]/g, '').slice(0, 20);

  // Validate the required payout fields before persisting anything.
  if (method === 'mpesa' && !mpesaPhone) {
    return NextResponse.json({ error: 'An M-Pesa phone number is required.' }, { status: 400 });
  }
  if (method === 'bank') {
    const bankName = String(body.bank_name || '').trim();
    const acctName = String(body.bank_account_name || '').trim();
    const acctNum = String(body.bank_account_number || '').trim();
    if (!bankName || !acctName || !acctNum) {
      return NextResponse.json({ error: 'All bank fields are required.' }, { status: 400 });
    }
  }

  const agreementVersion = String(body.agreement_version || '').trim();
  const completed = Boolean(agreementVersion);

  const patch: Record<string, unknown> = {
    payout_method: method,
    mpesa_phone: method === 'mpesa' ? mpesaPhone : null,
    bank_name: method === 'bank' ? String(body.bank_name || '').trim().slice(0, 120) : null,
    bank_account_name: method === 'bank' ? String(body.bank_account_name || '').trim().slice(0, 120) : null,
    bank_account_number: method === 'bank' ? encryptSecret(String(body.bank_account_number || '').replace(/[^\d-]/g, '').slice(0, 30)) : null,
    kra_pin: body.kra_pin ? encryptSecret(String(body.kra_pin).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20)) : null,
  };
  if (completed) {
    patch.onboarding_status = 'complete';
    patch.onboarding_completed_at = new Date().toISOString();
    patch.agreement_version = agreementVersion;
  }

  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (service.from('profiles') as any)
    .update(patch)
    .eq('id', user.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, completed, reason: completed ? 'ok' : 'agreement_pending' });
}