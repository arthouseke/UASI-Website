'use client';

/**
 * The parts of `/browse` no admin owns.
 *
 * Three of the page's five sections are computed — the personal door from the
 * member's own history, the ways-in lenses from the catalogue, and the closing
 * "one film" picker from what a member has not watched. They are rendered here
 * as statements rather than controls, so nobody goes hunting for a field that
 * does not exist, and the shapes stay recognisable next to the editable doors.
 */

import { Lock } from 'lucide-react';
import { alpha, font, radius, token } from '@/lib/tokens';

export interface CodeOwnedChip {
  label: string;
  value: string;
}

export default function CodeOwnedDoor({
  id,
  number,
  title,
  statement,
  chips,
}: {
  id: string;
  number: number;
  title: string;
  statement: string;
  chips?: CodeOwnedChip[];
}) {
  return (
    <section
      aria-labelledby={id}
      style={{
        background: 'transparent',
        border: `1px dashed ${alpha(token.muted, 0.28)}`,
        borderRadius: radius.md,
        padding: '14px 16px',
        marginBottom: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <h4
          id={id}
          style={{
            margin: 0,
            flex: '1 1 160px',
            minWidth: 0,
            fontFamily: font.mono,
            fontSize: 10.5,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: token.text,
          }}
        >
          {number} · {title}
        </h4>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontFamily: font.mono,
            fontSize: 9,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: token.muted,
          }}
        >
          <Lock size={10} aria-hidden="true" /> Code-owned
        </span>
      </div>

      <p style={{ margin: 0, maxWidth: 620, fontFamily: font.body, fontSize: 12, lineHeight: 1.6, color: token.muted }}>
        {statement}
      </p>

      {chips && chips.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {chips.map(chip => (
            <span
              key={`${chip.label}-${chip.value}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '3px 8px',
                border: `1px solid ${alpha(token.muted, 0.28)}`,
                borderRadius: radius.md,
                fontFamily: font.body,
                fontSize: 11,
                color: token.text,
              }}
            >
              {chip.label}
              <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{chip.value}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
