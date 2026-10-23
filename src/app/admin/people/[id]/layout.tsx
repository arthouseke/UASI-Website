import { type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getAdminAccess } from '@/lib/adminAuth';

export default async function PersonDetailLayout({ children }: { children: ReactNode }) {
  const access = await getAdminAccess();
  if (!access.user) redirect('/login');
  if (!access.superAdmin && !access.permissions.includes('people.people')) redirect('/dashboard');
  return children;
}
