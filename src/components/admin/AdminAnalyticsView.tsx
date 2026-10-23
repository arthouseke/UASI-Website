'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { StatusPill, type PhaseGlyph } from '@/components/ui/StatusPill';
import { token, font, alpha, control, radius } from '@/lib/tokens';
import type { AnalyticsRange } from '@/lib/analytics';
import {
  BreakdownBars, CardHeading, EmptyAnalytics, FunnelChart, InsightCard, RangeTabs,
  SubTabs, TableScroll, TrendBars, tdStyle, thStyle,
} from '@/components/analytics/AnalyticsPrimitives';

type Tab = 'playback' | 'content' | 'audience' | 'creators' | 'revenue' | 'operations';

interface FilmStats {
  film_id: number;
  title: string;
  status: string;
  creator_id: string | null;
  creator_name: string;
  genres: string[];
  origin_country: string | null;
  arthouse: boolean;
  plays: number;
  qualifying_views: number;
  full_completions: number;
  avg_completion_pct: number;
  qualifying_rate_pct: number;
  full_completion_rate_pct: number;
  earnings_ksh: number;
}

interface AnalyticsData {
  range: AnalyticsRange;
  generated_at: string;
  playback: {
    funnel: {
      total_plays: number;
      qualifying_views: number;
      full_completions: number;
      plays_to_qualify_drop_pct: number;
      qualify_to_full_drop_pct: number;
    };
    trend_days: number;
    trend: { day: string; plays: number; qualifying_views: number; full_completions: number }[];
    insight: string;
  };
  content: {
    per_film: FilmStats[];
    top_films: FilmStats[];
    by_genre: { label: string; value: number }[];
    by_country: { label: string; value: number }[];
    total_films: number;
  };
  audience: {
    stats: {
      unique_viewers: number;
      new_viewers: number;
      returning_viewers: number;
      anonymous_sessions: number;
      plays_per_viewer: number;
      total_plays: number;
    };
    by_country: { label: string; value: number }[];
    by_gender: { label: string; value: number }[];
    by_age: { label: string; value: number }[];
  };
  creators: {
    stats: {
      total_creators: number;
      new_creators: number;
      active_creators: number;
      top_five_view_share_pct: number;
      qualifying_views: number;
    };
    top_creators: {
      creator_id: string;
      name: string;
      films: number;
      plays: number;
      qualifying_views: number;
      avg_completion_pct: number;
      earnings_ksh: number;
      share_pct: number;
    }[];
  };
  revenue: {
    stats: {
      published_rate_ksh: number;
      creator_pool_pct: number;
      coverage_pct: number | null;
      streaming_creator_earnings_ksh: number;
      rental_gross_ksh: number;
      premiere_gross_ksh: number;
      transaction_gross_ksh: number;
      transaction_creator_share_ksh: number;
      active_subscriptions: number;
    };
    subscriptions_by_currency: { currency: string; amount: number }[];
    payouts: {
      latest_period: string | null;
      period_end: string | null;
      total_ksh: number;
      creators: number;
      coverage_pct: number | null;
    };
  };
  operations: {
    stats: {
      uploads_in_range: number;
      pending_submissions: number;
      approved_submissions: number;
      rejected_submissions: number;
      approval_rate_pct: number;
      pending_creator_applications: number;
      reviewed_creator_applications: number;
      failed_transcodes: number;
      in_flight_transcodes: number;
      promoted_transcodes: number;
      median_time_to_publish_days: number | null;
    };
    catalog: {
      total: number;
      published: number;
      draft: number;
      review: number;
      arthouse: number;
      needs_attention: number;
      processing: number;
    };
    status_counts: Record<string, number>;
    recent_failed_jobs: { id: number; film_id: number; title: string; status: string; finished_at: string | null }[];
  };
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'playback', label: 'Playback' },
  { key: 'content', label: 'Content' },
  { key: 'audience', label: 'Audience' },
  { key: 'creators', label: 'Creators' },
  { key: 'revenue', label: 'Revenue' },
  { key: 'operations', label: 'Operations' },
];

