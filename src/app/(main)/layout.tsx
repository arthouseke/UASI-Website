'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import SiteHeader, { HEADER_HEIGHT } from '@/components/chrome/SiteHeader';
import SiteFooter from '@/components/chrome/SiteFooter';
import { token } from '@/lib/tokens';

export default function MainLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === '/dashboard';

  return (
    <div style={{ minHeight: '100vh', background: token.bg, display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main style={{ flex: 1, paddingTop: isHome ? 0 : HEADER_HEIGHT, minHeight: '100vh' }} className="page-fade">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
