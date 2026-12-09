import { type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import StudioStepUp from './step-up';
import StudioShell from '@/components/studio/StudioShell';

const STEP_UP_COOKIE = 'ah_studio_step_up';

export const metadata = {
  title: { absolute: 'Studio · Arthouse' },
  description: 'The creator workbench for Arthouse.',
  robots: { index: false, follow: false },
} as const;

// The Studio layout is the Creator surface's own shell. It shares no header or
// nav with the Subscriber ((main)) routes, and it uses the Admin console's
// sidebar grammar on purpose — two workbenches that behave differently for no
// reason read as two products. One route per destination (studioNav.ts).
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
    .select('is_creator, avatar_url')
    .eq('id', user.id)
    .single();
  if (!profile?.is_creator) redirect('/dashboard');

  const cookieStore = await cookies();
  const steppedUp = cookieStore.get(STEP_UP_COOKIE)?.value === '1';
  if (!steppedUp) {
    return <StudioStepUp devHint={process.env.NODE_ENV !== 'production'} />;
  }

  return (
    <StudioShell email={user.email ?? ''} avatarUrl={(profile?.avatar_url as string | null | undefined) ?? null}>
      {children}
    </StudioShell>
  );
}