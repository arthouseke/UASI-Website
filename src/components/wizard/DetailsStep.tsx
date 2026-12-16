'use client';

import { ArrowRight } from 'lucide-react';
import type { FilmDraftApi, FilmDetails } from './useFilmDraft';
import { formatRuntime, goLiveSummary } from './useFilmDraft';
import { card, cardTitle, cardHint, inp, ACCENT, TEXT } from './wizardStyles';
import { TagInput } from '@/components/ui/TagInput';
import { Checkbox } from '@/components/ui/Selection';
import { token, alpha, control, font, radius } from '@/lib/tokens';

// The Details surface, shaped like the reference people actually know: TMDB.
// A poster/facts pane on the left, then hairline label→control rows grouped into
// named sections on the right — one page, not a grid of boxes plus a second card
// of tags. Classification (genres / moods / themes) lives here too: it is the
// same act as the rest of the form and used to be a separate stacked card.

function splitList(s: string): string[] {
  return s ? s.split(',').map(x => x.trim()).filter(Boolean) : [];
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 26 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 10px', paddingBottom: 7, borderBottom: `2px solid ${alpha(token.text, 0.16)}` }}>
        <h3 style={{ margin: 0, fontFamily: font.mono, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: TEXT, fontWeight: 600 }}>{title}</h3>
        {hint && <span style={{ fontSize: 11, lineHeight: 1.4, color: token.muted }}>{hint}</span>}
      </div>
      {children}
    </section>
  );
}

// A row is a label column plus the control. It is deliberately not a wrapping
// <label>: tag inputs and checkboxes contain their own buttons, and nesting
// interactive elements inside a label makes clicks ambiguous. Controls carry an
// explicit aria-label matching the visible text instead.
function Row({ label, hint, required, stacked, children }: {
  label: string; hint?: string; required?: boolean; stacked?: boolean; children: React.ReactNode;
}) {
  return (
    <div
      className={stacked ? 'ah-detail-row ah-detail-row-stacked' : 'ah-detail-row'}
      style={{
        borderBottom: `1px solid ${alpha(token.text, 0.07)}`,
      }}
    >
      <div className="ah-detail-label">
        <div style={{ fontFamily: font.body, fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: alpha(TEXT, 0.7), fontWeight: 700 }}>
          {label}
          {required && <span aria-hidden="true" style={{ color: ACCENT }}> *</span>}
        </div>
        {hint && <div style={{ marginTop: 3, fontSize: 11, lineHeight: 1.4, color: token.muted }}>{hint}</div>}
      </div>
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderBottom: `1px solid ${alpha(token.text, 0.06)}` }}>
      <span style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: token.muted }}>{label}</span>
      <span style={{ fontSize: 12, color: value ? TEXT : token.muted, textAlign: 'right' }}>{value || '—'}</span>
    </div>
  );
}

