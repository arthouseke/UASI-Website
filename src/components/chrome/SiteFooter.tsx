'use client';

import Wordmark from '@/components/Wordmark';
import { useBreakpoint } from '@/lib/data';
import { alpha, font, token } from '@/lib/tokens';

/** The one subscriber footer — slim, tokenized, consistent across (main) pages. */
export default function SiteFooter() {
  const { isMobile, isTablet } = useBreakpoint();
  return (
    <footer style={{
      borderTop: `1px solid ${alpha(token.text, 0.06)}`,
      padding: isMobile ? '24px 24px' : isTablet ? '28px 44px' : '32px 64px',
      display: 'flex', alignItems: isMobile ? 'flex-start' : 'center',
      flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 14 : 0,
      justifyContent: 'space-between',
    }}>
      <Wordmark size={16} style={{ opacity: 0.4 }} />
      <div style={{ fontFamily: font.body, fontWeight: 300, fontSize: 11, color: alpha(token.text, 0.15), letterSpacing: '0.06em' }}>Inspire. Entertain. Provoke.</div>
      <div style={{ fontFamily: font.body, fontSize: 11, color: alpha(token.text, 0.25), letterSpacing: '0.06em' }}>&copy; {new Date().getFullYear()} Arthouse.</div>
    </footer>
  );
}
