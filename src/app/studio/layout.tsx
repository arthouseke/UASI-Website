import { type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import StudioStepUp from './step-up';

const STEP_UP_COOKIE = 'ah_studio_step_up';

export const metadata = {
  title: 'Studio — Arthouse',
  description: 'The creator workbench for Arthouse.',
  robots: { index: false, follow: false },
} as const;

// The Studio layout is the Creator surface's own shell. It deliberately shares
// no header, nav, or chrome with the Subscriber ((main)) or Admin routes. The
// page itself renders its full-height workbench chrome.
//
// Server-side access guard (is_creator) plus the step-up re-auth gate. No
// content from the studio routes renders until a human has confirmed the
// account on this session — first entry per session.
export default async function StudioLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (supabase.from('profiles') as any)
    .select('is_creator')
    .eq('id', user.id)
    .single();
  if (!profile?.is_creator) redirect('/dashboard');

  const cookieStore = await cookies();
  const steppedUp = cookieStore.get(STEP_UP_COOKIE)?.value === '1';
  if (!steppedUp) {
    return <StudioStepUp devHint={process.env.NODE_ENV !== 'production'} />;
  }

  return <div style={{ minHeight: '100vh', background: '#050505' }}>{children}</div>;
}