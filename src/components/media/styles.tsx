'use client';

// Shared visual tokens for the media editing components. Matches the rest of
// the app (dark editorial theme, burgundy accent).

export const ACCENT = '#E8362F';
export const TEXT = '#EDE6D6';
export const MUTED = 'rgba(237,230,214,0.35)';
export const BORDER = 'rgba(255,255,255,0.09)';
export const PANEL = '#171717';

export const CLIP: React.CSSProperties = { clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' };

export const lbl: React.CSSProperties = {
  fontSize: 10, letterSpacing: '0.12em', color: MUTED, textTransform: 'uppercase',
  display: 'block', marginBottom: 6, fontWeight: 600,
};

export const inp: React.CSSProperties = {
  width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)',
  border: `1px solid ${BORDER}`, color: TEXT, fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif", 
};

export const dropzone: React.CSSProperties = {
  border: `2px dashed rgba(155,160,172,0.35)`, cursor: 'pointer', overflow: 'hidden',
  position: 'relative', background: 'rgba(255,255,255,0.02)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  textAlign: 'center', borderRadius: 2,
};

export const ghostBtn: React.CSSProperties = {
  backgroundColor: 'transparent', color: TEXT, border: 'none', cursor: 'pointer',
  fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 10, letterSpacing: '0.08em',
  textTransform: 'uppercase', fontWeight: 600, padding: 4,
};

export const smallBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 5,
  background: 'rgba(255,255,255,0.04)', border: `1px solid ${BORDER}`,
  color: 'rgba(237,230,214,0.7)', padding: '6px 10px', fontSize: 9,
  fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 600, letterSpacing: '0.08em',
  textTransform: 'uppercase', cursor: 'pointer', borderRadius: 2,
};

export const accentBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 5,
  background: ACCENT, border: `1px solid ${ACCENT}`, color: TEXT,
  padding: '7px 12px', fontSize: 10, fontFamily: "'Hanken Grotesk', sans-serif",
  fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
  cursor: 'pointer', borderRadius: 2,
};

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}