function ksh(value: number): string {
  return `KSh ${Math.round(value).toLocaleString('en-US')}`;
}

function percent(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}

function fractionPercent(value: number): string {
  return `${(Number(value || 0) * 100).toFixed(0)}%`;
}

function shortDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function statusPhase(status: string, needsAttention = false): PhaseGlyph {
  if (needsAttention) return 'needs_attention';
  if (status === 'published') return 'live';
  if (status === 'submitted' || status === 'approved') return 'review';
  if (status === 'draft' || status === 'rejected') return 'draft';
  return 'review';
}

function statusLabel(status: string): string {
  if (status === 'published') return 'Live';
  if (status === 'submitted') return 'In review';
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'draft') return 'Draft';
  return status;
}

function StatGrid({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16, marginBottom: 20 }}>{children}</div>;
}

function Grid({ children, min = 300 }: { children: React.ReactNode; min?: number }) {
  return <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 16 }}>{children}</div>;
}

function Note({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 11, color: token.muted, lineHeight: 1.6, marginTop: 12 }}>{children}</div>;
}

function FilmTable({ films, emptyLabel }: { films: FilmStats[]; emptyLabel: string }) {
  if (films.length === 0) return <div style={{ fontSize: 12, color: token.muted }}>{emptyLabel}</div>;
  return (
    <TableScroll minWidth={980}>
      <thead>
        <tr>
          <th scope="col" style={thStyle}>Film</th>
          <th scope="col" style={thStyle}>Status</th>
          <th scope="col" style={thStyle}>Creator</th>
          <th scope="col" style={thStyle}>Plays</th>
          <th scope="col" style={thStyle}>Qualifying</th>
          <th scope="col" style={thStyle}>Qualify rate</th>
          <th scope="col" style={thStyle}>Full</th>
          <th scope="col" style={thStyle}>Avg. completion</th>
          <th scope="col" style={thStyle}>Earnings</th>
        </tr>
      </thead>
      <tbody>
        {films.map((film) => (
          <tr key={film.film_id}>
            <td style={{ ...tdStyle, maxWidth: 260 }}>{film.title}</td>
            <td style={tdStyle}><StatusPill phase={statusPhase(film.status)} label={statusLabel(film.status)} /></td>
            <td style={{ ...tdStyle, maxWidth: 160, color: token.muted }}>{film.creator_name}</td>
            <td style={tdStyle}>{film.plays.toLocaleString()}</td>
            <td style={tdStyle}>{film.qualifying_views.toLocaleString()}</td>
            <td style={tdStyle}>{percent(film.qualifying_rate_pct, 1)}</td>
            <td style={tdStyle}>{film.full_completions.toLocaleString()}</td>
            <td style={tdStyle}>{fractionPercent(film.avg_completion_pct)}</td>
            <td style={tdStyle}>{film.earnings_ksh > 0 ? ksh(film.earnings_ksh) : '—'}</td>
          </tr>
        ))}
      </tbody>
    </TableScroll>
  );
}

