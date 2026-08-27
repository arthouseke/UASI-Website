import { type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import AdminStepUp from './step-up';

const STEP_UP_COOKIE = 'ah_admin_step_up';

// The Admin surface's own shell. Server-side access guard (is_admin) plus the
// step-up re-auth gate. No content from the admin routes renders until a human
// has confirmed the account on this session — hitting /admin by direct URL is
// the only way in, so this fires on first entry per session.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (supabase.from('profiles') as any)
    .select('is_admin')
    .eq('id', user.id)
    .single();
  if (!profile?.is_admin) redirect('/dashboard');

  const cookieStore = await cookies();
  const steppedUp = cookieStore.get(STEP_UP_COOKIE)?.value === '1';
  if (!steppedUp) {
    return <AdminStepUp devHint={process.env.NODE_ENV !== 'production'} />;
  }

  return children;
}