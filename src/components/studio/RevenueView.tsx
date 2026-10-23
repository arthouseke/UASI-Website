'use client';

import { useEffect, useState } from 'react';
import { Info, Upload } from 'lucide-react';
import { studioFetch, RevenueData, fmtKsh } from './studio';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Seal } from '@/components/ui/Seal';
import { Stat } from '@/components/ui/Stat';
import { token, font, alpha, control, radius } from '@/lib/tokens';

// Revenue (spec §6) — rebuilt against the flat-rate model. The configured
// published rate is shown plainly in the hero (no hover required).
// Coverage/proration is explained by a click-to-expand (the only conditional
// part). Money-only stats.
export default function RevenueView({ onUpload }: { onUpload: () => void }) {
  const [data, setData] = useState<RevenueData | null>(null);
  const [error, setError] = useState('');
  const [coverageOpen, setCoverageOpen] = useState(false);

  useEffect(() => {
    studioFetch<RevenueData>('/api/studio/revenue')
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load revenue.'));
  }, []);

  return (
    <div style={{ maxWidth: 1140 }}>
      <PageHeader
        eyebrow="Studio"
        title="Revenue"
        sub={data ? `Your rate is simple — qualifying views at KSh ${fmtKsh(data.published_rate_ksh)}, scaled by % watched.` : 'Your rate, qualifying views and coverage, explained plainly.'}
        actions={error ? <span role="alert" style={{ color: control.danger, fontFamily: font.mono, fontSize: 11 }}>{error}</span> : undefined}
      />

      {!data && !error && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[150, 86, 140, 180].map((height, i) => (
            <div key={i} style={{ height, borderRadius: radius.md, background: alpha(token.text, 0.04), border: `1px solid ${token.hairline}` }} />
          ))}
        </div>
      )}

      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {/* Hero — the published rate, plain and never hidden */}
          <Card>
            <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: token.muted, fontWeight: 600, marginBottom: 10 }}>
              Your rate
            </div>
            <div style={{ fontFamily: font.mono, fontSize: 40, fontWeight: 500, color: token.text, fontVariantNumeric: 'tabular-nums' }}>
              KSh {fmtKsh(data.published_rate_ksh)}
              <span style={{ fontSize: 16, color: token.muted, fontWeight: 400 }}> per fully-completed view</span>
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 13, color: token.muted, lineHeight: 1.6, maxWidth: 680 }}>
              Scaled by % watched, rounded to the nearest shilling. Views under 30% don’t qualify.
            </p>
          </Card>

          {/* Money-only stat row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14 }}>
            <Stat label="Published rate" value={`KSh ${fmtKsh(data.stats.published_rate_ksh)}`} />
            <Stat label="Films currently earning" value={data.stats.films_currently_earning} />
            <Stat label="Qualifying views" value={data.stats.qualifying_views_this_month} hint="this month" />
          </div>

          {/* Earned so far this month — labeled "Earned", not "Estimated" */}
          <Card>
            <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: token.muted, fontWeight: 600, marginBottom: 6 }}>
              Earned so far this month
            </div>
            <div style={{ fontFamily: font.mono, fontSize: 48, fontWeight: 500, color: token.text, fontVariantNumeric: 'tabular-nums' }}>
              KSh {fmtKsh(data.earned_so_far_this_month)}
            </div>
            <div style={{ marginTop: 14, fontSize: 12, color: token.muted, maxWidth: 640 }}>{data.coverage_status}</div>

            {/* Coverage/proration — click-to-expand (no hover/blur reveal) */}
            <div style={{ marginTop: 12 }}>
              <button type="button" onClick={() => setCoverageOpen(!coverageOpen)} aria-expanded={coverageOpen} aria-controls="studio-coverage-details"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: token.text, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 24, padding: 0 }}>
                <Info size={12} aria-hidden /> {coverageOpen ? 'Hide coverage details' : 'What is coverage?'}
              </button>
              {coverageOpen && (
                <div id="studio-coverage-details" style={{ marginTop: 12, padding: 14, border: `1px solid ${alpha(token.apparatus, 0.25)}`, borderRadius: radius.md, background: alpha(token.apparatus, 0.05) }}>
                  <div style={{ fontSize: 12, color: token.text, lineHeight: 1.7 }}>
                    Each month, the Creator Pool reserves 60% of subscription revenue for qualifying-view payouts. If the platform-wide total exceeds the pool beyond a set trigger, every creator’s payout is scaled by the same coverage % so the pool is never overdrawn. When there’s no overage, you’re paid at full rate — that’s the normal state.
                  </div>
                </div>
              )}
            </div>
          </Card>
{/* Breakdown by revenue type */}
          <Card>
            <H>This month, by type</H>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 14, marginTop: 14 }}>
              <Stat label="Streaming" value={`KSh ${fmtKsh(data.streaming_earned_this_month)}`} />
              <Stat label="Rental" value={`KSh ${fmtKsh(data.rental_earned_this_month)}`} />
              <Stat label="Premiere" value={`KSh ${fmtKsh(data.premiere_earned_this_month)}`} />
            </div>
          </Card>

          {/* Film performance table — earned this month from real per-view sums */}
          <Card>
            <H>By film</H>
            <div style={{ marginTop: 12 }}>
              {data.per_film.length === 0 && <div style={{ fontSize: 12, color: token.muted }}>No films earned yet this month.</div>}
              {data.per_film.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse', fontFamily: font.mono, fontSize: 12 }}>
                    <thead>
                      <tr>
                        <th scope="col" style={thStyle}>Film</th>
                        <th scope="col" style={thStyle}>Qualifying views</th>
                        <th scope="col" style={thStyle}>Earned this month</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.per_film.map((f) => (
                        <Row key={f.film_id} title={f.title} standard={f.standard_met} qv={f.qualifying_views} earned={f.earned_this_month} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          {/* Upload CTA at the bottom */}
          <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0 4px' }}>
            <Button onClick={onUpload}><Upload size={14} aria-hidden /> Upload a film</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function H({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{children}</div>;
}
const thStyle: React.CSSProperties = {
  color: token.muted, fontWeight: 500, borderBottom: `1px solid ${token.hairline}`,
  padding: '0 10px 8px 0', textTransform: 'uppercase', fontSize: 9, letterSpacing: '0.08em',
  textAlign: 'left', whiteSpace: 'nowrap',
};
const tdStyle: React.CSSProperties = {
  color: token.text, fontVariantNumeric: 'tabular-nums', padding: '10px 10px 10px 0',
  borderBottom: `1px solid ${token.hairline}`, textAlign: 'left',
};
function Row({ title, standard, qv, earned }: { title: string; standard: boolean; qv: number; earned: number }) {
  return (
    <tr>
      <td style={tdStyle}><span style={{ display: 'inline-flex', alignItems: 'center', fontFamily: font.body, fontWeight: 600 }}>{title}{standard && <Seal />}</span></td>
      <td style={tdStyle}>{qv}</td>
      <td style={tdStyle}>KSh {fmtKsh(earned)}</td>
    </tr>
  );
}