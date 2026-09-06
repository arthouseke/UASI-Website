'use client';

import { useEffect, useState } from 'react';
import { studioFetch, AnalyticsData, fmtPct } from './studio';
import { Card, SectionHead } from './primitives';
import { token, font } from '@/lib/tokens';

function H({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{children}</div>;
}

function FunnelBar({ stage, value }: { stage: string; value: number }) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
        <div style={{ flex: 1, background: token.apparatus, borderRadius: '2px 2px 0 0', height: Math.max(value, 1) * 6 + 24, minHeight: 24 }} />
        <div style={{ fontFamily: font.mono, fontSize: 24, fontWeight: 500, color: token.text, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      </div>
      <div style={{ marginTop: 8, fontSize: 11, color: token.muted, lineHeight: 1.4 }}>{stage}</div>
    </div>
  );
}

function FunnelDrop({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', paddingBottom: 22 }}>
      <span style={{ fontFamily: font.mono, fontSize: 13, fontWeight: 600, color: token.accent, letterSpacing: '0.04em' }}>{label}</span>
    </div>
  );
}

function TH({ children }: { children: React.ReactNode }) {
  return <div style={{ color: token.muted, fontWeight: 500, borderBottom: `1px solid ${token.hairline}`, paddingBottom: 8, textTransform: 'uppercase', fontSize: 9, letterSpacing: '0.08em' }}>{children}</div>;
}

function Cell({ children }: { children: React.ReactNode }) {
  return <div style={{ color: token.text, fontVariantNumeric: 'tabular-nums', padding: '8px 0', borderBottom: `1px solid ${token.hairline}`, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{children}</div>;
}

function PerFilmRow({ title, plays, qv, full, avg }: { title: string; plays: number; qv: number; full: number; avg: number }) {
  return (
    <>
      <Cell><span style={{ fontFamily: font.body, fontWeight: 600 }}>{title}</span></Cell>
      <Cell>{plays}</Cell>
      <Cell>{qv}</Cell>
      <Cell>{full}</Cell>
      <Cell>{fmtPct(avg)}</Cell>
    </>
  );
}

type Range = '7d' | 'month' | 'all';
const RANGES: { key: Range; label: string }[] = [
  { key: '7d', label: '7 days' },
  { key: 'month', label: 'This month' },
  { key: 'all', label: 'All time' },
];

// Analytics (spec §5) — engagement & audience behavior, entirely separate from
// money. Red appears only as the drop-off cost between funnel stages; funnel
// bars are Blue (measurement/apparatus).
export default function AnalyticsView() {
  const [range, setRange] = useState<Range>('month');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    studioFetch<AnalyticsData>(`/api/studio/analytics?range=${range}`)
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range]);

  return (
    <div style={{ maxWidth: 1140 }}>
      <SectionHead
        eyebrow="Studio"
        title="Analytics"
        sub="Engagement and audience behavior — deliberately separate from money."
        actions={(
          <div style={{ display: 'flex', gap: 4, borderBottom: `1px solid ${token.hairline}` }}>
            {RANGES.map((r) => (
              <button key={r.key} onClick={() => setRange(r.key)}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  padding: '9px 16px', fontFamily: font.body, fontSize: 11, fontWeight: 700,
                  letterSpacing: '0.08em', textTransform: 'uppercase',
                  color: range === r.key ? token.text : token.muted,
                  borderBottom: range === r.key ? `2px solid ${token.apparatus}` : '2px solid transparent',
                }}>
                {r.label}
              </button>
            ))}
          </div>
        )}
      />

      {error && <div style={{ color: token.accent, fontFamily: font.mono, fontSize: 11, marginBottom: 16 }}>{error}</div>}
      {loading && <div style={{ fontFamily: font.mono, fontSize: 12, color: token.muted }}>Loading…</div>}

      {data && !loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {/* Completion funnel — stepped bars, drop-off % in Red between stages */}
          <Card>
            <H>Completion funnel</H>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 28, marginTop: 18 }}>
              <FunnelBar stage="Total plays" value={data.funnel.total_plays} />
              <FunnelDrop label={`−${data.funnel.plays_to_qualify_drop_pct}%`} />
              <FunnelBar stage="Qualifying views (≥30%)" value={data.funnel.qualifying_views} />
              <FunnelDrop label={`−${data.funnel.qualify_to_full_drop_pct}%`} />
              <FunnelBar stage="Full completions" value={data.funnel.full_completions} />
            </div>
          </Card>

          {/* Insight callout — actionable read, not a restatement */}
          {data.insight && (
            <Card style={{ borderColor: token.apparatus }}>
              <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: token.apparatus, fontWeight: 600, marginBottom: 8 }}>The read</div>
              <div style={{ fontSize: 14, color: token.text, lineHeight: 1.6 }}>{data.insight}</div>
            </Card>
          )}

          {/* 7-day trend of qualifying views */}
          <Card>
            <H>Qualifying views — last 7 days</H>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 140, paddingTop: 12, marginTop: 10 }}>
              {data.trend.map((t, i) => {
                const max = Math.max(...data.trend.map((x) => x.qualifying_views), 1);
                const h = Math.round((t.qualifying_views / max) * 100);
                return (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                    <div style={{ width: '100%', height: Math.max(h, 3) + '%', background: token.apparatus, minHeight: 3, borderRadius: '2px 2px 0 0' }} />
                    <span style={{ fontFamily: font.mono, fontSize: 8, color: token.muted }}>{t.day.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Per-film table */}
          <Card>
            <H>By film</H>
            <div style={{ marginTop: 12 }}>
              {data.per_film.length === 0 && <div style={{ fontSize: 12, color: token.muted }}>No films yet.</div>}
              {data.per_film.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) 90px 130px 110px 110px', gap: 12, fontFamily: font.mono, fontSize: 11 }}>
                  <TH>Film</TH>
                  <TH>Plays</TH>
                  <TH>Qualifying views</TH>
                  <TH>Full completions</TH>
                  <TH>Avg. completion</TH>
                  {data.per_film.map((f) => (
                    <PerFilmRow key={f.film_id} title={f.title} plays={f.plays} qv={f.qualifying_views} full={f.full_completions} avg={f.avg_completion_pct} />
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}