function PlaybackPanel({ data }: { data: AnalyticsData }) {
  const funnel = data.playback.funnel;
  const qualifyingRate = funnel.total_plays > 0 ? (funnel.qualifying_views / funnel.total_plays) * 100 : 0;
  const finishRate = funnel.qualifying_views > 0 ? (funnel.full_completions / funnel.qualifying_views) * 100 : 0;
  const trend = data.playback.trend.map((point) => ({
    label: point.day.slice(5),
    value: point.qualifying_views,
    title: `${point.day}: ${point.qualifying_views} qualifying views, ${point.plays} plays`,
  }));
  const playsTrend = data.playback.trend.map((point) => ({
    label: point.day.slice(5),
    value: point.plays,
    title: `${point.day}: ${point.plays} plays`,
  }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <StatGrid>
        <Stat label="Total plays" value={data.playback.funnel.total_plays.toLocaleString()} hint="Play starts in range" />
        <Stat label="Qualifying views" value={data.playback.funnel.qualifying_views.toLocaleString()} hint="Reached 30% completion" />
        <Stat label="Full completions" value={data.playback.funnel.full_completions.toLocaleString()} hint="Reached the final minute" />
        <Stat label="Play → qualify" value={percent(qualifyingRate)} hint={funnel.plays_to_qualify_drop_pct === 0 ? 'No drop' : `${funnel.plays_to_qualify_drop_pct}% drop`} />
        <Stat label="Qualify → finish" value={percent(finishRate)} hint={funnel.qualify_to_full_drop_pct === 0 ? 'No drop' : `${funnel.qualify_to_full_drop_pct}% drop`} />
      </StatGrid>

      <InsightCard>{data.playback.insight}</InsightCard>

      <Grid>
        <Card>
          <CardHeading>Completion funnel</CardHeading>
          <FunnelChart funnel={data.playback.funnel} />
        </Card>
        <Card>
          <CardHeading>Qualifying views — last {data.playback.trend_days} days</CardHeading>
          <TrendBars
            points={trend}
            ariaLabel={`Qualifying views, last ${data.playback.trend_days} days: ${trend.map((point) => `${point.label} ${point.value}`).join(', ')}`}
            emptyLabel="No qualifying views in this period."
          />
          <CardHeading>Plays — last {data.playback.trend_days} days</CardHeading>
          <TrendBars
            points={playsTrend}
            ariaLabel={`Plays, last ${data.playback.trend_days} days: ${playsTrend.map((point) => `${point.label} ${point.value}`).join(', ')}`}
            height={96}
            emptyLabel="No plays in this period."
          />
        </Card>
      </Grid>

      <Card>
        <CardHeading>Film performance</CardHeading>
        <div style={{ marginTop: 12 }}>
          <FilmTable films={data.content.top_films} emptyLabel="No films in this period." />
        </div>
        {data.content.per_film.length > data.content.top_films.length && (
          <Note>Showing the top {data.content.top_films.length} of {data.content.per_film.length} films by plays. Content tab breaks the catalogue down by genre and country.</Note>
        )}
      </Card>
    </div>
  );
}

function ContentPanel({ data }: { data: AnalyticsData }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <StatGrid>
        <Stat label="Films" value={data.content.total_films.toLocaleString()} hint="Full catalogue" />
        <Stat label="Published" value={data.operations.catalog.published.toLocaleString()} hint="Live to viewers" />
        <Stat label="In review" value={data.operations.catalog.review.toLocaleString()} hint="Submitted or approved" />
        <Stat label="Arthouse originals" value={data.operations.catalog.arthouse.toLocaleString()} hint="Originals programme" />
        <Stat label="Needs attention" value={data.operations.catalog.needs_attention.toLocaleString()} hint="Quality flags" />
      </StatGrid>

      <Grid min={320}>
        <Card>
          <CardHeading>Plays by genre</CardHeading>
          <div style={{ marginTop: 16 }}>
            <BreakdownBars items={data.content.by_genre} valueLabel="plays" emptyLabel="No plays in this period." />
          </div>
        </Card>
        <Card>
          <CardHeading>Plays by country</CardHeading>
          <div style={{ marginTop: 16 }}>
            <BreakdownBars items={data.content.by_country} valueLabel="plays" emptyLabel="No plays in this period." />
          </div>
        </Card>
      </Grid>

      <Card>
        <CardHeading>Top films</CardHeading>
        <div style={{ marginTop: 12 }}>
          <FilmTable films={data.content.top_films} emptyLabel="No films in this period." />
        </div>
      </Card>
    </div>
  );
}

