'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Film, Upload, BarChart3 } from 'lucide-react';
import { studioFetch, OverviewData, fmtKsh, fmtPct, timeAgo, type StatsView } from './studio';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { StatusPill } from '@/components/ui/StatusPill';
import { token, font, alpha, control, radius } from '@/lib/tokens';

// Overview (spec §3) — a real snapshot, not a wrapper. Every section either
// stands on its own or links out with a "see all" — never both at once.
export default function OverviewView({ onNavigate }: { onNavigate: (v: StatsView) => void }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    studioFetch<OverviewData>('/api/studio/overview')
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div style={{ maxWidth: 1140 }}>
      <PageHeader
        eyebrow="Studio"
        title="Overview"
        sub="A live snapshot of your films and earnings this month."
        actions={error ? <span role="alert" style={{ color: control.danger, fontFamily: font.mono, fontSize: 11 }}>{error}</span> : undefined}
      />

      {!data && !error && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ height: 148, borderRadius: radius.md, background: alpha(token.text, 0.04), border: `1px solid ${token.hairline}` }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14 }}>
            {[0, 1, 2, 3].map((i) => <div key={i} style={{ height: 86, borderRadius: radius.md, background: alpha(token.text, 0.04), border: `1px solid ${token.hairline}` }} />)}
          </div>
        </div>
      )}

      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>

          {/* Greeting + estimated payout (links to Revenue) */}
          <Card>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <div>
                <Eyebrow>Estimated payout this month</Eyebrow>
                <div style={{ fontFamily: font.mono, fontSize: 44, fontWeight: 500, color: token.text, fontVariantNumeric: 'tabular-nums', margin: '4px 0 8px' }}>
                  KSh {fmtKsh(data.estimated_payout_this_month)}
                </div>
                <div style={{ fontSize: 12, color: token.muted }}>
                  KSh {fmtKsh(data.published_rate_ksh)} per qualifying view · {data.coverage_active ? 'coverage adjustment active' : 'no coverage adjustment active'}
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => onNavigate('revenue')}>
                Revenue <ArrowRight size={13} aria-hidden />
              </Button>
            </div>
          </Card>

          {/* Stat strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14 }}>
            <Stat label="Qualifying views" value={data.stats.qualifying_views} />
            <Stat label="Avg. completion" value={fmtPct(data.stats.avg_completion_pct)} />
            <Stat label="Films live" value={data.stats.films_live} />
            <Stat label="Met the standard" value={data.stats.standards_met} />
          </div>

          {/* Recent activity */}
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Recent activity</div>
            </div>
            {data.recent_activity.length === 0 && <div style={{ fontSize: 12, color: token.muted }}>Nothing yet — plays, qualifying views and processed films will land here.</div>}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {data.recent_activity.slice(0, 6).map((a, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '9px 0', borderTop: i === 0 ? 'none' : `1px solid ${alpha(token.text, 0.06)}` }}>
                  <FaintTag>{a.type}</FaintTag>
                  <span style={{ flex: 1, fontSize: 13, color: token.text }}>{a.label}</span>
                  <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{timeAgo(a.at)}</span>
                </div>
              ))}
            </div>
          </Card>

          {/* Your films — 2–3 card teaser, links to Films */}
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Your films</div>
              <button onClick={() => onNavigate('films')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 24, background: 'none', border: 'none', cursor: 'pointer', color: token.text, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                See all <ArrowRight size={11} aria-hidden />
              </button>
            </div>
            {data.films_teaser.length === 0
              ? <div style={{ fontSize: 12, color: token.muted }}>No films yet — upload your first to start streaming.</div>
              : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
                  {data.films_teaser.slice(0, 3).map((f) => (
                    <div key={f.id} style={{ border: `1px solid ${token.hairline}`, padding: 12 }}>
                      <div style={{ aspectRatio: '16/9', background: token.bg, border: `1px solid ${token.hairline}`, marginBottom: 10, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {f.poster_url
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={f.poster_url} alt={`${f.title} poster`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          : <Film size={18} color={token.muted} aria-hidden />}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: token.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.title}</span>
                        {f.standard_met && <span style={{ fontFamily: font.mono, fontSize: 9, color: token.muted }}>(standard)</span>}
                      </div>
                      <div style={{ marginTop: 6 }}><StatusPill phase={f.status === 'published' ? 'live' : f.status === 'draft' ? 'draft' : f.status === 'submitted' ? 'review' : 'processing'} /></div>
                    </div>
                  ))}
                </div>
              )}
          </Card>

          {/* Quick actions */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Button onClick={() => onNavigate('upload')}><Upload size={14} aria-hidden /> Upload a film</Button>
            <Button variant="secondary" onClick={() => onNavigate('analytics')}><BarChart3 size={14} aria-hidden /> View analytics</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: token.muted, fontWeight: 600 }}>{children}</div>;
}
function FaintTag({ children }: { children: React.ReactNode }) {
  return <span style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.muted, width: 90, flexShrink: 0 }}>{children}</span>;
}