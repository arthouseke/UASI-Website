'use client';

import React from 'react';

// Shared visual tokens for wizard steps — matches the rest of the app.

export const ACCENT = '#E8362F';
export const TEXT = '#EDE6D6';
export const MUTED = 'rgba(237,230,214,0.35)';
export const BORDER = 'rgba(255,255,255,0.09)';
export const PANEL = '#1a1a1a';

export const card: React.CSSProperties = {
  background: '#1a1a1a',
  border: `1px solid ${BORDER}`,
  borderRadius: 2,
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

export const inp: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  background: 'rgba(255,255,255,0.04)',
  border: `1px solid ${BORDER}`,
  color: TEXT,
  fontSize: 13,
  fontFamily: "'Hanken Grotesk', sans-serif",
  
  borderRadius: 2,
  boxSizing: 'border-box',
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