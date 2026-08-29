'use client';

import type { FilmDraftApi, FilmDetails } from './useFilmDraft';
import { card, cardTitle, cardHint, grid, inp, Field, ACCENT } from './wizardStyles';
import { Checkbox } from '@/components/ui/Selection';

function splitList(s: string): string[] {
  return s ? s.split(',').map(x => x.trim()).filter(Boolean) : [];
}

export default function DetailsStep({ w }: { w: FilmDraftApi }) {
  const d = w.details;
  const set = (patch: Partial<FilmDetails>) => w.setDetailsPatch(patch);

  const text = (key: 'title' | 'original_title' | 'year' | 'language' | 'origin_country' | 'runtime' | 'tagline' | 'studio' | 'movement' | 'awards' | 'rating' | 'filmmaker_notes', label: string, placeholder = '', wide?: boolean, required?: boolean) => (
    <Field label={label} wide={wide} required={required}>
      <input
        type="text"
        value={String(d[key] ?? '')}
        onChange={(e) => set({ [key]: e.target.value })}
        placeholder={placeholder}
        style={inp}
      />
    </Field>
  );

  const list = (key: 'genres' | 'mood' | 'themes' | 'craft' | 'festivals', label: string, placeholder = '', wide?: boolean) => (
    <Field label={label} wide={wide}>
      <input
        type="text"
        value={d[key].join(', ')}
        onChange={(e) => set({ [key]: splitList(e.target.value) })}
        placeholder={placeholder}
        style={inp}
      />
    </Field>
  );

  return (
    <div style={card}>
      <div style={cardTitle}>Details</div>
      <div style={cardHint}>Auto-saves as you type. The transcoder fills runtime / resolution / audio automatically in the Metadata tab.</div>
      <div style={grid}>
        {text('title', 'Title', 'Enter film title', true, true)}
        {text('original_title', 'Original Title', 'If different from the title')}
        {text('year', 'Release Year', '2025')}
        {text('language', 'Language(s)', 'English, Swahili')}
        {text('origin_country', 'Country of Origin', 'Kenya')}
        {text('studio', 'Studio(s)', 'A24')}
        {text('runtime', 'Runtime (minutes)', 'Auto-filled from probe')}
        {text('tagline', 'Tagline', 'One line that captures the film', true)}
        <Field label="Synopsis" wide>
          <textarea
            rows={4}
            value={String(d.synopsis ?? '')}
            onChange={(e) => set({ synopsis: e.target.value })}
            placeholder="Describe your film"
            style={{ ...inp, resize: 'vertical', lineHeight: 1.6 }}
          />
        </Field>
        {w.mode === 'admin' && text('rating', 'Rating', 'e.g. PG-13')}
        {w.mode === 'admin' && (
          <Field label="Film Type">
            <select value={d.film_type} onChange={(e) => set({ film_type: e.target.value })} style={inp}>
              {['Film', 'Short', 'Series', 'Documentary'].map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
        )}
        {text('movement', 'Movement / School', 'e.g. French New Wave')}
        {list('festivals', 'Festivals', 'TIFF, SXSW')}
        {text('awards', 'Awards', 'Best Director, 2024')}
        {w.mode === 'admin' && text('filmmaker_notes', 'Filmmaker Notes', "Director's statement, context...", true)}
        {w.mode === 'admin' && (
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(237,230,214,0.5)' }}>
              <Checkbox checked={d.arthouse} onChange={v => set({ arthouse: v })} /> Arthouse Original
            </label>
          </div>
        )}
      </div>
      {!d.title.trim() && <div style={{ marginTop: 12, fontSize: 11, color: ACCENT }}>A title is required before you can finish.</div>}
    </div>
  );
}