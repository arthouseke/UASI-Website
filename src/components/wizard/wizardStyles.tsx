'use client';

import React from 'react';
import { control, font, token } from '@/lib/tokens';

// Shared visual tokens for wizard steps — now sourced from the one token system.
// These re-exported aliases keep existing wizard imports working; new code
// should consume `@/lib/tokens` directly.

export const ACCENT = token.accent;
export const TEXT = token.text;
export const MUTED = token.muted;
export const BORDER = control.fieldBorder;
export const PANEL = token.surface;

export const card: React.CSSProperties = {
  background: token.surface,
  border: `1px solid ${control.chrome}`,
  borderRadius: 8,
  padding: 24,
  marginBottom: 20,
};

export const cardTitle: React.CSSProperties = {
  fontSize: 12,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  color: 'rgba(237,230,214,0.55)',
  fontWeight: 700,
  margin: '0 0 4px',
};

export const cardHint: React.CSSProperties = {
  fontSize: 11,
  color: 'rgba(237,230,214,0.35)',
  margin: '0 0 16px',
};

export const lbl: React.CSSProperties = {
  fontSize: 10,
  letterSpacing: '0.12em',
  color: MUTED,
  textTransform: 'uppercase',
  display: 'block',
  marginBottom: 6,
  fontWeight: 600,
};

// The auth-island field baseline — the one treatment for every wizard input.
export const inp: React.CSSProperties = {
  width: '100%',
  padding: '13px 14px',
  background: control.fieldBg,
  border: `1px solid ${control.fieldBorder}`,
  color: TEXT,
  fontSize: 14,
  fontFamily: font.body,
  borderRadius: 8,
  boxSizing: 'border-box',
  outline: 'none',
  transition: 'border 0.15s ease, background 0.15s ease',
};

export const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 };

export function Field({ label, children, wide, required }: { label: string; children: React.ReactNode; wide?: boolean; required?: boolean }) {
  return React.createElement(
    'div',
    wide ? { style: { gridColumn: '1 / -1' } } : undefined,
    React.createElement('label', { style: lbl }, label, ' ', required ? React.createElement('span', { style: { color: ACCENT } }, '*') : null),
    children,
  );
}