'use client';

/**
 * Section 1 of the Discover editor: the one film at the top of `/browse`.
 *
 * The page renders three things here — a poster, a title + meta line, a body
 * paragraph and a mono caption — so the card shows exactly those, plus the two
 * fields that own them. Two fields, two jobs:
 *
 *   Intro paragraph -> `meta.blurb` -> the body copy under the title
 *   Caption         -> `meta.note`  -> the mono apparatus line above the CTAs
 *
 * `meta.note` is intentionally absent from the paragraph's fallback chain
 * (`blurb || tagline || synopsis`), or an admin who fills both boxes would print
 * the same sentence twice.
 */

import { AlertTriangle } from 'lucide-react';
import { FilmSearchInput, sectionInput, type FilmLite } from '../adminEditors';
import { alpha, font, radius, token } from '@/lib/tokens';
import { metaLine } from './draft';
import type { AdminFilmRow } from '@/lib/adminFilms';

const label: React.CSSProperties = {
  display: 'block',
  marginBottom: 4,
  fontFamily: font.body,
  fontSize: 10,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  // Smoke fails as small text on the raised #1a1a1a card (DESIGN.md §9).
  color: token.muted,
};

export default function FrontDoorCard({
  film,
  warning,
  blurb,
  note,
  onBlurb,
  onNote,
  onPick,
  onClear,
  films,
}: {
  film: AdminFilmRow | null;
  /** Why the pick will not render, or null. Computed by the shell. */
  warning: string | null;
  blurb: string;
  note: string;
  onBlurb: (value: string) => void;
  onNote: (value: string) => void;
  onPick: (id: number | null) => void;
  onClear: () => void;
  films: FilmLite[];
}) {
  const shown = blurb.trim()
    ? 'your intro paragraph'
    : film?.tagline
      ? 'the film’s tagline'
      : 'the film’s synopsis';

  return (
    <section
      aria-labelledby="discover-front-door"
      className="ah-front-card"
      style={{
        background: token.surface,
        border: `1px solid ${alpha(token.text, 0.07)}`,
        borderRadius: radius.md,
        marginBottom: 16,
      }}
    >
      <style>{`
        .ah-front-card { padding: 16px; }
        .ah-front-grid { display: grid; grid-template-columns: 1fr; gap: 16px; align-items: start; }
        @media (min-width: 768px) {
          .ah-front-card { padding: 20px; }
          .ah-front-grid { grid-template-columns: 120px 1fr; gap: 20px; }
        }
      `}</style>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <h3
          id="discover-front-door"
          style={{
            margin: 0,
            fontFamily: font.mono,
            fontSize: 10.5,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: token.text,
          }}
        >
          1 · Front door
        </h3>
        <span style={{ fontFamily: font.body, fontSize: 11, color: token.muted }}>
          The one film at the top of the page.
        </span>
      </div>

      <div className="ah-front-grid">
        <div
          style={{
            width: '100%',
            maxWidth: 120,
            aspectRatio: '2 / 3',
            borderRadius: radius.md,
            overflow: 'hidden',
            background: alpha(token.text, 0.03),
            border: `1px solid ${alpha(token.text, 0.1)}`,
          }}
        >
          {film?.portrait ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={film.portrait}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: font.mono,
                fontSize: 9,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: token.muted,
                textAlign: 'center',
                padding: 8,
              }}
            >
              {film ? 'No poster' : 'Empty'}
            </div>
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          {film ? (
            <>
              <div
                style={{
                  fontFamily: font.display,
                  fontWeight: 800,
                  fontSize: 20,
                  lineHeight: 1.1,
                  color: token.text,
                  marginBottom: 4,
                }}
              >
                {film.title}
              </div>
              <div style={{ fontFamily: font.mono, fontSize: 10.5, color: token.muted, letterSpacing: '0.04em', marginBottom: 16 }}>
                {metaLine(film)}
              </div>
            </>
          ) : (
            <div style={{ fontFamily: font.body, fontSize: 13, color: token.muted, marginBottom: 14 }}>
              No film picked. The page shows the newest Arthouse Original instead.
            </div>
          )}

          <div style={{ maxWidth: 420 }}>
            <FilmSearchInput
              films={films}
              value={film?.id ?? null}
              onChange={onPick}
              placeholder="Choose the front-door film…"
              ariaLabel="Choose the front-door film"
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <label htmlFor="front-door-blurb" style={label}>
              Intro paragraph
            </label>
            <textarea
              id="front-door-blurb"
              value={blurb}
              onChange={e => onBlurb(e.target.value)}
              rows={3}
              placeholder={film?.tagline || 'One or two sentences about this film…'}
              style={{ ...sectionInput, maxWidth: '100%', resize: 'vertical', lineHeight: 1.55 }}
            />
            <div style={{ marginTop: 6, fontFamily: font.body, fontSize: 11, color: token.muted }}>
              Shown as: {shown}
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <label htmlFor="front-door-caption" style={label}>
              Caption
            </label>
            <input
              id="front-door-caption"
              value={note}
              onChange={e => onNote(e.target.value)}
              placeholder="e.g. Restored 4K · In cinemas now"
              style={{ ...sectionInput, maxWidth: '100%' }}
            />
            <div style={{ marginTop: 6, fontFamily: font.body, fontSize: 11, color: token.muted }}>
              A single mono line between the paragraph and the buttons. Emitted only when filled.
            </div>
          </div>

          {film && (
            <button
              type="button"
              onClick={onClear}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 28,
                marginTop: 14,
                padding: '6px 12px',
                background: 'transparent',
                border: `1px solid ${alpha(token.muted, 0.4)}`,
                borderRadius: radius.md,
                color: token.text,
                fontFamily: font.body,
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              Clear the front door
            </button>
          )}
        </div>
      </div>

      {warning && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            marginTop: 16,
            padding: '10px 12px',
            background: alpha(token.apparatus, 0.12),
            border: `1px solid ${alpha(token.apparatus, 0.45)}`,
            borderRadius: radius.md,
            fontFamily: font.body,
            fontSize: 12,
            lineHeight: 1.5,
            color: token.text,
          }}
        >
          <AlertTriangle size={13} color={token.apparatus} style={{ marginTop: 1, flex: '0 0 auto' }} aria-hidden="true" />
          <span>{warning}</span>
        </div>
      )}
    </section>
  );
}

/**
 * What the admin needs to know before trusting the preview.
 *
 * The page discards a pick it cannot show and quietly renders the newest
 * Arthouse Original instead. That is the right behaviour for the page and the
 * wrong behaviour for the person who just chose a film, so the editor says it.
 */
export function frontDoorWarning(
  film: AdminFilmRow | null,
  fallback: { title: string | null; visible: boolean },
): string | null {
  if (!film) {
    if (fallback.visible) return null;
    return 'No film picked, and the fallback film is not published either. The front door would not render.';
  }
  if (film.status !== 'published' && film.status !== 'public') {
    return `“${film.title}” is ${film.status}, so the page falls back to ${fallback.title ?? 'the newest Arthouse Original'}. Publish it to show this pick.`;
  }
  if (film.releaseAt) {
    const at = Date.parse(film.releaseAt);
    if (Number.isFinite(at) && at > Date.now()) {
      return `“${film.title}” is scheduled for ${new Date(at).toLocaleString()}, so the page falls back to ${fallback.title ?? 'the newest Arthouse Original'} until then.`;
    }
  }
  return null;
}
