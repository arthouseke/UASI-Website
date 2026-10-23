'use client';

import { useEffect, useState } from 'react';
import { studioFetch, AnalyticsData, fmtPct } from './studio';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { useBreakpoint } from '@/lib/data';
import type { AnalyticsRange } from '@/lib/analytics';
import { token, font, alpha, control, radius } from '@/lib/tokens';
import {
  CardHeading, EmptyAnalytics, FunnelChart, InsightCard, RangeTabs, TableScroll,
  TrendBars, thStyle, tdStyle,
} from '@/components/analytics/AnalyticsPrimitives';

function PerFilmRow({ title, plays, qv, full, avg }: { title: string; plays: number; qv: number; full: number; avg: number }) {
  return (
    <tr>
      <td style={tdStyle}><span style={{ fontWeight: 600 }}>{title}</span></td>
      <td style={tdStyle}>{plays}</td>
      <td style={tdStyle}>{qv}</td>
      <td style={tdStyle}>{full}</td>
      <td style={tdStyle}>{fmtPct(avg)}</td>
    </tr>
  );
}

export default function AnalyticsView() {
  const { isMobile } = useBreakpoint();
  const [range, setRange] = useState<AnalyticsRange>('month');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    studioFetch<AnalyticsData>(`/api/studio/analytics?range=${range}`)
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load analytics.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range]);

  const trend = (data?.trend || []).map((point) => ({
    label: point.day.slice(5),
    value: point.qualifying_views,
    title: `${point.day}: ${point.qualifying_views} qualifying views`,
  }));

  return (
    <div style={{ maxWidth: 1140 }}>
      <PageHeader
        eyebrow="Studio"
        title="Analytics"
        sub="Engagement and audience behavior - deliberately separate from money."
        actions={(
          <RangeTabs
            range={range}
            busy={loading}
            onChange={(next) => { setLoading(true); setRange(next); }}
          />
        )}
      />

      {error && <div role="alert" style={{ color: control.danger, fontFamily: font.mono, fontSize: 11, marginBottom: 16 }}>{error}</div>}
      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[200, 150, 220].map((height, i) => (
            <div key={i} style={{ height, borderRadius: radius.md, background: alpha(token.text, 0.04), border: `1px solid ${token.hairline}` }} />
          ))}
        </div>
      )}

      {data && !loading && data.per_film.length === 0 && (
        <EmptyAnalytics title="No films are assigned to this account yet.">
          Studio analytics only includes films you created. Platform-wide analytics live in the Admin console.
        </EmptyAnalytics>
      )}

      {data && !loading && data.per_film.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <Card>
            <CardHeading>Completion funnel</CardHeading>
            <FunnelChart funnel={data.funnel} maxWidth={isMobile ? undefined : 760} />
          </Card>

          {data.insight && <InsightCard>{data.insight}</InsightCard>}

          <Card>
            <CardHeading>Qualifying views - last 7 days</CardHeading>
            <TrendBars
              points={trend}
              ariaLabel={`Qualifying views, last 7 days: ${data.trend.map((point) => `${point.day.slice(5)} ${point.qualifying_views}`).join(', ')}`}
              emptyLabel="No qualifying views in the last 7 days."
            />
          </Card>

          <Card>
            <CardHeading>By film</CardHeading>
            <div style={{ marginTop: 12 }}>
              <TableScroll>
                <thead>
                  <tr>
                    <th scope="col" style={thStyle}>Film</th>
                    <th scope="col" style={thStyle}>Plays</th>
                    <th scope="col" style={thStyle}>Qualifying views</th>
                    <th scope="col" style={thStyle}>Full completions</th>
                    <th scope="col" style={thStyle}>Avg. completion</th>
                  </tr>
                </thead>
                <tbody>
                  {data.per_film.map((film) => (
                    <PerFilmRow
                      key={film.film_id}
                      title={film.title}
                      plays={film.plays}
                      qv={film.qualifying_views}
                      full={film.full_completions}
                      avg={film.avg_completion_pct}
                    />
                  ))}
                </tbody>
              </TableScroll>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
