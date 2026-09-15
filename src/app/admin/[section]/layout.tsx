import { type ReactNode } from 'react';
import { notFound, redirect } from 'next/navigation';
import { getAdminAccess } from '@/lib/adminAuth';
import { ADMIN_NAV_FLAT } from '@/lib/adminPermissions';

// Per-page permission gate: each /admin/<section> route requires its own key
// (or super_admin), server-side — permissions spec §5.
export default async function SectionLayout({ children, params }: { children: ReactNode; params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = ADMIN_NAV_FLAT.find((i) => i.href === `/admin/${section}`);
  if (!item) notFound();

  const access = await getAdminAccess();
  if (!access.user) redirect('/login');
  if (!access.superAdmin && !access.permissions.includes(item.permission)) redirect('/dashboard');

  return <>{children}</>;
}
