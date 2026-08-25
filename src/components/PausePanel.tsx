'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export interface PlayerFilmInfo {
  title: string;
  year?: string;
  runtime?: string;
  director?: string;
  genres?: string[];
  synopsis?: string;
  detailHref: string;
}

const ACCENT = '#E8362F';
const TEXT = '#EDE6D6';

export default function PausePanel({ info, visible }: { info: PlayerFilmInfo; visible: boolean }) {
  if (!visible) return null;

  const meta = [info.year, info.runtime, info.director, ...(info.genres || [])].filter(Boolean) as string[];

  return (
    <div
      className="ah-pause-panel"
      style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
        background: 'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.08) 38%, rgba(0,0,0,0.78) 100%)',
      }}
    >
      <div style={{ width: 'min(400px, 84vw)', padding: '0 6% 0 0', color: TEXT }}>
        {meta.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
            {meta.map((m, i) => (
              <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 10.5, letterSpacing: '0.08em', color: 'rgba(237,230,214,0.6)', fontFamily: "'Hanken Grotesk', sans-serif", textTransform: 'uppercase' }}>{m}</span>
                {i < meta.length - 1 && <span style={{ display: 'inline-block', width: 1, height: 9, background: 'rgba(237,230,214,0.25)' }} />}
              </span>
            ))}
          </div>
        )}
        <h2 style={{ margin: 0, fontSize: 'clamp(24px, 3.6vw, 40px)', fontWeight: 800, fontFamily: "'Syne', sans-serif", letterSpacing: '-0.02em', textTransform: 'uppercase', lineHeight: 0.95 }}>{info.title}</h2>
        {info.synopsis && (
          <p style={{ margin: '12px 0 0', fontSize: 13, lineHeight: 1.65, color: 'rgba(237,230,214,0.72)', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300,
            display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {info.synopsis}
          </p>
        )}
        <Link
          href={info.detailHref}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8,
            marginTop: 18, padding: '9px 16px', background: ACCENT, color: TEXT, textDecoration: 'none',
            fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase',
          }}
        >
          More Details <ArrowRight size={13} />
        </Link>
      </div>
    </div>
  );
}