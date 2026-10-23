'use client';

import { useEffect, useState } from 'react';
import { Upload, Film as FilmIcon, Play } from 'lucide-react';
import { studioFetch, StudioFilm, fmtKsh, fmtPct, shortDate } from './studio';
import { Button } from '@/components/ui/Button';
import { Eyebrow } from '@/components/ui/Eyebrow';
import { PageHeader } from '@/components/ui/PageHeader';
import { Seal } from '@/components/ui/Seal';
import { StatusPill } from '@/components/ui/StatusPill';
import { token, font, alpha, control, radius } from '@/lib/tokens';
import { useBreakpoint } from '@/lib/data';

function FilmRow({ film, onResume, mobile, first }: { film: StudioFilm; onResume?: (id: number) => void; mobile?: boolean; first?: boolean }) {
  const needs = film.phase === 'needs_attention';
  const processing = film.phase === 'processing';
  const draft = film.phase === 'draft';
  const hidden = needs || processing || draft;

  if (mobile) {
    return (
      <div style={{
        background: token.surface, border: `1px solid ${token.hairline}`,
        borderTop: first ? undefined : 'none',
        padding: 14,
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ width: 56, height: 78, background: token.bg, border: `1px solid ${token.hairline}`, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {film.poster_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={film.poster_url} alt={`${film.title} poster`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <FilmIcon size={14} color={token.muted} aria-hidden />}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: token.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{film.title}</span>
              {film.standard_met && <Seal />}
            </div>
            <div style={{ marginTop: 5 }}><StatusPill phase={film.phase} /></div>
            <div style={{ fontFamily: font.mono, fontSize: 9, color: token.muted, marginTop: 7 }}>{shortDate(film.upload_date)}</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginTop: 14, paddingTop: 12, borderTop: `1px solid ${token.hairline}` }}>
          <div>
            <CellLabel>Views</CellLabel>
            <div style={{ fontFamily: font.mono, fontSize: 12, color: hidden ? token.muted : token.text }}>{hidden ? '—' : film.qualifying_views}</div>
          </div>
          <div>
            <CellLabel>Completion</CellLabel>
            <div style={{ fontFamily: font.mono, fontSize: 12, color: hidden ? token.muted : token.text }}>{hidden ? '—' : fmtPct(film.avg_completion_pct)}</div>
          </div>
          <div>
            <CellLabel>This month</CellLabel>
            <div style={{ fontFamily: font.mono, fontSize: 12, color: hidden ? token.muted : token.text }}>{hidden ? '—' : `KSh ${fmtKsh(film.earned_this_month)}`}</div>
          </div>
        </div>
        <div style={{ fontSize: 11, color: token.muted, lineHeight: 1.5, marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span>
            {draft
              ? 'Not submitted yet.'
              : needs
                ? (film.needs_attention_reason || 'Awaiting a specific, fixable standard issue.')
                : processing
                  ? 'You can edit details now — they attach once it’s done.'
                  : 'Live and earning.'}
          </span>
          {draft && (
            <button onClick={() => onResume?.(film.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 32, padding: '7px 12px', background: 'transparent', border: `1px solid ${token.apparatus}`, color: token.text, fontFamily: font.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', flexShrink: 0 }}>
              <Play size={12} aria-hidden /> Resume
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) 120px 100px 110px 110px minmax(0,1fr)',
      gap: 14, alignItems: 'center',
      padding: '12px 16px', border: `1px solid ${token.hairline}`,
      borderTop: first ? undefined : 'none', background: token.surface,
    }}>
      {/* Thumbnail + title + date + seal */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <div style={{ width: 56, height: 34, background: token.bg, border: `1px solid ${token.hairline}`, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {film.poster_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={film.poster_url} alt={`${film.title} poster`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <FilmIcon size={14} color={token.muted} aria-hidden />}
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
  const { isMobile } = useBreakpoint();
  const [films, setFilms] = useState<StudioFilm[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    studioFetch<{ films: StudioFilm[] }>('/api/studio/films')
      .then((d) => { if (alive) setFilms(d.films); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Could not load films.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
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
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: `1px solid ${token.hairline}`, overflowX: 'auto', scrollbarWidth: 'none' }}>
        {FILTERS.map((f) => (
          <button key={f.key} type="button" onClick={() => setFilter(f.key)} aria-pressed={filter === f.key}
            style={{
              background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0,
              padding: '10px 18px', minHeight: 40, fontFamily: font.body, fontSize: 11, fontWeight: 700,
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: filter === f.key ? token.text : token.muted,
              borderBottom: filter === f.key ? `2px solid ${token.apparatus}` : '2px solid transparent',
            }}>
            {f.label}
          </button>
        ))}
      </div>

      {error && <div role="alert" style={{ color: control.danger, fontFamily: font.mono, fontSize: 11, marginBottom: 16 }}>{error}</div>}
      {loading && !error && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[0, 1, 2].map((i) => <div key={i} style={{ height: isMobile ? 190 : 64, border: `1px solid ${token.hairline}`, borderRadius: i === 0 ? `${radius.md}px ${radius.md}px 0 0` : 0, background: alpha(token.text, 0.04) }} />)}
        </div>
      )}
      {!loading && !error && films.length === 0 && (
        <div style={{ padding: '60px 24px', border: `1px dashed ${alpha(token.muted, 0.3)}`, borderRadius: radius.md, textAlign: 'center' }}>
          <FilmIcon size={22} color={token.muted} aria-hidden />
          <div style={{ fontSize: 13, color: token.text, marginTop: 12 }}>No films yet.</div>
          <div style={{ fontSize: 12, color: token.muted, marginTop: 4 }}>Upload your first film to start streaming.</div>
        </div>
      )}

      {/* Film rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {filtered.map((f, index) => <FilmRow key={f.id} film={f} onResume={onResume} mobile={isMobile} first={index === 0} />)}
        {!loading && films.length > 0 && filtered.length === 0 && (
          <div style={{ fontSize: 12, color: token.muted, padding: '24px 0' }}>No films in this filter.</div>
        )}
      </div>
    </div>
  );
}