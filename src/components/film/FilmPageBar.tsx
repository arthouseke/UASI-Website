'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, User } from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import { alpha, font, radius, token } from '@/lib/tokens';

/**
 * The film page's own chrome.
 *
 * A film detail page was wearing three layers of navigation (global header,
 * a floating Back pill over the hero, and the sticky tab bar). This replaces
 * the global header on /film/[slug] so the page has one bar plus its own tabs.
 * Same 60px height as SiteHeader so every existing offset (hero padding, the
 * sticky tab bar's `top`) still lines up.
 *
 * Behaviour matches the Home header: transparent over the hero at scroll 0,
 * solid Void + Smoke hairline once scrolled.
 */
export const FILM_BAR_HEIGHT = 60;

export default function FilmPageBar() {
  const router = useRouter();
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 48);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const goBack = () => {
    // A cold load (shared link, new tab) has nowhere to go back to — send
    // those to Discover instead of dumping the member out of the site.
    const cameFromWithin = typeof document !== 'undefined' && document.referrer.startsWith(window.location.origin);
    if (cameFromWithin) router.back();
    else router.push('/browse');
  };

  return (
    <header
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
        height: FILM_BAR_HEIGHT,
        display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center',
        padding: '0 16px',
        background: solid ? token.headerBg : 'transparent',
        backdropFilter: solid ? 'blur(8px)' : 'blur(0)',
        WebkitBackdropFilter: solid ? 'blur(8px)' : 'blur(0)',
        borderBottom: solid ? `1px solid ${alpha(token.muted, 0.15)}` : '1px solid transparent',
        transition: 'background 0.3s ease, border-color 0.3s ease',
      }}
    >
      <button
        type="button"
        onClick={goBack}
        style={{
          justifySelf: 'start',
          display: 'inline-flex', alignItems: 'center', gap: 7,
          minHeight: 24, padding: '6px 10px', marginLeft: -10,
          background: 'transparent', border: 'none', borderRadius: radius.md,
          cursor: 'pointer', color: alpha(token.text, 0.7),
          fontFamily: font.body, fontSize: 11, fontWeight: 600,
          letterSpacing: '0.08em', textTransform: 'uppercase',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.color = token.text; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = alpha(token.text, 0.7); }}
      >
        <ArrowLeft size={13} aria-hidden="true" /> Back
      </button>

      <div style={{ justifySelf: 'center', display: 'flex' }}>
        <Wordmark size={18} />
      </div>

      <Link
        href="/profile"
        aria-label="Your profile"
        style={{
          justifySelf: 'end', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 32, height: 32, borderRadius: '50%',
          border: `1px solid ${alpha(token.muted, 0.4)}`,
          color: alpha(token.text, 0.7), textDecoration: 'none',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.color = token.text; e.currentTarget.style.borderColor = alpha(token.muted, 0.7); }}
        onMouseLeave={(e) => { e.currentTarget.style.color = alpha(token.text, 0.7); e.currentTarget.style.borderColor = alpha(token.muted, 0.4); }}
      >
        <User size={15} aria-hidden="true" />
      </Link>
    </header>
  );
}