function AudiencePanel({ data }: { data: AnalyticsData }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <StatGrid>
        <Stat label="Unique viewers" value={data.audience.stats.unique_viewers.toLocaleString()} hint="Signed-in viewers" />
        <Stat label="Plays per viewer" value={data.audience.stats.plays_per_viewer.toFixed(1)} hint="Depth of engagement" />
        <Stat label="New viewers" value={data.audience.stats.new_viewers.toLocaleString()} hint="First play in period" />
        <Stat label="Returning viewers" value={data.audience.stats.returning_viewers.toLocaleString()} hint="Played before period" />
        <Stat label="Anonymous sessions" value={data.audience.stats.anonymous_sessions.toLocaleString()} hint="No account attached" />
        <Stat label="Total plays" value={data.audience.stats.total_plays.toLocaleString()} hint="All sessions" />
      </StatGrid>

      <Grid min={300}>
        <Card>
          <CardHeading>Viewers by country</CardHeading>
          <div style={{ marginTop: 16 }}>
            <BreakdownBars items={data.audience.by_country} valueLabel="viewers" emptyLabel="No viewer demographics yet." />
          </div>
        </Card>
        <Card>
          <CardHeading>Viewers by age</CardHeading>
          <div style={{ marginTop: 16 }}>
            <BreakdownBars items={data.audience.by_age} valueLabel="viewers" emptyLabel="No viewer demographics yet." />
          </div>
          <CardHeading>Viewers by gender</CardHeading>
          <div style={{ marginTop: 16 }}>
            <BreakdownBars items={data.audience.by_gender} valueLabel="viewers" emptyLabel="No viewer demographics yet." />
          </div>
        </Card>
      </Grid>

      <Note>
        Demographics come from subscriber profiles and are counted once per unique viewer. &ldquo;Unknown&rdquo; is shown explicitly — it is not imputed. New vs returning uses the first play before the selected range; for all-time, every signed-in viewer is new within the range.
      </Note>
    </div>
  );
}

