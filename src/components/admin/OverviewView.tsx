'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { TableScroll, TrendBars, tdStyle, thStyle } from '@/components/analytics/AnalyticsPrimitives';
import { token as t, font as f, alpha as a, control, radius } from '@/lib/tokens';

interface Delta {
  dir: 'up' | 'down' | 'flat';
  pct: number | null;
}

interface ActionItem {
  key: string;
  label: string;
  count: number;
  detail: string;
  href: string;
  severity: 'high' | 'medium' | 'low';
}

interface OverviewData {
  generated_at: string;
  capabilities: {
    films: boolean;
    submissions: boolean;
    creators: boolean;
    payouts: boolean;
    analytics: boolean;
    people: boolean;
    homepage: boolean;
    firstDraft: boolean;
    team: boolean;
  };
  attention: { total: number; actions: ActionItem[] };
  pulse: {
    plays_7d: number;
    plays_prior_7d: number;
    plays_delta: Delta;
    qualifying_views_7d: number;
    qualifying_views_prior_7d: number;
    qualifying_views_delta: Delta;
    active_viewers_7d: number;
    active_viewers_prior_7d: number;
    active_viewers_delta: Delta;
    creator_earnings_7d_ksh: number | null;
    creator_earnings_prior_7d_ksh: number | null;
    creator_earnings_delta: Delta | null;
    uploads_7d: number;
    uploads_prior_7d: number;
    uploads_delta: Delta;
    full_completions_7d: number;
    active_subscriptions: number | null;
    creators: number;
    published_films: number;
    pending_actions: number;
  };
  activity: { day: string; plays: number; qualifying_views: number }[];
  catalogue: {
    total: number;
    published: number;
    draft: number;
    submitted: number;
    approved: number;
    arthouse: number;
    needs_attention: number;
    processing: number;
    failed_jobs: number | null;
    in_flight_jobs: number | null;
  };
  top_films_7d: { film_id: number; title: string; plays: number; qualifying_views: number; earnings_ksh: number | null }[];
  settlements: {
    latest_period: string | null;
    latest_total_ksh: number;
    latest_coverage_pct: number | null;
    payouts_this_month_ksh: number;
    payouts_prior_month_ksh: number;
    payouts_delta: Delta;
  } | null;
}

function ksh(value: number): string {
  return `KSh ${Math.round(value).toLocaleString('en-US')}`;
}

function shortDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function DeltaChip({ delta, money = false }: { delta: Delta | null; money?: boolean }) {
  if (!delta) return null;
  if (delta.dir === 'up') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: f.mono, fontSize: 10, fontWeight: 600, color: t.text, background: a(t.apparatus, 0.14), border: `1px solid ${a(t.apparatus, 0.3)}`, borderRadius: radius.pill, padding: '2px 8px' }}>
        <TrendingUp size={11} style={{ color: t.apparatus }} /> {delta.pct == null ? 'New' : `${delta.pct}%`}
      </span>
    );
  }
  if (delta.dir === 'down') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: f.mono, fontSize: 10, fontWeight: 600, color: t.muted, background: a(t.text, 0.04), border: `1px solid ${t.hairline}`, borderRadius: radius.pill, padding: '2px 8px' }}>
        <TrendingDown size={11} /> {delta.pct == null ? 'Down' : `${delta.pct}%`}
      </span>
    );
  }
  return <span style={{ fontFamily: f.mono, fontSize: 10, color: t.muted }}>{money ? '—' : 'Flat'}</span>;
}

function PulseCard({ label, value, delta, hint, money = false }: { label: string; value: string; delta: Delta | null; hint: string; money?: boolean }) {
  return (
    <Card>
      <div style={{ fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: t.muted, fontWeight: 600, marginBottom: 8 }}>{label}</div>
      <div style={{ fontFamily: f.mono, fontSize: 26, fontWeight: 500, color: t.text, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        <DeltaChip delta={delta} money={money} />
        <span style={{ fontSize: 10, color: t.muted }}>{hint}</span>
      </div>
    </Card>
  );
}

const severityRule: Record<ActionItem['severity'], string> = {
  high: t.accent,
  medium: t.apparatus,
  low: t.hairline,
};

function ActionTile({ action }: { action: ActionItem }) {
  const [active, setActive] = useState(false);
  const style: CSSProperties = {
    display: 'flex', flexDirection: 'column', gap: 6, minHeight: 132, padding: 16,
    border: `1px solid ${active ? a(t.apparatus, 0.55) : t.hairline}`,
    borderTop: `2px solid ${severityRule[action.severity]}`,
    borderRadius: radius.md,
    background: active ? a(t.text, 0.03) : 'transparent',
    textDecoration: 'none',
    transition: 'border-color 160ms ease, background-color 160ms ease',
  };
  return (
    <Link
      href={action.href}
      style={style}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
    >
      <span style={{ fontFamily: f.mono, fontSize: 30, lineHeight: 1, color: t.text, fontVariantNumeric: 'tabular-nums' }}>{action.count.toLocaleString()}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: t.text, lineHeight: 1.35 }}>{action.label}</span>
      <span style={{ fontSize: 11, color: t.muted, lineHeight: 1.45 }}>{action.detail}</span>
      <span style={{ marginTop: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: f.mono, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: active ? t.text : t.muted }}>
        Open <ArrowRight size={11} />
      </span>
    </Link>
  );
}

