'use client';

import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { font } from '@/lib/tokens';

export interface PlayerFilmInfo {
  title: string;
  year?: string;
  runtime?: string;
  director?: string;
  genres?: string[];
  synopsis?: string;
  detailHref: string;
}

const T = '#EDE6D6';
const R = '#E8362F';
const S = '#9BA0AC';
// Flat panel — Void fill + hairline border-left, no gradient scrim (§9).
const VOID_PANEL = '#050505';
const HAIRLINE = 'rgba(237,230,214,0.16)';

export default function PausePanel({ info, visible, onDismiss }: { info: PlayerFilmInfo; visible: boolean; onDismiss: () => void }) {
  if (!visible) return null;

  const meta = [info.year, info.runtime, info.director, ...(info.genres || [])].filter(Boolean) as string[];

  return (
    <div
      className="ah-pause-panel"
      style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        display: 'flex', justifyContent: 'flex-end',
      }}
    >
      {/* ── dismiss button — bottom-left, more visible ── */}
      <button
        onClick={(e) => { e.stopPropagation(); onDismiss(); }}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          position: 'absolute', bottom: 28, left: 'min(440px, 80vw)', transform: 'translateX(calc(-100% - 6%))', zIndex: 5,
          pointerEvents: 'auto', background: 'rgba(5,5,5,0.55)', border: '1px solid rgba(237,230,214,0.14)',
          cursor: 'pointer', padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: 6,
          borderRadius: 2, color: 'rgba(237,230,214,0.6)', fontFamily: font.body, fontSize: 10,
          fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', transition: 'all 0.15s',
        }}
        onMouseEnter={e => { e.currentTarget.style.color = T; e.currentTarget.style.borderColor = 'rgba(237,230,214,0.25)'; }}
        onMouseLeave={e => { e.currentTarget.style.color = 'rgba(237,230,214,0.6)'; e.currentTarget.style.borderColor = 'rgba(237,230,214,0.14)'; }}
        aria-label="Hide film details"
      >
        <X size={12} /> Dismiss
      </button>
      <div style={{
        width: 'min(440px, 80vw)',
        background: VOID_PANEL,
        borderLeft: `1px solid ${HAIRLINE}`,
        padding: '0 6%',
        display: 'flex', flexDirection: 'column', justifyContent: 'center',
        color: T,
      }}>

        {meta.length > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap',
            fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.08em',
            textTransform: 'uppercase', color: S,
          }}>
            {meta.map((m, i) => (
              <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span>{m}</span>
                {i < meta.length - 1 && (
                  <span style={{ width: 3, height: 3, background: T, opacity: 0.3 }} />
                )}
              </span>
            ))}
          </div>
        )}

        <h2 style={{
          margin: '0 0 14px', fontSize: 'clamp(24px, 3.6vw, 42px)', fontWeight: 800,
          fontFamily: "'Syne', sans-serif", letterSpacing: '-0.02em',
          textTransform: 'uppercase', lineHeight: 0.95, color: T,
        }}>
          {info.title}
        </h2>

        {info.synopsis && (
          <p style={{
            margin: '0 0 20px', fontSize: 13, lineHeight: 1.7, color: 'rgba(237,230,214,0.65)',
            fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300,
            display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {info.synopsis}
          </p>
        )}

        <Link
          href={info.detailHref}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '9px 0', background: 'none', color: T, textDecoration: 'none',
            fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, fontWeight: 600,
            letterSpacing: '0.14em', textTransform: 'uppercase',
            borderBottom: `1px solid ${R}`,
          }}
        >
          Film Details <ArrowRight size={13} />
        </Link>

      </div>
    </div>
  );
}