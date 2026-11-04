'use client';

/**
 * The film strip, rendered the way /browse renders it: portrait posters in a
 * horizontal row, title under each. The admin console's old row editor showed
 * films as text chips, which is why an admin could not tell a rail from a list.
 *
 * Read-only when no handlers are passed (rule-driven doors), editable when both
 * `onRemove` and `onMove` are given (hand-picked doors).
 */

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { alpha, font, radius, token } from '@/lib/tokens';

export interface StripFilm {
  id: number;
  title: string;
  year: string;
  portrait: string;
}

const CARD_WIDTH = 84;

const iconButton: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 24,
  height: 24,
  padding: 0,
  background: alpha(token.bg, 0.86),
  border: `1px solid ${alpha(token.muted, 0.35)}`,
  borderRadius: radius.md,
  color: token.text,
  cursor: 'pointer',
};

export default function PosterStrip({
  films,
  doorLabel,
  onRemove,
  onMove,
  emptyLabel = 'No films',
}: {
  films: StripFilm[];
  doorLabel: string;
  onRemove?: (id: number) => void;
  onMove?: (index: number, dir: -1 | 1) => void;
  emptyLabel?: string;
}) {
  if (films.length === 0) {
    return (
      <div
        style={{
          border: `1px dashed ${alpha(token.muted, 0.3)}`,
          borderRadius: radius.md,
          padding: '16px 18px',
          fontSize: 12,
          fontFamily: font.body,
          color: token.muted,
        }}
      >
        {emptyLabel}
      </div>
    );
  }

  const editable = Boolean(onRemove && onMove);

  return (
    <ul
      role="list"
      aria-label={`Films in ${doorLabel}`}
      style={{
        listStyle: 'none',
        margin: 0,
        padding: '2px 0 6px',
        display: 'flex',
        gap: 10,
        overflowX: 'auto',
        overflowY: 'hidden',
      }}
    >
      {films.map((film, index) => (
        <li key={film.id} role="listitem" style={{ flex: `0 0 ${CARD_WIDTH}px`, width: CARD_WIDTH }}>
          <div
            style={{
              position: 'relative',
              width: '100%',
              aspectRatio: '2 / 3',
              borderRadius: radius.md,
              overflow: 'hidden',
              background: alpha(token.text, 0.03),
              border: `1px solid ${alpha(token.text, 0.1)}`,
            }}
          >
            {film.portrait ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={film.portrait}
                alt=""
                loading="lazy"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <div
                aria-hidden="true"
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: font.mono,
                  fontSize: 9,
                  letterSpacing: '0.1em',
                  color: token.muted,
                  textTransform: 'uppercase',
                }}
              >
                No art
              </div>
            )}

            {editable && (
              <button
                type="button"
                onClick={() => onRemove!(film.id)}
                aria-label={`Remove ${film.title} from ${doorLabel}`}
                title={`Remove ${film.title}`}
                style={{ ...iconButton, position: 'absolute', top: 4, right: 4 }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div
            style={{
              marginTop: 6,
              fontFamily: font.body,
              fontSize: 11,
              lineHeight: 1.3,
              color: token.text,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={film.title}
          >
            {film.title}
          </div>
          <div style={{ fontFamily: font.mono, fontSize: 9.5, color: token.muted, letterSpacing: '0.04em' }}>
            {film.year || '—'}
          </div>

          {editable && (
            <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
              <button
                type="button"
                onClick={() => onMove!(index, -1)}
                disabled={index === 0}
                aria-label={`Move ${film.title} earlier in ${doorLabel}`}
                style={{
                  ...iconButton,
                  width: 24,
                  height: 24,
                  background: 'transparent',
                  border: `1px solid ${alpha(token.muted, 0.25)}`,
                  color: index === 0 ? alpha(token.muted, 0.45) : token.muted,
                  cursor: index === 0 ? 'default' : 'pointer',
                }}
              >
                <ChevronLeft size={12} />
              </button>
              <button
                type="button"
                onClick={() => onMove!(index, 1)}
                disabled={index === films.length - 1}
                aria-label={`Move ${film.title} later in ${doorLabel}`}
                style={{
                  ...iconButton,
                  width: 24,
                  height: 24,
                  background: 'transparent',
                  border: `1px solid ${alpha(token.muted, 0.25)}`,
                  color: index === films.length - 1 ? alpha(token.muted, 0.45) : token.muted,
                  cursor: index === films.length - 1 ? 'default' : 'pointer',
                }}
              >
                <ChevronRight size={12} />
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