function ActionPanel({ data }: { data: OverviewData }) {
  const actions = data.attention.actions;
  return (
    <Card style={{ padding: 0, overflow: 'hidden', marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', padding: 20, borderBottom: `1px solid ${t.hairline}` }}>
        <div>
          <div style={{ fontFamily: f.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.muted, fontWeight: 600, marginBottom: 6 }}>Action queue</div>
          <h2 style={{ margin: 0, fontFamily: f.display, fontSize: 20, fontWeight: 800, color: t.text, letterSpacing: '-0.01em' }}>Needs your attention</h2>
          <p style={{ margin: '5px 0 0', fontSize: 12, color: t.muted }}>The work that will move the platform forward today — filtered to what you can act on.</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: f.mono, fontSize: 24, color: t.text, fontVariantNumeric: 'tabular-nums' }}>{data.attention.total.toLocaleString()}</div>
          <div style={{ fontSize: 10, color: t.muted }}>{data.attention.total === 1 ? 'item' : 'items'}</div>
        </div>
      </div>

      {actions.length === 0 ? (
        <div style={{ padding: 20 }}>
          <div style={{ fontFamily: f.display, fontSize: 16, fontWeight: 700, color: t.text, marginBottom: 5 }}>Nothing needs you right now.</div>
          <div style={{ fontSize: 12, color: t.muted, lineHeight: 1.6, maxWidth: 640 }}>
            The review queue, transcode pipeline and catalogue flags are clear. The platform pulse below is still worth a look.
          </div>
          {data.capabilities.analytics && (
            <Link href="/admin/analytics" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, marginTop: 12, fontFamily: f.mono, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: t.text, textDecoration: 'none' }}>
              Open analytics <ArrowRight size={12} />
            </Link>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, padding: 20 }}>
          {actions.map((action) => <ActionTile key={action.key} action={action} />)}
        </div>
      )}
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 14, borderBottom: `1px solid ${t.hairline}`, padding: '10px 0' }}>
      <span style={{ fontSize: 12, color: t.muted }}>{label}</span>
      <span style={{ fontFamily: f.mono, fontSize: 12, color: t.text, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{typeof value === 'number' ? value.toLocaleString() : value}</span>
    </div>
  );
}

function ActivityCard({ data }: { data: OverviewData }) {
  const plays = data.activity.map((point) => ({ label: point.day.slice(5), value: point.plays, title: `${point.day}: ${point.plays} plays` }));
  const views = data.activity.map((point) => ({ label: point.day.slice(5), value: point.qualifying_views, title: `${point.day}: ${point.qualifying_views} qualifying views` }));
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: f.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.muted, fontWeight: 600, marginBottom: 5 }}>Watch activity</div>
          <div style={{ fontFamily: f.display, fontSize: 17, fontWeight: 700, color: t.text }}>Last 14 days</div>
        </div>
        <div style={{ fontFamily: f.mono, fontSize: 10, color: t.muted }}>{data.pulse.plays_7d.toLocaleString()} plays · {data.pulse.qualifying_views_7d.toLocaleString()} qualifying · 7d</div>
      </div>
      <div style={{ marginTop: 16, fontFamily: f.mono, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: t.muted }}>Plays</div>
      <TrendBars
        points={plays}
        ariaLabel={`Plays, last 14 days: ${plays.map((point) => `${point.label} ${point.value}`).join(', ')}`}
        height={120}
        emptyLabel="No plays recorded yet."
      />
      <div style={{ marginTop: 8, fontFamily: f.mono, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: t.muted }}>Qualifying views</div>
      <TrendBars
        points={views}
        ariaLabel={`Qualifying views, last 14 days: ${views.map((point) => `${point.label} ${point.value}`).join(', ')}`}
        height={92}
        emptyLabel="No qualifying views recorded yet."
      />
    </Card>
  );
}

