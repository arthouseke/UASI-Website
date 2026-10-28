'use client';

import Link from 'next/link';
import { alpha, font, radius, token } from '@/lib/tokens';

/**
 * The system's poster card — one component for every rail on the dashboard.
 *
 * It was copied by hand into Continue Watching, the editorial rows and the
 * filmmaker teasers; each copy drifted (one had a hover border, one did not, one
 * carried the seal, one dropped the year). One card, one behaviour: a hairline
 * at rest, the Blue focus ring on hover/focus, and the seal only for films that
 * actually carry it.
 */
export interface PosterFilm {
  id: number;
  title: string;
  year?: string;
  portrait?: string;
  hero?: string;
  arthouse?: boolean;
}

export default function PosterCard({
  film,
  href,
  width,
  progress,
  reason,
  caption,
  seal = false,
  onClick,
}: {
  film: PosterFilm;
  href: string;
  width: number;
  /** 0..100 — renders the Blue progress rail under the poster. */
  progress?: number;
  /** Mono caption under the title (e.g. 'Same director · Kelly Reichardt'). */
  reason?: string;
  /** Replaces the year line. */
  caption?: string;
  seal?: boolean;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '2 / 3',
          overflow: 'hidden',
          borderRadius: radius.md,
          background: alpha(token.text, 0.03),
          border: `1px solid ${alpha(token.text, 0.1)}`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={film.portrait || film.hero}
          alt=""
          loading="lazy"
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
        {seal && (
          <span
            title="Met the standard"
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 20,
              height: 20,
              borderRadius: '50%',
              border: `1px dashed ${alpha(token.text, 0.65)}`,
              color: token.text,
              fontFamily: font.mono,
              fontSize: 8,
              fontWeight: 600,
              transform: 'rotate(-8deg)',
              background: alpha(token.bg, 0.6),
            }}
          >
            OK
          </span>
        )}
        {progress !== undefined && (
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, background: alpha(token.text, 0.14) }}>
            <div
              style={{
                height: '100%',
                background: token.apparatus,
                transform: `scaleX(${Math.min(Math.max(progress, 0), 100) / 100})`,
                transformOrigin: 'left',
              }}
            />
          </div>
        )}
      </div>
      <div style={{ marginTop: 9 }}>
        <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, lineHeight: 1.3, color: token.text }}>
          {film.title}
        </div>
        {(caption || film.year) && (
          <div style={{ marginTop: 2, fontFamily: font.mono, fontSize: 10, color: token.muted }}>
            {caption || film.year}
          </div>
        )}
        {reason && (
          <div style={{ marginTop: 4, fontFamily: font.mono, fontSize: 10, lineHeight: 1.45, color: token.muted }}>
            {reason}
          </div>
        )}
      </div>
    </>
  );

  return (
    <Link
      href={href}
      onClick={onClick}
      style={{ flexShrink: 0, width, display: 'block', textDecoration: 'none' }}
    >
      {inner}
    </Link>
  );
}
