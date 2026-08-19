'use client';

import type { FilmDraftApi, FilmDetails } from './useFilmDraft';
import { card, cardTitle, cardHint, grid, inp, Field } from './wizardStyles';

function splitList(s: string): string[] {
  return s ? s.split(',').map(x => x.trim()).filter(Boolean) : [];
}

export default function ClassifyStep({ w }: { w: FilmDraftApi }) {
  const d = w.details;
  const set = (patch: Partial<FilmDetails>) => w.setDetailsPatch(patch);

  const list = (key: 'genres' | 'mood' | 'themes' | 'craft', label: string, placeholder: string, hint: string) => (
    <Field label={label} wide>
      <input
        type="text"
        value={d[key].join(', ')}
        onChange={(e) => set({ [key]: splitList(e.target.value) })}
        placeholder={placeholder}
        style={inp}
      />
      <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)', marginTop: 4 }}>{hint}</div>
    </Field>
  );

  return (
    <div style={card}>
      <div style={cardTitle}>Genres &amp; Keywords</div>
      <div style={cardHint}>How readers and the editorial feed will find this film.</div>
      <div style={grid}>
        {list('genres', 'Genres', 'Drama, Thriller', 'The primary genre labels shown on the film page.')}
        {list('mood', 'Moods', 'melancholic, tense', 'How the film feels.')}
        {list('themes', 'Themes', 'identity, memory', 'What it is about.')}
        {list('craft', 'Craft', 'slow cinema, long take', 'Filmmaking techniques worth calling out.')}
      </div>
    </div>
  );
}