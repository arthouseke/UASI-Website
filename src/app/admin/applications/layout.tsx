import { type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

// Creator Applications requires the people.creators permission (or super_admin).
export default async function ApplicationsLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Read own flags directly (server client carries the user session; RLS allows
  // reading one's own profile + permission rows).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (supabase.from('profiles') as any).select('super_admin').eq('id', user.id).single();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: perms } = await (supabase.from('admin_permissions') as any).select('permission_key').eq('user_id', user.id);
  const allowed =
    profile?.super_admin === true ||
    (perms || []).some((p: any) => p.permission_key === 'people.creators');
  if (!allowed) redirect('/dashboard');

  return <>{children}</>;
}
