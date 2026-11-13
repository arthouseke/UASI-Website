import { type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { getAdminAccess } from '@/lib/adminAuth';
import AdminStepUp from './step-up';
import AdminShell from '@/components/admin/AdminShell';

const STEP_UP_COOKIE = 'ah_admin_step_up';

// The Admin surface's own shell. Server-side access guard (super_admin OR at
// least one admin_permissions row — permissions spec §5) plus the step-up re-auth
// gate. No content from the admin routes renders until a human has confirmed the
// account on this session — hitting /admin by direct URL is the only way in, so
// this fires on first entry per session.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const access = await getAdminAccess();
  if (!access.user) redirect('/login');
  if (!access.superAdmin && access.permissions.length === 0) redirect('/dashboard');

  const cookieStore = await cookies();
  const steppedUp = cookieStore.get(STEP_UP_COOKIE)?.value === '1';
  if (!steppedUp) {
    return <AdminStepUp devHint={process.env.NODE_ENV !== 'production'} />;
  }

  return (
    <AdminShell
      superAdmin={access.superAdmin}
      permissions={access.permissions}
      email={access.user.email}
      avatarUrl={access.user.avatarUrl}
    >
      {children}
    </AdminShell>
  );
}
