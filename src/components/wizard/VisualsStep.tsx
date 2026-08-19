'use client';

import PosterFields from '@/components/media/PosterFields';
import FrameManager from '@/components/media/FrameManager';
import TrailerField from '@/components/media/TrailerField';
import type { FilmDraftApi } from './useFilmDraft';
import { card, cardTitle, cardHint } from './wizardStyles';

export default function VisualsStep({ w }: { w: FilmDraftApi }) {
  return (
    <div style={card}>
      <div style={cardTitle}>Visuals · Posters &amp; Frames</div>
      <div style={cardHint}>All images are uploads stored at full resolution — never downscaled. Persisted immediately.</div>
      <div style={{ marginBottom: 24 }}>
        <PosterFields values={w.posters} onChange={(key, url) => w.setPoster(key, url)} folder="films" />
      </div>
      <div style={{ marginBottom: 24 }}>
        <FrameManager frames={w.frames} activeFrameIndex={w.activeFrameIndex} onChange={w.setFramesAndActive} folder="films" />
      </div>
      <div>
        <TrailerField value={w.trailerUrl} onChange={w.setTrailer} filmId={w.filmId!} />
      </div>
    </div>
  );
}