function CatalogueCard({ data }: { data: OverviewData }) {
  const catalogue = data.catalogue;
  return (
    <Card>
      <div style={{ fontFamily: f.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.muted, fontWeight: 600, marginBottom: 5 }}>Catalogue</div>
      <div style={{ fontFamily: f.display, fontSize: 17, fontWeight: 700, color: t.text, marginBottom: 8 }}>Library status</div>
      <Row label="Published" value={catalogue.published} />
      <Row label="Draft" value={catalogue.draft} />
      <Row label="Submitted" value={catalogue.submitted} />
      <Row label="Approved, not released" value={catalogue.approved} />
      <Row label="Arthouse originals" value={catalogue.arthouse} />
      <Row label="Needs attention" value={catalogue.needs_attention} />
      <Row label="Processing" value={catalogue.processing} />
      {catalogue.failed_jobs != null && <Row label="Failed transcodes" value={catalogue.failed_jobs} />}
      {data.capabilities.films && (
        <Link href="/admin/films" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, marginTop: 12, fontFamily: f.mono, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: t.text, textDecoration: 'none' }}>
          Open films <ArrowRight size={12} />
        </Link>
      )}
    </Card>
  );
}

function TopFilmsCard({ data }: { data: OverviewData }) {
  const showEarnings = data.capabilities.payouts;
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: f.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.muted, fontWeight: 600, marginBottom: 5 }}>This week</div>
          <div style={{ fontFamily: f.display, fontSize: 17, fontWeight: 700, color: t.text }}>Top films</div>
        </div>
        {data.capabilities.analytics && (
          <Link href="/admin/analytics" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, fontFamily: f.mono, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: t.muted, textDecoration: 'none' }}>
            Full picture <ArrowRight size={12} />
          </Link>
        )}
      </div>
      <div style={{ marginTop: 12 }}>
        {data.top_films_7d.length === 0 ? (
          <div style={{ fontSize: 12, color: t.muted }}>No plays in the last 7 days.</div>
        ) : (
          <TableScroll minWidth={showEarnings ? 520 : 400}>
            <thead>
              <tr>
                <th scope="col" style={thStyle}>Film</th>
                <th scope="col" style={thStyle}>Plays</th>
                <th scope="col" style={thStyle}>Qualifying</th>
                {showEarnings && <th scope="col" style={thStyle}>Earnings</th>}
              </tr>
            </thead>
            <tbody>
              {data.top_films_7d.map((film) => (
                <tr key={film.film_id}>
                  <td style={{ ...tdStyle, maxWidth: 280 }}>{film.title}</td>
                  <td style={tdStyle}>{film.plays.toLocaleString()}</td>
                  <td style={tdStyle}>{film.qualifying_views.toLocaleString()}</td>
                  {showEarnings && <td style={tdStyle}>{film.earnings_ksh != null && film.earnings_ksh > 0 ? ksh(film.earnings_ksh) : '—'}</td>}
                </tr>
              ))}
            </tbody>
          </TableScroll>
        )}
      </div>
    </Card>
  );
}

function SettlementsCard({ settlements }: { settlements: NonNullable<OverviewData['settlements']> }) {
  return (
    <Card>
      <div style={{ fontFamily: f.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.muted, fontWeight: 600, marginBottom: 5 }}>Payouts</div>
      <div style={{ fontFamily: f.display, fontSize: 17, fontWeight: 700, color: t.text, marginBottom: 8 }}>Settlements</div>
      <Row label="Latest period" value={settlements.latest_period ? shortDate(settlements.latest_period) : 'Not settled'} />
      <Row label="Latest total" value={ksh(settlements.latest_total_ksh)} />
      <Row label="Coverage" value={settlements.latest_coverage_pct == null ? '—' : `${(Number(settlements.latest_coverage_pct) * 100).toFixed(1)}%`} />
      <Row label="This month" value={ksh(settlements.payouts_this_month_ksh)} />
      <Row label="Prior month" value={ksh(settlements.payouts_prior_month_ksh)} />
      <div style={{ marginTop: 10 }}><DeltaChip delta={settlements.payouts_delta} money /></div>
      <Link href="/admin/payouts" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, marginTop: 12, fontFamily: f.mono, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: t.text, textDecoration: 'none' }}>
        Open payouts <ArrowRight size={12} />
      </Link>
    </Card>
  );
}

