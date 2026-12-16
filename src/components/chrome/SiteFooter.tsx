'use client';

import Wordmark from '@/components/Wordmark';
import { alpha, font, token } from '@/lib/tokens';

/** The one subscriber footer — slim, tokenized, consistent across (main) pages. */
export default function SiteFooter() {
  return (
    <>
      <style>{`
        .ah-footer {
          padding: 24px 24px;
          display: flex;
          align-items: flex-start;
          flex-direction: column;
          gap: 14px;
          justify-content: space-between;
        }
        @media (min-width: 768px) {
          .ah-footer {
            padding: 28px 44px;
            align-items: center;
            flex-direction: row;
            gap: 0;
          }
        }
        @media (min-width: 1024px) {
          .ah-footer { padding: 32px 64px; }
        }
      `}</style>
      <footer className="ah-footer" style={{ borderTop: `1px solid ${alpha(token.text, 0.06)}` }}>
        <Wordmark size={16} style={{ opacity: 0.55 }} />
        <div style={{ fontFamily: font.body, fontWeight: 300, fontSize: 11, color: token.muted, letterSpacing: '0.06em' }}>Inspire. Entertain. Provoke.</div>
        <div style={{ fontFamily: font.body, fontSize: 11, color: token.muted, letterSpacing: '0.06em' }}>&copy; {new Date().getFullYear()} Arthouse.</div>
      </footer>
    </>
  );
}
