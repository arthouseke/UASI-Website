'use client';

import { token, font, alpha } from '@/lib/tokens';

// Studio shared primitives — spec §2 global patterns, never redefined per page.

/** Mono number-stat — the only format a number takes on Studio. */
export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div>
      <div style={{ fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted, fontWeight: 600, marginBottom: 6 }}>{label}</div>
      <div style={{ fontFamily: font.mono, fontSize: 22, fontWeight: 500, color: token.text, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {hint ? <div style={{ fontSize: 10, color: token.muted, marginTop: 4 }}>{hint}</div> : null}
    </div>
  );
}

export type PhaseGlyph = 'live' | 'processing' | 'needs_attention' | 'review' | 'draft';

/**
 * Status pill — spec §2: Blue = Live/confirmed and ONLY that. Processing and
 * Needs attention are label + glyph (● / ◐), never a new semantic color.
 */
export function PhasePill({ phase, label }: { phase: PhaseGlyph; label?: string }) {
  const isLive = phase === 'live';
  const glyph = isLive ? '●' : phase === 'processing' || phase === 'needs_attention' ? '◐' : '●';
  const color = isLive ? token.apparatus : token.muted;
  const text = label || (phase === 'live' ? 'Live' : phase === 'needs_attention' ? 'Needs attention' : phase === 'processing' ? 'Processing' : phase === 'review' ? 'In review' : 'Draft');
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 7,
      fontFamily: font.mono, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase',
      color, fontWeight: 500,
    }}>
      <span style={{ fontSize: 9, lineHeight: 1 }}>{glyph}</span>
      {text}
    </span>
  );
}

/** Riso primary button (the main "action" surface on Studio). */
export function PrimaryButton({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8,
        background: disabled ? alpha(token.accent, 0.25) : token.accent,
        border: `1px solid ${disabled ? alpha(token.accent, 0.25) : token.accent}`,
        color: token.text, fontFamily: font.body, fontSize: 11, fontWeight: 700,
        letterSpacing: '0.1em', textTransform: 'uppercase', cursor: disabled ? 'default' : 'pointer',
        padding: '11px 20px',
      }}>
      {children}
    </button>
  );
}

/** Card — flat hairline panel (no AF brackets, no blur-to-sharp reveal). */
export function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: token.surface, border: `1px solid ${token.hairline}`, padding: 20, ...style }}>
      {children}
    </div>
  );
}

/** Section header — mono eyebrow + Syne title + optional sub + right actions. */
export function SectionHead({ eyebrow, title, sub, actions }: { eyebrow?: string; title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
      <div>
        {eyebrow ? <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.18em', textTransform: 'uppercase', color: token.accent, fontWeight: 600, marginBottom: 8 }}>{eyebrow}</div> : null}
        <h1 style={{ margin: 0, fontFamily: font.display, fontSize: 28, fontWeight: 800, color: token.text, letterSpacing: '-0.02em' }}>{title}</h1>
        {sub ? <p style={{ margin: '6px 0 0', fontSize: 13, color: token.muted, maxWidth: 560 }}>{sub}</p> : null}
      </div>
      {actions}
    </div>
  );
}

/** Standards seal — the DESIGN.md seal's first real use on films that met the standard. */
export function Seal() {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 20, height: 20, borderRadius: '50%',
      border: '1px dashed rgba(237,230,214,0.55)',
      color: token.text, fontFamily: font.mono, fontSize: 8, fontWeight: 600,
      transform: 'rotate(-8deg)', marginLeft: 8, flexShrink: 0,
    }} title="Met the standard">
      OK
    </span>
  );
}

/** Small mono label (Big Shoulders voice would prefer body at this size; keep tabular). */
export function MonoTag({ children, color = token.muted }: { children: React.ReactNode; color?: string }) {
  return (
    <span style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color }}>
      {children}
    </span>
  );
}