export default function OverviewView() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/overview', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load the dashboard.');
        return response.json() as Promise<OverviewData>;
      })
      .then((next) => { if (!cancelled) { setData(next); setError(''); } })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Unable to load the dashboard.'); })
      .finally(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const primaryAction = data?.capabilities.films
    ? (
      <Link href="/admin/films" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: t.accent, color: t.bg, border: 'none', padding: '10px 16px', fontFamily: f.body, fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', textDecoration: 'none', borderRadius: radius.md, minHeight: 40 }}>
        <Plus size={15} /> New film
      </Link>
    )
    : null;
  const analyticsAction = data?.capabilities.analytics
    ? (
      <Link href="/admin/analytics" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', color: t.text, border: `1px solid ${a(t.text, 0.3)}`, padding: '10px 16px', fontFamily: f.body, fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', textDecoration: 'none', borderRadius: radius.md, minHeight: 40 }}>
        Open analytics
      </Link>
    )
    : null;
  const actions = (primaryAction || analyticsAction)
    ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{analyticsAction}{primaryAction}</div>
    : undefined;

  return (
    <div style={{ maxWidth: 1320 }}>
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        sub="Platform pulse and the work that needs you. No vanity metrics."
        actions={actions}
      />

      {error && (
        <div role="alert" style={{ fontSize: 12, color: control.danger, background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, padding: '10px 14px', borderRadius: radius.md, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {!data && !error && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} aria-busy="true" aria-label="Loading dashboard">
          <div style={{ height: 190, background: t.surface, border: `1px solid ${t.hairline}`, borderRadius: radius.md }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16 }}>
            {[1, 2, 3, 4, 5, 6].map((index) => <div key={index} style={{ height: 118, background: a(t.text, 0.04), border: `1px solid ${t.hairline}`, borderRadius: radius.md }} />)}
          </div>
        </div>
      )}

      {data && (
        <>
          <ActionPanel data={data} />

          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontFamily: f.display, fontSize: 18, fontWeight: 800, color: t.text }}>Platform pulse</h2>
            <span style={{ fontFamily: f.mono, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: t.muted }}>Last 7 days vs prior 7</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 16, marginBottom: 24 }}>
            <PulseCard label="Plays" value={data.pulse.plays_7d.toLocaleString()} delta={data.pulse.plays_delta} hint={`${data.pulse.plays_prior_7d.toLocaleString()} prior week`} />
            <PulseCard label="Qualifying views" value={data.pulse.qualifying_views_7d.toLocaleString()} delta={data.pulse.qualifying_views_delta} hint={`${data.pulse.full_completions_7d.toLocaleString()} full completions`} />
            <PulseCard label="Active viewers" value={data.pulse.active_viewers_7d.toLocaleString()} delta={data.pulse.active_viewers_delta} hint={`${data.pulse.active_viewers_prior_7d.toLocaleString()} prior week`} />
            <PulseCard label="Uploads" value={data.pulse.uploads_7d.toLocaleString()} delta={data.pulse.uploads_delta} hint={`${data.pulse.uploads_prior_7d.toLocaleString()} prior week`} />
            {data.pulse.creator_earnings_7d_ksh != null && (
              <PulseCard label="Creator earnings" value={ksh(data.pulse.creator_earnings_7d_ksh)} delta={data.pulse.creator_earnings_delta} hint={`${ksh(data.pulse.creator_earnings_prior_7d_ksh || 0)} prior week`} money />
            )}
            <PulseCard label="Live films" value={data.pulse.published_films.toLocaleString()} delta={null} hint={`${data.catalogue.draft} drafts · ${data.catalogue.submitted} submitted`} />
            {data.pulse.active_subscriptions != null && (
              <PulseCard label="Active subscriptions" value={data.pulse.active_subscriptions.toLocaleString()} delta={null} hint="Current period" />
            )}
            <PulseCard label="Creators" value={data.pulse.creators.toLocaleString()} delta={null} hint="Creator accounts" />
            <PulseCard label="Pending actions" value={data.pulse.pending_actions.toLocaleString()} delta={null} hint={data.pulse.pending_actions === 0 ? 'Queue clear' : 'See action queue'} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, marginBottom: 16 }}>
            <ActivityCard data={data} />
            <CatalogueCard data={data} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: data.settlements ? 'repeat(auto-fit, minmax(320px, 1fr))' : '1fr', gap: 16 }}>
            <TopFilmsCard data={data} />
            {data.settlements && <SettlementsCard settlements={data.settlements} />}
          </div>
        </>
      )}
    </div>
  );
}
