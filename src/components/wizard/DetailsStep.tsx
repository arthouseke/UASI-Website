'use client';

import type { FilmDraftApi, FilmDetails } from './useFilmDraft';
import { formatRuntime } from './useFilmDraft';
import { card, cardTitle, cardHint, grid, inp, Field, ACCENT, TEXT } from './wizardStyles';
import { Checkbox } from '@/components/ui/Selection';
import { token, alpha, control, font, radius } from '@/lib/tokens';

function splitList(s: string): string[] {
  return s ? s.split(',').map(x => x.trim()).filter(Boolean) : [];
}

function GroupHead({ title, hint }: { title: string; hint?: string }) {
  return (
    <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '4px 10px', margin: '6px 0 0' }}>
      <h3 style={{ margin: 0, fontFamily: font.body, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: TEXT, fontWeight: 700 }}>{title}</h3>
      {hint && <span style={{ fontSize: 11, color: token.muted }}>{hint}</span>}
    </div>
  );
}

export default function DetailsStep({ w }: { w: FilmDraftApi }) {
  const d = w.details;
  const set = (patch: Partial<FilmDetails>) => w.setDetailsPatch(patch);
  const runtime = formatRuntime(w.runtimeSeconds);

  const text = (key: 'title' | 'original_title' | 'year' | 'language' | 'origin_country' | 'tagline' | 'studio' | 'movement' | 'awards' | 'rating' | 'filmmaker_notes', label: string, placeholder = '', wide?: boolean, required?: boolean) => (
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

  const list = (key: 'festivals', label: string, placeholder = '', wide?: boolean) => (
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
      <div style={cardHint}>Auto-saves as you type. Runtime, resolution and audio are read from the source file by the transcoder.</div>
      <div style={grid}>
        <GroupHead title="Identity" hint="How the film is titled and credited" />
        {text('title', 'Title', 'Enter film title', true, true)}
        {text('original_title', 'Original Title', 'If different from the title')}
        {text('year', 'Release Year', '2025')}
        {text('language', 'Language(s)', 'English, Swahili')}
        {text('origin_country', 'Country of Origin', 'Kenya')}
        {text('studio', 'Studio(s)', 'A24')}

        {/* Runtime is derived data. The Stage-0 probe writes
            film_assets.runtime_seconds and Stage 5 stamps films.runtime on
            promotion, so this is a readout, never an input. */}
        <Field label="Runtime">
          <div
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              padding: '13px 14px', background: alpha(token.text, 0.03),
              border: `1px solid ${control.fieldBorder}`, borderRadius: radius.md, minHeight: 46,
            }}
          >
            <span aria-live="polite" style={{ fontFamily: font.mono, fontSize: 14, color: runtime ? TEXT : token.muted }}>
              {runtime || 'Waiting for the source'}
            </span>
            <span style={{ fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: token.muted, whiteSpace: 'nowrap' }}>
              {runtime ? 'From source' : 'No probe yet'}
            </span>
          </div>
        </Field>

        <GroupHead title="Story" hint="What the film is about" />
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
        {text('movement', 'Movement / School', 'e.g. French New Wave')}
        {list('festivals', 'Festivals', 'TIFF, SXSW')}
        {text('awards', 'Awards', 'Best Director, 2024')}

        {w.mode === 'admin' && (
          <>
            <GroupHead title="Curatorial" hint="Admin-only classification" />
            {text('rating', 'Rating', 'e.g. PG-13')}
            <Field label="Film Type">
              <select value={d.film_type} onChange={(e) => set({ film_type: e.target.value })} style={inp}>
                {['Film', 'Short', 'Series', 'Documentary'].map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            {text('filmmaker_notes', 'Filmmaker Notes', "Director's statement, context...", true)}
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: alpha(token.text, 0.72) }}>
                <Checkbox checked={d.arthouse} onChange={v => set({ arthouse: v })} /> Arthouse Original
              </label>
            </div>
          </>
        )}
      </div>
      {!d.title.trim() && <div style={{ marginTop: 12, fontSize: 12, color: ACCENT }}>A title is required before you can finish.</div>}
    </div>
  );
}
