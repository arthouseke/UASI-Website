import { redirect } from 'next/navigation';
import { getAdminAccess } from '@/lib/adminAuth';
import { ADMIN_NAV_FLAT } from '@/lib/adminPermissions';

// The Overview dashboard is deferred (admin IA spec), so /admin lands on the first
// granted section instead of a dashboard.
export default async function AdminIndexPage() {
  const access = await getAdminAccess();
  if (!access.user) redirect('/login');
  if (!access.superAdmin && access.permissions.length === 0) redirect('/dashboard');

  const target =
    ADMIN_NAV_FLAT.find((i) => access.superAdmin || access.permissions.includes(i.permission))?.href ??
    '/admin/overview';
  redirect(target);
}
