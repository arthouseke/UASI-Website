'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { font, palette, player as P, alpha } from '@/lib/tokens';
import SidePanel from './player/SidePanel';

export interface PlayerFilmInfo {
  title: string;
  year?: string;
  runtime?: string;
  director?: string;
  genres?: string[];
  synopsis?: string;
  detailHref: string;
}

/**
 * The pause details panel — the film's dossier on the right edge, sharing the
 * frame and motion with the chapter list (SidePanel). It floats over the video
 * and never swallows a play/pause tap outside its own surface.
 */
export default function PausePanel({ info, open, onDismiss }: { info: PlayerFilmInfo; open: boolean; onDismiss: () => void }) {
  const meta = [info.year, info.runtime, info.director, ...(info.genres || [])].filter(Boolean) as string[];

  return (
    <SidePanel
      label="Film details"
      title="Details"
      open={open}
      overlay
      width={440}
      onClose={onDismiss}
      bodyStyle={{
        display: 'flex', flexDirection: 'column', justifyContent: 'center',
        padding: '24px 6% 28px', overflowY: 'auto',
      }}
    >
      {meta.length > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap',
          fontFamily: font.mono, fontSize: 10, letterSpacing: '0.08em',
          textTransform: 'uppercase', color: palette.smoke,
        }}>
          {meta.map((m, i) => (
            <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span>{m}</span>
              {i < meta.length - 1 && (
                <span aria-hidden style={{ width: 3, height: 3, background: palette.newsprint, opacity: 0.3 }} />
              )}
            </span>
          ))}
        </div>
      )}

      <h2 style={{
        margin: '0 0 14px', fontSize: 'clamp(24px, 3.6vw, 42px)', fontWeight: 800,
        fontFamily: font.display, letterSpacing: '-0.02em',
        textTransform: 'uppercase', lineHeight: 0.95, color: palette.newsprint,
      }}>
        {info.title}
      </h2>

      {info.synopsis && (
        <p style={{
          margin: '0 0 20px', fontSize: 13, lineHeight: 1.7, color: alpha(palette.newsprint, 0.72),
          fontFamily: font.body, fontWeight: 300,
          display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden',
        }}>
          {info.synopsis}
        </p>
      )}

      <Link
        href={info.detailHref}
        style={{
          alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '9px 0', background: 'none', color: palette.newsprint, textDecoration: 'none',
          fontFamily: font.body, fontSize: 11, fontWeight: 600,
          letterSpacing: '0.14em', textTransform: 'uppercase',
          borderBottom: `1px solid ${P.playhead}`,
        }}
      >
        Film Details <ArrowRight size={13} />
      </Link>
    </SidePanel>
  );
}
