'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ScoredFilm } from '@/lib/taste';
import { alpha, font, radius, token } from '@/lib/tokens';

/**
 * "If this stayed with you" — the film page's recommendation rail.
 *
 * The engine still computes a plain-language relation for every card (it is
 * how the recommendation is audited in tests and how `taste.ts` explains
 * itself), but the rail does not print it. A caption under every poster turned
 * an editorial row into a debug readout; the section's own paragraph already
 * says what the row is and what it will never be.
 */
export default function SuggestedRail({ items }: { items: ScoredFilm[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setOverflowing(el.scrollWidth - el.clientWidth > 8);
  }, []);

  useEffect(() => {
    measure();
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure, items.length]);

  const shift = (dir: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    // Move by a viewport of cards, not one card — a 20-card rail should not
    // need twenty clicks to reach the end.
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: 'smooth' });
  };

  if (items.length === 0) {
    return (
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: token.muted, maxWidth: 560 }}>
        Nothing in the library shares a director, a writer, a collection or a
        genre with this film yet.
      </p>
    );
  }

  return (
    <div>
      <div
        ref={scrollerRef}
        style={{
          display: 'flex',
          gap: 16,
          overflowX: 'auto',
          paddingBottom: 6,
          scrollbarWidth: 'none',
          scrollSnapType: 'x proximity',
        }}
      >
        {items.map(({ film }) => (
          <Link
            key={film.id}
            href={`/film/${film.id}`}
            style={{
              flexShrink: 0,
              width: 172,
              textDecoration: 'none',
              scrollSnapAlign: 'start',
              display: 'block',
            }}
          >
            <div
              style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '2 / 3',
                overflow: 'hidden',
                background: alpha(token.text, 0.03),
                border: `1px solid ${alpha(token.text, 0.1)}`,
                borderRadius: radius.md,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={film.portrait || film.hero}
                alt=""
                loading="lazy"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </div>
            <div style={{ marginTop: 9 }}>
              <div
                style={{
                  fontFamily: font.body,
                  fontSize: 12.5,
                  fontWeight: 600,
                  lineHeight: 1.3,
                  color: token.text,
                }}
              >
                {film.title}
              </div>
              <div style={{ marginTop: 2, fontFamily: font.mono, fontSize: 10, color: token.muted }}>
                {film.year}
              </div>
            </div>
          </Link>
        ))}
      </div>

      {overflowing && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          {[
            { dir: -1, label: 'Scroll suggestions left', Icon: ChevronLeft },
            { dir: 1, label: 'Scroll suggestions right', Icon: ChevronRight },
          ].map(({ dir, label, Icon }) => (
            <button
              key={dir}
              type="button"
              onClick={() => shift(dir)}
              aria-label={label}
              style={{
                width: 34,
                height: 34,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
                border: `1px solid ${alpha(token.muted, 0.35)}`,
                borderRadius: radius.md,
                color: token.muted,
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = token.apparatus;
                e.currentTarget.style.color = token.text;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = alpha(token.muted, 0.35);
                e.currentTarget.style.color = token.muted;
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = token.apparatus;
                e.currentTarget.style.color = token.text;
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = alpha(token.muted, 0.35);
                e.currentTarget.style.color = token.muted;
              }}
            >
              <Icon size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
