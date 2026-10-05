'use client';

import type { FilmDraftApi, FilmDetails } from './useFilmDraft';
import { card, cardTitle, cardHint, grid, ACCENT } from './wizardStyles';
import { TagInput } from '@/components/ui/TagInput';

export default function ClassifyStep({ w }: { w: FilmDraftApi }) {
  const d = w.details;
  const set = (patch: Partial<FilmDetails>) => w.setDetailsPatch(patch);

  const list = (key: 'genres' | 'mood' | 'themes', label: string, placeholder: string, hint: string, required = false) => (
    <div style={{ gridColumn: '1 / -1' }}>
      <TagInput
        label={label}
        value={d[key]}
        onChange={(v) => set({ [key]: v } as Partial<FilmDetails>)}
        placeholder={placeholder}
        hint={hint}
        required={required}
      />
      {required && d[key].length === 0 && (
        <div style={{ marginTop: 8, fontSize: 11, color: ACCENT }}>
          At least one genre is required before you can finish.
        </div>
      )}
    </div>
  );

  return (
    <div style={card}>
      <div style={cardTitle}>Genres &amp; Keywords</div>
      <div style={cardHint}>How readers and the editorial feed will find this film.</div>
      <div style={grid}>
        {list('genres', 'Genres', 'Drama, Thriller', 'The primary genre labels shown on the film page.', true)}
        {list('mood', 'Moods', 'melancholic, tense', 'How the film feels — type and press Enter.')}
        {list('themes', 'Themes', 'identity, memory', 'What it is about.')}
      </div>
    </div>
  );
}