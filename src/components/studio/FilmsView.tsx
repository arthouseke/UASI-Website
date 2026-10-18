'use client';

import { useEffect, useState } from 'react';
import { Upload, Film as FilmIcon, Play } from 'lucide-react';
import { studioFetch, StudioFilm, fmtKsh, fmtPct, shortDate } from './studio';
import { Button } from '@/components/ui/Button';
import { Eyebrow } from '@/components/ui/Eyebrow';
import { PageHeader } from '@/components/ui/PageHeader';
import { Seal } from '@/components/ui/Seal';
import { StatusPill } from '@/components/ui/StatusPill';
import { token, font, alpha } from '@/lib/tokens';

function FilmRow({ film, onResume }: { film: StudioFilm; onResume?: (id: number) => void }) {
  const needs = film.phase === 'needs_attention';
  const processing = film.phase === 'processing';
  const draft = film.phase === 'draft';
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) 120px 100px 110px 110px minmax(0,1fr)',
      gap: 14, alignItems: 'center',
      padding: '12px 16px', border: `1px solid ${token.hairline}`,
      borderTop: 'none', background: token.surface,
    }}>
      {/* Thumbnail + title + date + seal */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <div style={{ width: 56, height: 34, background: token.bg, border: `1px solid ${token.hairline}`, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {film.poster_url
            ? <img src={film.poster_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <FilmIcon size={14} color={token.muted} />}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: token.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{film.title}</span>
            {film.standard_met && <Seal />}
          </div>
          <div style={{ fontFamily: font.mono, fontSize: 9, color: token.muted, marginTop: 3 }}>{shortDate(film.upload_date)}</div>
        </div>
      </div>

      {/* Status */}
      <div><StatusPill phase={film.phase} /></div>

      {/* Qualifying views */}
      <div>
        <CellLabel>Qualifying views</CellLabel>
        <div style={{ fontFamily: font.mono, fontSize: 13, color: needs || processing || draft ? token.muted : token.text, fontVariantNumeric: 'tabular-nums' }}>
          {needs || processing || draft ? '—' : film.qualifying_views}
        </div>
      </div>

      {/* Avg completion */}
      <div>
        <CellLabel>Avg. completion</CellLabel>
        <div style={{ fontFamily: font.mono, fontSize: 13, color: needs || processing || draft ? token.muted : token.text, fontVariantNumeric: 'tabular-nums' }}>
          {needs || processing || draft ? '—' : fmtPct(film.avg_completion_pct)}
        </div>
      </div>

      {/* Earnings */}
      <div>
        <CellLabel>This month</CellLabel>
        <div style={{ fontFamily: font.mono, fontSize: 13, color: needs || processing || draft ? token.muted : token.text, fontVariantNumeric: 'tabular-nums' }}>
          {needs || processing || draft ? '—' : `KSh ${fmtKsh(film.earned_this_month)}`}
        </div>
      </div>

      {/* Needs-attention / processing / draft detail */}
      <div style={{ fontSize: 11, color: token.muted, lineHeight: 1.5 }}>
        {draft
          ? (
            <button onClick={() => onResume?.(film.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 14px', background: 'transparent', border: `1px solid ${token.apparatus}`, color: token.text, fontFamily: font.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer' }}>
              <Play size={12} /> Resume
            </button>
          )
          : needs
            ? (film.needs_attention_reason || 'Awaiting a specific, fixable standard issue.')
            : processing
              ? 'You can edit details now — they attach once it’s done.'
              : <Eyebrow color={alpha(token.muted, 0.5)}>—</Eyebrow>}
      </div>
    </div>
  );
}

function CellLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: font.mono, fontSize: 8, letterSpacing: '0.1em', textTransform: 'uppercase', color: token.muted, marginBottom: 4 }}>{children}</div>;
}

type Filter = 'all' | 'live' | 'processing' | 'needs_attention' | 'draft';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'live', label: 'Live' },
  { key: 'processing', label: 'Processing' },
  { key: 'needs_attention', label: 'Needs attention' },
  { key: 'draft', label: 'Draft' },
];

// Films (spec §4) — full catalog. Upload is a primary action here, not a nav.
export default function FilmsView({ onUpload, onResume }: { onUpload: () => void; onResume?: (id: number) => void }) {
  const [films, setFilms] = useState<StudioFilm[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState('');

  useEffect(() => {
    studioFetch<{ films: StudioFilm[] }>('/api/studio/films')
      .then((d) => setFilms(d.films))
      .catch((e) => setError(e.message));
  }, []);

  const filtered = films.filter((f) => filter === 'all' || f.phase === filter);

  return (
    <div style={{ maxWidth: 1140 }}>
      <PageHeader
        eyebrow="Studio"
        title="Films"
        sub="Your full catalogue. Upload is a primary action here, not a separate destination."
        actions={<Button onClick={onUpload}><Upload size={14} /> Upload a film</Button>}
      />

      {/* In-page filter tabs (never a separate page's content) */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: `1px solid ${token.hairline}` }}>
        {FILTERS.map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '10px 18px', fontFamily: font.body, fontSize: 11, fontWeight: 700,
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: filter === f.key ? token.text : token.muted,
              borderBottom: filter === f.key ? `2px solid ${token.apparatus}` : '2px solid transparent',
            }}>
            {f.label}
          </button>
        ))}
      </div>

      {error && <div style={{ color: token.accent, fontFamily: font.mono, fontSize: 11, marginBottom: 16 }}>{error}</div>}
      {!error && films.length === 0 && (
        <div style={{ padding: '60px 24px', border: `1px dashed ${alpha(token.muted, 0.3)}`, textAlign: 'center' }}>
          <FilmIcon size={22} color={token.muted} />
          <div style={{ fontSize: 13, color: token.text, marginTop: 12 }}>No films yet.</div>
          <div style={{ fontSize: 12, color: token.muted, marginTop: 4 }}>Upload your first film to start streaming.</div>
        </div>
      )}

      {/* Film rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {filtered.map((f) => <FilmRow key={f.id} film={f} onResume={onResume} />)}
        {films.length > 0 && filtered.length === 0 && (
          <div style={{ fontSize: 12, color: token.muted, padding: '24px 0' }}>No films in this filter.</div>
        )}
      </div>
    </div>
  );
}