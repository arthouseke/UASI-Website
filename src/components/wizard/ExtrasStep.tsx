'use client';

import ExtrasManager from '@/components/media/ExtrasManager';
import TrailerField from '@/components/media/TrailerField';
import type { FilmDraftApi } from './useFilmDraft';
import { card, cardTitle, cardHint } from './wizardStyles';

export default function ExtrasStep({ w }: { w: FilmDraftApi }) {
  return (
    <div style={card}>
      <div style={cardTitle}>Extras</div>
      <div style={cardHint}>Trailer plus behind-the-scenes, interviews and special features.</div>
      <div style={{ marginBottom: 24 }}>
        <TrailerField value={w.trailerUrl} onChange={w.setTrailer} filmId={w.filmId!} />
      </div>
      <div>
        <ExtrasManager extras={w.extras} onChange={w.setExtrasList} folder="films" filmId={w.filmId!} />
      </div>
    </div>
  );
}