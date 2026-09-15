import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { decryptSecret } from '@/lib/crypto';
import CreatorOnboarding from '@/components/onboarding/CreatorOnboarding';

// /create — the creator onboarding route (connected to "Join as a Creator" on
// the landing page). Server-side gate:
//   - logged out            -> /login?create=1  (must log in first; proxy also handles it)
//   - already onboarded     -> /studio         (never shown onboarding twice)
//   - otherwise             -> onboarding
export default async function CreatePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?create=1');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (supabase.from('profiles') as any)
    .select('email, display_name, is_creator, payout_method, mpesa_phone, bank_name, bank_account_name, bank_account_number, kra_pin')
    .eq('id', user.id)
    .maybeSingle();

  const isCreator = profile?.is_creator === true;

  // Anyone already a creator goes straight into the product — /create is a
  // one-time "become a creator" screen. Payout + agreement are deferred: they're
  // set later in Studio → Settings / before the first payout, never a gate here.
  if (isCreator) {
    redirect('/studio');
  }

  return (
    <CreatorOnboarding
      email={user.email || ''}
      displayName={profile?.display_name || ''}
      isCreator={isCreator}
      payout={{
        method: profile?.payout_method === 'bank' ? ('bank' as const) : ('mpesa' as const),
        mpesa_phone: profile?.mpesa_phone || '',
        bank_name: profile?.bank_name || '',
        bank_account_name: profile?.bank_account_name || '',
        bank_account_number: decryptSecret(profile?.bank_account_number),
        kra_pin: decryptSecret(profile?.kra_pin),
      }}
      agreementAvailable={false}
    />
  );
}