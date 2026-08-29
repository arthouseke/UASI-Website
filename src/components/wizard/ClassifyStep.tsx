'use client';

import type { FilmDraftApi, FilmDetails } from './useFilmDraft';
import { card, cardTitle, cardHint, grid } from './wizardStyles';
import { TagInput } from '@/components/ui/TagInput';

export default function ClassifyStep({ w }: { w: FilmDraftApi }) {
  const d = w.details;
  const set = (patch: Partial<FilmDetails>) => w.setDetailsPatch(patch);

  const list = (key: 'genres' | 'mood' | 'themes' | 'craft', label: string, placeholder: string, hint: string) => (
    <div style={{ gridColumn: '1 / -1' }}>
      <TagInput
        label={label}
        value={d[key]}
        onChange={(v) => set({ [key]: v } as Partial<FilmDetails>)}
        placeholder={placeholder}
        hint={hint}
      />
    </div>
  );

  return (
    <div style={card}>
      <div style={cardTitle}>Genres &amp; Keywords</div>
      <div style={cardHint}>How readers and the editorial feed will find this film.</div>
      <div style={grid}>
        {list('genres', 'Genres', 'Drama, Thriller', 'The primary genre labels shown on the film page.')}
        {list('mood', 'Moods', 'melancholic, tense', 'How the film feels — type and press Enter.')}
        {list('themes', 'Themes', 'identity, memory', 'What it is about.')}
        {list('craft', 'Craft', 'slow cinema, long take', 'Filmmaking techniques worth calling out.')}
      </div>
    </div>
  );
}