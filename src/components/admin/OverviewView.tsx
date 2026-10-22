'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, TrendingDown, TrendingUp } from 'lucide-react';
import { token as t, font as f, palette as p, alpha as a, control, radius } from '@/lib/tokens';

interface Delta {
  dir: 'up' | 'down' | 'flat';
  pct: number | null;
}
interface SeriesPoint {
  label: string;
  count: number;
}

interface OverviewData {
  approvalRate: number | null;
  approvedCount: number;
  rejectedCount: number;
  uploadsThisWeek: number;
  uploadsThisMonth: number;
  payoutsThisMonth: number;
  payoutPeriod: string | null;
  activeViewersToday: number;
  activeViewers7d: number;
  deltas: {
    uploads: Delta;
    viewers: Delta;
    payouts: Delta;
    approval: Delta;
  };
  viewsSeries: SeriesPoint[];
}

function ksh(n: number): string {
  return `KSh ${n.toLocaleString('en-US')}`;
}

const cardStyle = {
  border: `1px solid ${t.hairline}`,
  borderLeft: `2px solid ${t.accent}`,
  background: t.surface,
  borderRadius: radius.md,
  padding: '16px 20px',
} as const;

const eyebrow = { fontSize: 9, letterSpacing: '0.16em', color: t.muted, textTransform: 'uppercase', fontWeight: 600 } as const;

function DeltaChip({ delta }: { delta: Delta }) {
  if (delta.dir === 'up' && delta.pct != null) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: f.mono, fontSize: 11, fontWeight: 700, color: t.apparatus, background: a(p.protest, 0.12), borderRadius: radius.md, padding: '2px 8px' }}>
        <TrendingUp size={12} /> {delta.pct}%
      </span>
    );
  }
  if (delta.dir === 'down' && delta.pct != null) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: f.mono, fontSize: 11, fontWeight: 700, color: p.smoke, background: a(t.muted, 0.12), borderRadius: radius.md, padding: '2px 8px' }}>
        <TrendingDown size={12} /> {delta.pct}%
      </span>
    );
  }
  return <span style={{ fontFamily: f.mono, fontSize: 11, color: p.smoke }}>{'\u00a0'}•{'\u00a0'}</span>;
}

function KpiCard({ label, value, delta, trend }: { label: string; value: string; delta: Delta; trend: string }) {
  return (
    <div style={cardStyle}>
      <div style={eyebrow}>{label}</div>
      <div style={{ fontFamily: f.mono, fontSize: 26, color: t.text, marginBottom: 8 }}>{value}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <DeltaChip delta={delta} />
        <span style={{ fontSize: 11, color: t.muted }}>{trend}</span>
      </div>
    </div>
  );
}

function ViewsChart({ series }: { series: SeriesPoint[] }) {
  if (series.length < 2) {
    return <div style={{ fontSize: 13, color: t.muted, padding: '48px 0' }}>Not enough data yet.</div>;
  }
  const W = 720;
  const H = 240;
  const padL = 42;
  const padR = 18;
  const padT = 16;
  const padB = 30;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const max = Math.max(...series.map((s) => s.count), 1);
  const step = innerW / (series.length - 1);
  const px = (i: number) => padL + i * step;
  const py = (c: number) => padT + (1 - c / max) * innerH;
  const pts = series.map((s, i) => `${px(i)},${py(s.count)}`).join(' ');
  const area = `${pts} ${padL + innerW},${padT + innerH} ${padL},${padT + innerH}`;
  const gridYs = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(py(max * f)));
  const last = series.length - 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Views for the last months" style={{ width: '100%', height: 'auto', display: 'block' }}>
      {gridYs.map((y, i) => (
        <line key={`g${i}`} x1={padL} x2={padL + innerW} y1={y} y2={y} stroke={a(p.protest, 0.16)} strokeWidth="1" />
      ))}
      <polygon points={area} fill={a(t.apparatus, 0.1)} />
      <polyline points={pts} fill="none" stroke={t.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {series.map((s, i) => (
        <circle key={`pt${i}`} cx={px(i)} cy={py(s.count)} r="2.4" fill={a(p.newsprint, 0.7)} />
      ))}
      {series.map((s, i) => (i % 2 === 0 || i === last) ? (
        <text key={`xl${i}`} x={px(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'} fontSize="10" fill={p.smoke} fontFamily={f.mono}>{s.label}</text>
      ) : null)}
    </svg>
  );
}

export default function OverviewView() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState('');
  const [months, setMonths] = useState<3 | 6>(6);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/overview');
        if (!res.ok) {
          setError('Unable to load the dashboard.');
          return;
        }
        setData(await res.json());
      } catch {
        setError('Unable to load the dashboard.');
      }
    })();
  }, []);

  const approval = data?.approvalRate == null ? '—' : `${Math.round(data.approvalRate * 100)}%`;
  const series = data ? (months === 6 ? data.viewsSeries : data.viewsSeries.slice(-3)) : [];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <div>
          <div style={eyebrow}>Overview</div>
          <h2 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 24, margin: '6px 0 0' }}>Platform Dashboard</h2>
        </div>
        <Link href="/admin/films" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: t.accent, color: t.bg, border: 'none', padding: '11px 18px', fontFamily: f.body, fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', textDecoration: 'none', borderRadius: radius.md }}>
          <Plus size={15} /> New Film
        </Link>
      </div>

      {error && (
        <div style={{ fontSize: 12, color: control.danger, background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, padding: '10px 14px', marginBottom: 16 }}>{error}</div>
      )}

      {!data ? (
        !error && <div style={{ fontSize: 13, color: t.muted }}>Loading…</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 16 }}>
            <KpiCard label="Submission approval rate" value={approval} delta={data.deltas.approval} trend={`${data.approvedCount} approved \u00b7 ${data.rejectedCount} rejected`} />
            <KpiCard label="Uploads this week" value={`${data.uploadsThisWeek}`} delta={data.deltas.uploads} trend={`${data.uploadsThisMonth} this month`} />
            <KpiCard label="Payouts this month" value={ksh(data.payoutsThisMonth)} delta={data.deltas.payouts} trend={data.payoutPeriod ? `settled ${data.payoutPeriod}` : 'not yet settled'} />
            <KpiCard label="Active viewers" value={`${data.activeViewersToday}`} delta={data.deltas.viewers} trend={`${data.activeViewers7d} this week`} />
          </div>

          <div style={{ ...cardStyle, marginTop: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <div>
                <div style={eyebrow}>Views</div>
                <div style={{ fontFamily: f.display, fontWeight: 700, fontSize: 16, color: t.text, margin: '4px 0 0' }}>Last {months} months</div>
              </div>
              <div style={{ display: 'inline-flex', borderRadius: radius.md, border: `1px solid ${a(t.text, 0.2)}` }}>
                {([3, 6] as const).map((m) => (
                  <button key={m} onClick={() => setMonths(m)} aria-pressed={months === m}
                    style={{ padding: '6px 12px', background: months === m ? a(p.protest, 0.14) : 'transparent', border: 'none', color: months === m ? t.text : p.smoke, fontFamily: f.mono, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                    {m}M
                  </button>
                ))}
              </div>
            </div>
            <div style={{ marginTop: 14 }}><ViewsChart series={series} /></div>
          </div>
        </>
      )}
    </div>
  );
}