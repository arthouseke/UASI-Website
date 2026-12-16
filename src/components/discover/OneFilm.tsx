'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Play, Shuffle } from 'lucide-react';
import type { Film } from '@/lib/allFilms';
import { formatMinutes } from '@/lib/resume';
import { alpha, font, radius, token } from '@/lib/tokens';

/**
 * One film, not a feed.
 *
 * The anti-infinite-scroll gesture: the page hands you a single film and offers
 * to swap it for another single film. There is no queue, no autoplay, no "up
 * next". The pool excludes anything already in the member's watch history, so
 * "another" never re-offers something they are mid-way through — resuming is
 * Home's job.
 *
 * `index` starts at 0 on both server and client so hydration matches; the only
 * randomness happens inside the click handler.
 */
export default function OneFilm({ pool }: { pool: Film[] }) {
  const [index, setIndex] = useState(0);

  if (pool.length === 0) return null;
  const film = pool[Math.min(index, pool.length - 1)];

  const another = () => {
    if (pool.length < 2) return;
    let next = index;
    while (next === index) next = Math.floor(Math.random() * pool.length);
    setIndex(next);
  };

  const runtime = formatMinutes(film.runtime);
  const meta = [film.year, runtime, film.genres.slice(0, 2).join(' · ')].filter(Boolean).join(' · ');

  return (
    <div>
      <style>{`
        .ah-onefilm { display: grid; grid-template-columns: 1fr; gap: 20px; align-items: start; }
        .ah-onefilm-poster { display: block; width: 100%; max-width: 160px; text-decoration: none; }
        .ah-onefilm-title { font-size: 26px; }
        @media (min-width: 768px) {
          .ah-onefilm { grid-template-columns: 220px 1fr; gap: 32px; }
          .ah-onefilm-poster { max-width: 220px; }
          .ah-onefilm-title { font-size: 34px; }
        }
      `}</style>
    <div
      className="ah-onefilm"
      style={{
        borderTop: `1px solid ${token.line}`,
        paddingTop: 28,
      }}
    >
      <Link
        href={`/film/${film.id}`}
        className="ah-onefilm-poster"
      >
        <div
          style={{
            width: '100%',
            aspectRatio: '2 / 3',
            overflow: 'hidden',
            borderRadius: radius.md,
            background: alpha(token.text, 0.03),
            border: `1px solid ${alpha(token.text, 0.1)}`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={film.portrait || film.hero}
            alt={film.title}
            loading="lazy"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
      </Link>

      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontFamily: font.mono,
            fontSize: 10.5,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: token.muted,
            marginBottom: 12,
          }}
        >
          One film at a time
        </div>

        {/* The swapped film is announced: the title is the only thing that
            changes on screen, so a screen reader needs it read out. */}
        <div aria-live="polite" aria-atomic="true">
          <h3
            className="ah-onefilm-title"
            style={{
              fontFamily: font.display,
              fontWeight: 800,
              lineHeight: 1.02,
              letterSpacing: '-0.02em',
              color: token.text,
              margin: '0 0 10px',
            }}
          >
            {film.title}
          </h3>
          <div style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, letterSpacing: '0.04em' }}>
            {meta}
          </div>
        </div>

        {(film.synopsis || film.tagline) && (
          <p
            style={{
              fontFamily: font.body,
              fontSize: 13.5,
              lineHeight: 1.65,
              color: alpha(token.text, 0.72),
              margin: '14px 0 22px',
              maxWidth: 520,
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {film.synopsis || film.tagline}
          </p>
        )}

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <Link
            href={`/watch/${film.id}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              minHeight: 40,
              padding: '10px 22px',
              background: token.accent,
              color: token.bg,
              border: `1px solid ${token.accent}`,
              borderRadius: radius.md,
              fontFamily: font.body,
              fontWeight: 700,
              fontSize: 11,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              textDecoration: 'none',
            }}
          >
            <Play size={11} fill={token.bg} color={token.bg} /> Watch
          </Link>
          <Link
            href={`/film/${film.id}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 40,
              padding: '10px 20px',
              background: 'transparent',
              color: token.text,
              border: `1px solid ${alpha(token.muted, 0.4)}`,
              borderRadius: radius.md,
              fontFamily: font.body,
              fontWeight: 600,
              fontSize: 11,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              textDecoration: 'none',
            }}
          >
            Details
          </Link>
          <button
            type="button"
            onClick={another}
            disabled={pool.length < 2}
            aria-label="Show another film"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              minHeight: 40,
              padding: '10px 14px',
              background: 'transparent',
              color: token.muted,
              border: 'none',
              fontFamily: font.mono,
              fontSize: 10.5,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              cursor: pool.length < 2 ? 'default' : 'pointer',
              opacity: pool.length < 2 ? 0.55 : 1,
            }}
          >
            <Shuffle size={12} /> Another
          </button>
        </div>
      </div>
    </div>
    </div>
  );
}