function CreatorsPanel({ data }: { data: AnalyticsData }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <StatGrid>
        <Stat label="Creators" value={data.creators.stats.total_creators.toLocaleString()} hint="Accounts flagged creator" />
        <Stat label="Active creators" value={data.creators.stats.active_creators.toLocaleString()} hint="At least one play in range" />
        <Stat label="New creators" value={data.creators.stats.new_creators.toLocaleString()} hint="Accounts created in range" />
        <Stat label="Top 5 view share" value={percent(data.creators.stats.top_five_view_share_pct, 1)} hint="Concentration of qualifying views" />
        <Stat label="Qualifying views" value={data.creators.stats.qualifying_views.toLocaleString()} hint="Across all creators" />
      </StatGrid>

      <Card>
        <CardHeading>Creator health</CardHeading>
        <div style={{ marginTop: 12 }}>
          {data.creators.top_creators.length === 0 ? (
            <div style={{ fontSize: 12, color: token.muted }}>No creator activity in this period.</div>
          ) : (
            <TableScroll minWidth={880}>
              <thead>
                <tr>
                  <th scope="col" style={thStyle}>Creator</th>
                  <th scope="col" style={thStyle}>Films</th>
                  <th scope="col" style={thStyle}>Plays</th>
                  <th scope="col" style={thStyle}>Qualifying</th>
                  <th scope="col" style={thStyle}>Avg. completion</th>
                  <th scope="col" style={thStyle}>Earnings</th>
                  <th scope="col" style={thStyle}>View share</th>
                </tr>
              </thead>
              <tbody>
                {data.creators.top_creators.map((creator) => (
                  <tr key={creator.creator_id}>
                    <td style={{ ...tdStyle, maxWidth: 220 }}>{creator.name}</td>
                    <td style={tdStyle}>{creator.films}</td>
                    <td style={tdStyle}>{creator.plays.toLocaleString()}</td>
                    <td style={tdStyle}>{creator.qualifying_views.toLocaleString()}</td>
                    <td style={tdStyle}>{fractionPercent(creator.avg_completion_pct)}</td>
                    <td style={tdStyle}>{creator.earnings_ksh > 0 ? ksh(creator.earnings_ksh) : '—'}</td>
                    <td style={tdStyle}>{percent(creator.share_pct, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </TableScroll>
          )}
        </div>
        <Note>Creator health is measured in plays and qualifying views, not money. Revenue attribution lives in the Revenue tab.</Note>
      </Card>
    </div>
  );
}

function RevenuePanel({ data }: { data: AnalyticsData }) {
  const stats = data.revenue.stats;
  const payouts = data.revenue.payouts;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <StatGrid>
        <Stat label="Streaming creator earnings" value={ksh(stats.streaming_creator_earnings_ksh)} hint={`KSh ${stats.published_rate_ksh} per qualifying view`} />
        <Stat label="Rental gross" value={ksh(stats.rental_gross_ksh)} hint="Non-premiere transactions" />
        <Stat label="Premiere gross" value={ksh(stats.premiere_gross_ksh)} hint="Premiere transactions" />
        <Stat label="Transaction creator share" value={ksh(stats.transaction_creator_share_ksh)} hint="75% rental · 80% premiere" />
        <Stat label="Active subscriptions" value={stats.active_subscriptions.toLocaleString()} hint="Current period" />
        <Stat label="Latest settled payouts" value={ksh(payouts.total_ksh)} hint={payouts.latest_period ? `Period ${payouts.latest_period}` : 'Not settled yet'} />
      </StatGrid>

      <Grid min={300}>
        <Card>
          <CardHeading>Latest payout run</CardHeading>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
            <Row label="Period" value={payouts.latest_period ? `${shortDate(payouts.latest_period)} → ${shortDate(payouts.period_end)}` : 'Not settled yet'} />
            <Row label="Creators paid" value={payouts.creators.toLocaleString()} />
            <Row label="Total" value={ksh(payouts.total_ksh)} />
            <Row label="Coverage" value={payouts.coverage_pct == null ? '—' : percent(Number(payouts.coverage_pct) * 100, 1)} />
          </div>
          <Note>Settled payouts are a monthly snapshot. Every other figure on this page follows the selected range.</Note>
        </Card>

        <Card>
          <CardHeading>Subscription value</CardHeading>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
            {data.revenue.subscriptions_by_currency.length === 0 ? (
              <div style={{ fontSize: 12, color: token.muted }}>No active subscriptions.</div>
            ) : data.revenue.subscriptions_by_currency.map((entry) => (
              <Row key={entry.currency} label={entry.currency} value={entry.amount.toLocaleString()} />
            ))}
            <Row label="Creator pool" value={percent(stats.creator_pool_pct * 100, 0)} />
            <Row label="Coverage target" value={stats.coverage_pct == null ? '—' : percent(Number(stats.coverage_pct) * 100, 1)} />
          </div>
        </Card>
      </Grid>

      <Note>
        Streaming earnings are the creator-share ledger from qualifying views. Rental and premiere gross are customer transactions; the transaction creator share applies the fixed rental/premiere split. These are different money moments and are not added into one headline.
      </Note>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, borderBottom: `1px solid ${token.hairline}`, paddingBottom: 10 }}>
      <span style={{ fontSize: 12, color: token.muted }}>{label}</span>
      <span style={{ fontFamily: font.mono, fontSize: 12, color: token.text, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function OperationsPanel({ data }: { data: AnalyticsData }) {
  const stats = data.operations.stats;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <StatGrid>
        <Stat label="Uploads" value={stats.uploads_in_range.toLocaleString()} hint="Films created in range" />
        <Stat label="Pending submissions" value={stats.pending_submissions.toLocaleString()} hint="Awaiting review now" />
        <Stat label="Approval rate" value={percent(stats.approval_rate_pct, 1)} hint={`${stats.approved_submissions} approved · ${stats.rejected_submissions} rejected`} />
        <Stat label="Pending creator applications" value={stats.pending_creator_applications.toLocaleString()} hint="Awaiting decision" />
        <Stat label="Failed transcodes" value={stats.failed_transcodes.toLocaleString()} hint={`${stats.in_flight_transcodes} in flight`} />
        <Stat label="Median time to publish" value={stats.median_time_to_publish_days == null ? '—' : `${stats.median_time_to_publish_days}d`} hint="Created → published" />
      </StatGrid>

      <Grid min={300}>
        <Card>
          <CardHeading>Catalog status</CardHeading>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
            <Row label="Published" value={data.operations.catalog.published.toLocaleString()} />
            <Row label="Draft" value={data.operations.catalog.draft.toLocaleString()} />
            <Row label="In review" value={data.operations.catalog.review.toLocaleString()} />
            <Row label="Processing" value={data.operations.catalog.processing.toLocaleString()} />
            <Row label="Needs attention" value={data.operations.catalog.needs_attention.toLocaleString()} />
            <Row label="Arthouse originals" value={data.operations.catalog.arthouse.toLocaleString()} />
          </div>
        </Card>

        <Card>
          <CardHeading>Transcode health</CardHeading>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
            <Row label="Failed jobs" value={stats.failed_transcodes.toLocaleString()} />
            <Row label="In flight" value={stats.in_flight_transcodes.toLocaleString()} />
            <Row label="Promoted" value={stats.promoted_transcodes.toLocaleString()} />
            <Row label="Creator applications reviewed" value={stats.reviewed_creator_applications.toLocaleString()} />
          </div>
        </Card>
      </Grid>

      <Card>
        <CardHeading>Recent failed jobs</CardHeading>
        <div style={{ marginTop: 12 }}>
          {data.operations.recent_failed_jobs.length === 0 ? (
            <div style={{ fontSize: 12, color: token.muted }}>No failed transcode jobs.</div>
          ) : (
            <TableScroll minWidth={560}>
              <thead>
                <tr>
                  <th scope="col" style={thStyle}>Film</th>
                  <th scope="col" style={thStyle}>Job</th>
                  <th scope="col" style={thStyle}>Status</th>
                  <th scope="col" style={thStyle}>Finished</th>
                </tr>
              </thead>
              <tbody>
                {data.operations.recent_failed_jobs.map((job) => (
                  <tr key={job.id}>
                    <td style={{ ...tdStyle, maxWidth: 280 }}>{job.title}</td>
                    <td style={tdStyle}>#{job.id}</td>
                    <td style={tdStyle}>{job.status}</td>
                    <td style={tdStyle}>{shortDate(job.finished_at)}</td>
                  </tr>
                ))}
              </tbody>
            </TableScroll>
          )}
        </div>
      </Card>
    </div>
  );
}

function TabPanel({ tab, data }: { tab: Tab; data: AnalyticsData }) {
  if (tab === 'playback') return <PlaybackPanel data={data} />;
  if (tab === 'content') return <ContentPanel data={data} />;
  if (tab === 'audience') return <AudiencePanel data={data} />;
  if (tab === 'creators') return <CreatorsPanel data={data} />;
  if (tab === 'revenue') return <RevenuePanel data={data} />;
  return <OperationsPanel data={data} />;
}

export default function AdminAnalyticsView() {
  const [range, setRange] = useState<AnalyticsRange>('month');
  const [tab, setTab] = useState<Tab>('playback');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/analytics?range=${range}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load analytics.');
        return response.json() as Promise<AnalyticsData>;
      })
      .then((next) => { if (!cancelled) { setData(next); setError(''); } })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Unable to load analytics.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range]);

  return (
    <div style={{ maxWidth: 1320 }}>
      <PageHeader
        eyebrow="Overview"
        title="Analytics"
        sub="Platform-wide playback, content, audience, creator and revenue signals."
        actions={<RangeTabs range={range} busy={loading} onChange={(next) => { setLoading(true); setRange(next); }} />}
      />

      {error && (
        <div role="alert" style={{ color: control.danger, background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, borderRadius: radius.md, padding: '10px 14px', marginBottom: 16, fontSize: 12 }}>
          {error}
        </div>
      )}

      <div style={{ marginBottom: 20 }}>
        <SubTabs items={TABS} value={tab} onChange={setTab} label="Analytics sections" />
      </div>

      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16 }}>
          {[120, 120, 120, 120, 120].map((height, index) => (
            <div key={index} style={{ height, background: alpha(token.text, 0.04), border: `1px solid ${token.hairline}`, borderRadius: radius.md }} />
          ))}
        </div>
      )}

      {!loading && data && <TabPanel tab={tab} data={data} />}

      {!loading && !data && !error && (
        <EmptyAnalytics title="No analytics available.">
          The analytics endpoint returned no data. Try another range or check the server log.
        </EmptyAnalytics>
      )}
    </div>
  );
}
