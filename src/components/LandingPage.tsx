'use client';

import { type CSSProperties } from 'react';
import Link from 'next/link';
import { Play, ChevronRight } from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import { palette as p, token as t, font as f, alpha } from '@/lib/tokens';

const primaryBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 10,
  background: t.accent, color: t.bg, border: 'none',
  padding: '17px 42px', fontFamily: f.body, fontSize: 14, fontWeight: 700,
  letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', textDecoration: 'none',
  transition: 'background 0.15s ease',
};

// The aurora hero's fluted-glass displacement matte (self-contained data-URI,
// kept as-is from the reference). Referenced by the #ah-fluted filter below but
// never applied to readable content — it stays part of the ambient layer.
const filterImageHref =
  "data:image/svg+xml," +
  encodeURIComponent(`
    <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1' color-interpolation-filters='sRGB'>
      <g>
        <rect width='1' height='1' fill='black' />
        <rect width='1' height='1' fill='url(#red)' style='mix-blend-mode:screen' />
        <rect width='1' height='1' fill='url(#green)' style='mix-blend-mode:screen' />
        <rect width='1' height='1' fill='url(#yellow)' style='mix-blend-mode:screen' />
      </g>
      <defs>
        <radialGradient id='yellow' cx='0' cy='0' r='1'>
          <stop stop-color='yellow' />
          <stop stop-color='yellow' offset='1' stop-opacity='0' />
        </radialGradient>
        <radialGradient id='green' cx='1' cy='0' r='1'>
          <stop stop-color='green' />
          <stop stop-color='green' offset='1' stop-opacity='0' />
        </radialGradient>
        <radialGradient id='red' cx='0' cy='1' r='1'>
          <stop stop-color='red' />
          <stop stop-color='red' offset='1' stop-opacity='0' />
        </radialGradient>
      </defs>
    </svg>
  `);

export default function LandingPage() {
  return (
    <div className="page-fade" style={{ position: 'relative', isolation: 'isolate', display: 'flex', flexDirection: 'column', minHeight: '100vh', background: t.bg, color: t.text, fontFamily: f.body }}>
      <style>{`
        .ah-aurora {
          --stripe-color: #000;
          --bg-filter: blur(10px) opacity(50%) saturate(200%);
          background: var(--stripe-color);
        }
        .ah-aurora-bg {
          position: absolute;
          width: 100%;
          height: 100%;
          inset: 0;
          --stripes: repeating-linear-gradient(100deg, var(--stripe-color) 0%, var(--stripe-color) 7%, transparent 10%, transparent 12%, var(--stripe-color) 16%);
          --rainbow: repeating-linear-gradient(100deg, var(--aurora-1) 10%, var(--aurora-2) 15%, var(--aurora-1) 20%, var(--aurora-3) 25%, var(--aurora-1) 30%);
          background-image: var(--stripes), var(--rainbow);
          background-size: 300%, 200%;
          background-position: 50% 50%, 50% 50%;
          filter: var(--bg-filter);
          mask-image: radial-gradient(ellipse at 100% 0%, black 40%, transparent 70%);
          -webkit-mask-image: radial-gradient(ellipse at 100% 0%, black 40%, transparent 70%);
        }
        .ah-aurora-bg::after {
          content: "";
          position: absolute;
          inset: 0;
          background-image: var(--stripes), var(--rainbow);
          background-size: 200%, 100%;
          animation: ahSmoothBg 60s linear infinite;
          background-attachment: fixed;
          mix-blend-mode: difference;
        }
        @keyframes ahSmoothBg {
          from { background-position: 50% 50%, 50% 50%; }
          to { background-position: 350% 50%, 350% 50%; }
        }
        @media (prefers-reduced-motion: reduce) {
          .ah-aurora-bg::after { animation: none; }
        }
      `}</style>

      {/* The aurora — the landing hero's living ambient backplate (brought as-is). */}
      <div className="ah-aurora" aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        <div className="ah-aurora-bg" />
        {/* Void scrim seats the content for contrast; the aurora glows around the edges. */}
        <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 50% 42%, ${alpha(t.bg, 0.82)} 0%, ${alpha(t.bg, 0.5)} 55%, ${alpha(t.bg, 0.12)} 100%)` }} />
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlnsXlink="http://www.w3.org/1999/xlink"
          colorInterpolationFilters="sRGB" style={{ position: 'absolute', opacity: 0, height: 0, width: 0, pointerEvents: 'none' }} aria-hidden="true" focusable="false">
          <filter id="ah-fluted" primitiveUnits="objectBoundingBox">
            <feImage x="0" y="0" result="image_0" crossOrigin="anonymous" href={filterImageHref} preserveAspectRatio="none meet" width=".03" height="1" />
            <feTile in="image_0" result="tile_0" />
            <feGaussianBlur stdDeviation=".0001" edgeMode="none" in="tile_0" result="bar_smoothness" x="0" y="0" />
            <feDisplacementMap scale=".08" xChannelSelector="R" yChannelSelector="G" in="SourceGraphic" in2="bar_smoothness" result="displacement_0" />
          </filter>
        </svg>
      </div>

      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px', position: 'sticky', top: 0, zIndex: 40, background: t.bg, borderBottom: `1px solid ${alpha(p.newsprint, 0.08)}` }}>
        <Wordmark size={20} href="/" />
        <Link href="/login" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, fontFamily: f.body, fontSize: 13, fontWeight: 600, color: alpha(p.newsprint, 0.85), textDecoration: 'none' }}>Sign in</Link>
      </header>

      <main style={{ position: 'relative', zIndex: 1, flex: 1, maxWidth: 1080, margin: '0 auto', padding: '120px 24px 140px' }}>
        <h1 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 'clamp(48px, 7vw, 88px)', lineHeight: 0.95, letterSpacing: '-0.02em', color: t.text, margin: '0 0 12px', maxWidth: 920 }}>
          Watch films nobody else is showing.
        </h1>

        <div style={{ fontFamily: f.mono, fontSize: 15, color: alpha(p.newsprint, 0.78), marginBottom: 44 }}>
          KSh 750 / month
        </div>

        <Link href="/signup" style={{ ...primaryBtn }}>
          <Play size={15} fill={t.bg} /> Start Watching
        </Link>

        <div style={{ marginTop: 22, fontFamily: f.body, fontSize: 13, color: alpha(p.newsprint, 0.6) }}>
          <Link href="/create" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 24, color: alpha(p.newsprint, 0.8), textDecoration: 'underline', textUnderlineOffset: 3 }}>
            For filmmakers <ChevronRight size={13} />
          </Link>
        </div>
      </main>

      <footer style={{ position: 'sticky', bottom: 0, zIndex: 2, background: alpha(t.bg, 0.92), borderTop: `1px solid ${alpha(p.newsprint, 0.14)}`, padding: '12px 24px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 24, justifyContent: 'space-between' }}>
        <Wordmark size={16} href="/" />
        <div style={{ display: 'flex', gap: 28 }}>
          {['About', 'Press', 'Careers', 'Privacy', 'Terms'].map((item) => (
            <span key={item} style={{ fontFamily: f.body, fontSize: 11, color: t.muted }}>{item}</span>
          ))}
        </div>
        <div style={{ fontFamily: f.body, fontSize: 11, color: t.muted }}>&copy; {new Date().getFullYear()} Arthouse.</div>
      </footer>
    </div>
  );
}