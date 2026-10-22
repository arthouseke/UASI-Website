import { type ReactNode } from 'react';
import { notFound, redirect } from 'next/navigation';
import { getAdminAccess } from '@/lib/adminAuth';
import { ADMIN_NAV_FLAT } from '@/lib/adminPermissions';

// Legacy keys still grant their successor page (nav consolidated the old
// standalone Hero & Landing editor into Homepage).
const PERMISSION_ALIASES: Record<string, string[]> = {
  homepage: ['content.hero_landing'],
};

// Per-page permission gate: each /admin/<section> route requires its own key
// (or super_admin), server-side — permissions spec §5.
export default async function SectionLayout({ children, params }: { children: ReactNode; params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === 'hero') redirect('/admin/homepage');

  const item = ADMIN_NAV_FLAT.find((i) => i.href === `/admin/${section}`);
  if (!item) notFound();

  const access = await getAdminAccess();
  if (!access.user) redirect('/login');
  const granted =
    access.superAdmin ||
    access.permissions.includes(item.permission) ||
    (PERMISSION_ALIASES[section] ?? []).some((key) => access.permissions.includes(key));
  if (!granted) redirect('/dashboard');

  return <>{children}</>;
}
