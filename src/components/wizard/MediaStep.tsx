'use client';

import PosterFields from '@/components/media/PosterFields';
import FrameManager from '@/components/media/FrameManager';
import TrailerField from '@/components/media/TrailerField';
import ExtrasManager from '@/components/media/ExtrasManager';
import type { FilmDraftApi } from './useFilmDraft';
import { card, cardTitle, cardHint } from './wizardStyles';
import { palette as p, control, alpha } from '@/lib/tokens';
import { TEXT, ACCENT, MUTED } from './wizardStyles';

// Step 3 of the 6-step wizard: everything that presents the film beyond the
// picture itself. This merges the former Visuals and Extras steps into one
// Media surface — note the trailer field appears here exactly ONCE (the old
// steps each rendered it, which the merge would have duplicated).
export default function MediaStep({ w }: { w: FilmDraftApi }) {
  return (
    <div style={card}>
      <div style={cardTitle}>Media · Posters, Trailer &amp; Extras</div>
      <div style={cardHint}>Everything that presents the film beyond the picture itself. All uploads persist immediately at full resolution.</div>
      <div style={{ marginBottom: 24 }}>
        <PosterFields values={w.posters} onChange={(key, url) => w.setPoster(key, url)} folder="films" />
      </div>
      <div style={{ marginBottom: 24 }}>
        <FrameManager frames={w.frames} activeFrameIndex={w.activeFrameIndex} onChange={w.setFramesAndActive} folder="films" />
      </div>
      <div style={{ marginBottom: 24 }}>
        <TrailerField value={w.trailerUrl} onChange={w.setTrailer} filmId={w.filmId!} />
      </div>
      <div>
        <ExtrasManager extras={w.extras} onChange={w.setExtrasList} folder="films" filmId={w.filmId!} />
      </div>
    </div>
  );
}
