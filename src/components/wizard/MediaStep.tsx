'use client';

import PosterFields from '@/components/media/PosterFields';
import FrameManager from '@/components/media/FrameManager';
import TrailerField from '@/components/media/TrailerField';
import ExtrasManager from '@/components/media/ExtrasManager';
import type { FilmDraftApi } from './useFilmDraft';
import { card, cardTitle, cardHint, TEXT, MUTED } from './wizardStyles';
import { token, alpha, font } from '@/lib/tokens';
import { useBreakpoint } from '@/lib/data';

// Step 3 of the 6-step wizard: everything that presents the film beyond the
// picture itself. Merged from the former Visuals + Extras steps (the trailer
// field appears here exactly ONCE — the old steps each rendered it).
//
// Layout: one poster band, then stills beside the trailer, then extras. At the
// wizard's width the old full-width stack left every block stranded; pairing the
// stills with the trailer keeps related work together and uses the room. The
// managers themselves are untouched.

function Block({ title, note, children, style }: { title: string; note: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <section style={{ marginTop: 30, ...style }}>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 10px', paddingBottom: 7, borderBottom: `2px solid ${alpha(token.text, 0.16)}`, marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontFamily: font.mono, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: TEXT, fontWeight: 600 }}>{title}</h3>
        <span style={{ fontSize: 11, lineHeight: 1.4, color: MUTED }}>{note}</span>
      </div>
      {children}
    </section>
  );
}

export default function MediaStep({ w }: { w: FilmDraftApi }) {
  // The wizard's content column only gets wide enough for a two-up band on a
  // desktop viewport — at tablet width the stills grid would squeeze to
  // thumbnail scale, so stack until there is real room.
  const { isMobile, isTablet } = useBreakpoint();
  const stackBand = isMobile || isTablet;

  return (
    <div style={card}>
      <div style={cardTitle}>Media · Posters, Trailer &amp; Extras</div>
      <div style={cardHint}>Everything that presents the film beyond the picture itself. All uploads persist immediately at full resolution.</div>

      <Block title="Posters" note="The clean poster is required — the two marketing cuts are optional">
        <div style={{ maxWidth: 880 }}>
          <PosterFields values={w.posters} onChange={(key, url) => w.setPoster(key, url)} folder="films" />
        </div>
      </Block>

      <div style={{ display: 'grid', gridTemplateColumns: stackBand ? '1fr' : 'minmax(0, 2fr) minmax(0, 1fr)', gap: stackBand ? 30 : 34, alignItems: 'start' }}>
        <Block title="Stills" note="The active frame drives the film hero across the site">
          <FrameManager frames={w.frames} activeFrameIndex={w.activeFrameIndex} onChange={w.setFramesAndActive} folder="films" />
        </Block>
        <Block title="Trailer" note="Optional">
          <TrailerField value={w.trailerUrl} onChange={w.setTrailer} filmId={w.filmId!} />
          <div style={{ marginTop: 14, fontSize: 11, lineHeight: 1.5, color: MUTED }}>
            A trailer plays from the film page and the Preview step. A link is enough — upload only if you have the file.
          </div>
        </Block>
      </div>

      <Block title="Extras" note="Interviews, behind the scenes, deleted scenes — anything beyond the film">
        <ExtrasManager extras={w.extras} onChange={w.setExtrasList} folder="films" filmId={w.filmId!} />
      </Block>
    </div>
  );
}