export default function DetailsStep({ w, onGoToMedia }: { w: FilmDraftApi; onGoToMedia?: () => void }) {
  const d = w.details;
  const set = (patch: Partial<FilmDetails>) => w.setDetailsPatch(patch);
  // At the wizard's width the poster/facts pane needs a real desktop column;
  // below that it would leave the form unusably narrow, so stack it on top.
  const runtime = formatRuntime(w.runtimeSeconds);
  const goLive = goLiveSummary(w);
  const poster = w.posters.poster_url || '';

  const textRow = (key: keyof FilmDetails, label: string, hint: string, placeholder = '', required = false) => (
    <Row label={label} hint={hint} required={required}>
      <input
        type="text"
        aria-label={label}
        value={String(d[key] ?? '')}
        onChange={(e) => set({ [key]: e.target.value } as Partial<FilmDetails>)}
        placeholder={placeholder}
        style={inp}
      />
    </Row>
  );

  const listRow = (key: 'festivals', label: string, hint: string, placeholder = '') => (
    <Row label={label} hint={hint}>
      <input
        type="text"
        aria-label={label}
        value={d[key].join(', ')}
        onChange={(e) => set({ [key]: splitList(e.target.value) })}
        placeholder={placeholder}
        style={inp}
      />
    </Row>
  );

  return (
    <div style={card}>
      <style>{`
        .ah-detail-row {
          display: grid;
          grid-template-columns: 1fr;
          gap: 6px;
          align-items: start;
          padding: 13px 0;
        }
        .ah-detail-label { padding-top: 0; }
        .ah-detail-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
          align-items: start;
        }
        .ah-detail-aside { position: static; top: 76px; }
        .ah-detail-poster { max-width: 220px; }
        @media (min-width: 768px) {
          .ah-detail-row:not(.ah-detail-row-stacked) {
            grid-template-columns: 180px minmax(0, 1fr);
            gap: 20px;
          }
          .ah-detail-row:not(.ah-detail-row-stacked) .ah-detail-label { padding-top: 12px; }
        }
        @media (min-width: 1024px) {
          .ah-detail-grid { grid-template-columns: 300px minmax(0, 1fr); gap: 36px; }
          .ah-detail-aside { position: sticky; }
          .ah-detail-poster { max-width: none; }
        }
      `}</style>
      <div style={cardTitle}>Details</div>
      <div style={cardHint}>Auto-saves as you type. The transcoder reads runtime, resolution and audio from the source file.</div>

      <div className="ah-detail-grid">

        {/* Left: what the film looks like on the site, and the facts we already
            know from the source file — the same shape as the reference editor. */}
        <aside className="ah-detail-aside">
          <div
            className="ah-detail-poster"
            style={{
              position: 'relative', aspectRatio: '2 / 3', width: '100%',
              background: alpha(token.text, 0.03), border: `1px solid ${poster ? alpha(token.text, 0.12) : alpha(token.text, 0.18)}`,
              borderRadius: radius.md, overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            {poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={poster} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            ) : (
              <div style={{ padding: 16, textAlign: 'center', fontSize: 11, lineHeight: 1.5, color: token.muted }}>
                No poster yet
              </div>
            )}
          </div>
          {onGoToMedia && (
            <button
              type="button"
              onClick={onGoToMedia}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 10, minHeight: 24,
                background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
                fontFamily: font.body, fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase',
                fontWeight: 600, color: alpha(TEXT, 0.75),
              }}
            >
              {poster ? 'Change in Media' : 'Add in Media'} <ArrowRight size={12} aria-hidden="true" />
            </button>
          )}

          <div style={{ marginTop: 22 }}>
            <div style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted, marginBottom: 4 }}>
              At a glance
            </div>
            <Fact label="Runtime" value={runtime || 'Waiting for source'} />
            <Fact label="Year" value={d.year} />
            <Fact label="Language" value={d.language} />
            <Fact label="Country" value={d.origin_country} />
            <Fact label="Genres" value={d.genres.join(', ')} />
            {w.mode === 'admin' && <Fact label="Type" value={d.film_type} />}
          </div>

          <div style={{ marginTop: 18, padding: '10px 12px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.08)}`, borderLeft: `2px solid ${token.apparatus}`, borderRadius: radius.md }}>
            <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.muted, marginBottom: 4 }}>
              Go-live
            </div>
            <div style={{ fontSize: 12, lineHeight: 1.45, color: alpha(TEXT, 0.8) }}>{goLive.headline}</div>
          </div>
        </aside>

        {/* Right: the form. */}
        <div style={{ minWidth: 0 }}>
          <Section title="Identity" hint="How the film is titled and credited">
            {textRow('title', 'Title', 'Required', 'Enter film title', true)}
            {textRow('original_title', 'Original title', 'If different from the title', 'Original language title')}
            {textRow('tagline', 'Tagline', 'One line that sells the film', 'One line that captures the film')}
          </Section>

          <Section title="Synopsis" hint="What the film is about. This is the copy on the film page">
            <Row label="Overview" stacked hint={`${String(d.synopsis || '').length} characters`}>
              <textarea
                rows={5}
                aria-label="Synopsis overview"
                value={String(d.synopsis ?? '')}
                onChange={(e) => set({ synopsis: e.target.value })}
                placeholder="Describe your film"
                style={{ ...inp, resize: 'vertical', lineHeight: 1.6 }}
              />
            </Row>
          </Section>

          <Section title="Release facts" hint="Facts about the film itself">
            {textRow('year', 'Year', 'Release year', '2025')}
            <Row label="Runtime" hint="Read from the source file, never typed">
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
            </Row>
            {textRow('language', 'Language', 'Comma-separate multiple', 'English, Swahili')}
            {textRow('origin_country', 'Country of origin', 'Where it was made', 'Kenya')}
            {textRow('studio', 'Studio', 'Comma-separate multiple', 'Mono Films')}
            {textRow('movement', 'Movement', 'Scene or school, if any', 'e.g. French New Wave')}
          </Section>

          <Section title="Recognition" hint="Where it has played and what it has won">
            {listRow('festivals', 'Festivals', 'Comma-separated', 'TIFF, SXSW')}
            {textRow('awards', 'Awards', 'Comma-separate multiple', 'Best Director, 2024')}
          </Section>

          <Section title="Classification" hint="How members find the film">
            <Row label="Genres" required hint="At least one">
              <TagInput
                ariaLabel="Genres"
                value={d.genres}
                onChange={(v) => set({ genres: v })}
                placeholder="Type a genre and press Enter"
              />
              {d.genres.length === 0 && (
                <div style={{ marginTop: 6, fontSize: 11, lineHeight: 1.4, color: control.danger }}>
                  At least one genre is required before you can finish.
                </div>
              )}
            </Row>
            <Row label="Moods" hint="Optional">
              <TagInput ariaLabel="Moods" value={d.mood} onChange={(v) => set({ mood: v })} placeholder="Type a mood and press Enter" />
            </Row>
            <Row label="Themes" hint="Optional">
              <TagInput ariaLabel="Themes" value={d.themes} onChange={(v) => set({ themes: v })} placeholder="Type a theme and press Enter" />
            </Row>
          </Section>

          {w.mode === 'admin' && (
            <Section title="Curatorial" hint="Admin-only classification, never shown to creators">
              {textRow('rating', 'Rating', 'Certification', 'e.g. PG-13')}
              <Row label="Film type">
                <select aria-label="Film type" value={d.film_type} onChange={(e) => set({ film_type: e.target.value })} style={inp}>
                  {['Film', 'Short', 'Series', 'Documentary'].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </Row>
              <Row label="Filmmaker notes" stacked hint="Director's statement, context, notes for the curators">
                <textarea
                  rows={3}
                  aria-label="Filmmaker notes"
                  value={String(d.filmmaker_notes ?? '')}
                  onChange={(e) => set({ filmmaker_notes: e.target.value })}
                  placeholder="Context for the curators"
                  style={{ ...inp, resize: 'vertical', lineHeight: 1.6 }}
                />
              </Row>
              <Row label="Arthouse Original">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: alpha(token.text, 0.75) }}>
                  <Checkbox checked={d.arthouse} onChange={v => set({ arthouse: v })} /> Mark as an Arthouse Original
                </label>
              </Row>
            </Section>
          )}

          {!d.title.trim() && (
            <div style={{ marginTop: 16, fontSize: 12, color: control.danger }}>A title is required before you can finish.</div>
          )}
        </div>
      </div>
    </div>
  );
}
