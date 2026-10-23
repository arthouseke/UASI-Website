'use client';

import type { ReactNode } from 'react';
import { ANALYTICS_RANGES, type AnalyticsRange } from '@/lib/analytics';
import { Card } from '@/components/ui/Card';
import { token, font, alpha, control, radius } from '@/lib/tokens';

export const thStyle: React.CSSProperties = {
  color: token.muted, fontWeight: 500, borderBottom: `1px solid ${token.hairline}`,
  padding: '0 10px 8px 0', textTransform: 'uppercase', fontSize: 9, letterSpacing: '0.08em',
  textAlign: 'left', whiteSpace: 'nowrap',
};

export const tdStyle: React.CSSProperties = {
  color: token.text, fontVariantNumeric: 'tabular-nums', padding: '9px 10px 9px 0',
  borderBottom: `1px solid ${token.hairline}`, overflow: 'hidden', textOverflow: 'ellipsis',
  whiteSpace: 'nowrap', textAlign: 'left',
};

export const ANALYTICS_TABLE_MIN_WIDTH = 680;

export function CardHeading({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
      {children}
    </div>
  );
}

export function RangeTabs({ range, onChange, busy = false }: { range: AnalyticsRange; onChange: (range: AnalyticsRange) => void; busy?: boolean }) {
  return (
    <div role="group" aria-label="Analytics range" style={{ display: 'flex', gap: 4, borderBottom: `1px solid ${token.hairline}`, overflowX: 'auto' }}>
      {ANALYTICS_RANGES.map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={() => onChange(r.key)}
          aria-pressed={range === r.key}
          disabled={busy}
          style={{
            background: 'none', border: 'none', cursor: busy ? 'wait' : 'pointer',
            padding: '9px 16px', minHeight: 36, fontFamily: font.body, fontSize: 11, fontWeight: 700,
            letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap',
            color: range === r.key ? token.text : token.muted,
            borderBottom: range === r.key ? `2px solid ${token.apparatus}` : '2px solid transparent',
            opacity: busy ? 0.55 : 1,
          }}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

export interface SubTabItem<T extends string> {
  key: T;
  label: string;
}

export function SubTabs<T extends string>({ items, value, onChange, label }: { items: SubTabItem<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} style={{ display: 'flex', gap: 4, overflowX: 'auto', borderBottom: `1px solid ${token.hairline}` }}>
      {items.map((item) => {
        const selected = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.key)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: '10px 14px', minHeight: 40,
              fontFamily: font.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em',
              textTransform: 'uppercase', whiteSpace: 'nowrap',
              color: selected ? token.text : token.muted,
              borderBottom: selected ? `2px solid ${token.apparatus}` : '2px solid transparent',
            }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export interface FunnelData {
  total_plays: number;
  qualifying_views: number;
  full_completions: number;
  plays_to_qualify_drop_pct: number;
  qualify_to_full_drop_pct: number;
}

function FunnelBar({ stage, value, max }: { stage: string; value: number; max: number }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
        <span style={{ fontSize: 11, color: token.muted, lineHeight: 1.4 }}>{stage}</span>
        <span style={{ fontFamily: font.mono, fontSize: 18, fontWeight: 500, color: token.text, fontVariantNumeric: 'tabular-nums' }}>{value.toLocaleString()}</span>
      </div>
      <div style={{ height: 16, background: alpha(token.text, 0.05), borderRadius: radius.md, overflow: 'hidden' }}>
        <div style={{ width: `${pct > 0 ? Math.max(pct, 2) : 0}%`, height: '100%', background: token.apparatus, borderRadius: radius.md }} />
      </div>
    </div>
  );
}

function FunnelDrop({ pct }: { pct: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '10px 0' }}>
      <div style={{ flex: 1, height: 1, background: token.hairline }} />
      <span style={{ fontFamily: font.mono, fontSize: 12, fontWeight: 600, color: pct === 0 ? token.muted : control.danger, letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
        {pct === 0 ? 'No drop' : `-${pct}%`}
      </span>
    </div>
  );
}

export function FunnelChart({ funnel, maxWidth }: { funnel: FunnelData; maxWidth?: number }) {
  const max = Math.max(funnel.total_plays, funnel.qualifying_views, funnel.full_completions, 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 18, maxWidth }}>
      <FunnelBar stage="Total plays" value={funnel.total_plays} max={max} />
      <FunnelDrop pct={funnel.plays_to_qualify_drop_pct} />
      <FunnelBar stage="Qualifying views (30%+)" value={funnel.qualifying_views} max={max} />
      <FunnelDrop pct={funnel.qualify_to_full_drop_pct} />
      <FunnelBar stage="Full completions" value={funnel.full_completions} max={max} />
    </div>
  );
}

export interface TrendPoint {
  label: string;
  value: number;
  title?: string;
}

export function TrendBars({ points, ariaLabel, height = 140, emptyLabel = 'No activity in this period.' }: { points: TrendPoint[]; ariaLabel: string; height?: number; emptyLabel?: string }) {
  const max = Math.max(...points.map((p) => p.value), 1);
  if (points.length === 0 || points.every((p) => p.value === 0)) {
    return <div style={{ fontSize: 12, color: token.muted, padding: '28px 0' }}>{emptyLabel}</div>;
  }
  return (
    <div role="img" aria-label={ariaLabel} style={{ display: 'flex', alignItems: 'stretch', gap: 10, height, paddingTop: 12, marginTop: 10, overflowX: 'auto' }}>
      {points.map((point, index) => {
        const zero = point.value === 0;
        const barHeight = Math.max(Math.round((point.value / max) * 104), 3);
        return (
          <div key={`${point.label}-${index}`} title={point.title} style={{ flex: '1 0 14px', display: 'flex', flexDirection: 'column', minWidth: 14 }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end' }}>
              <div style={{ width: '100%', height: zero ? 2 : barHeight, background: zero ? alpha(token.apparatus, 0.25) : token.apparatus, borderRadius: `${radius.md}px ${radius.md}px 0 0` }} />
            </div>
            <span style={{ marginTop: 6, fontFamily: font.mono, fontSize: 8, color: token.muted, textAlign: 'center', whiteSpace: 'nowrap' }}>{point.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function InsightCard({ children }: { children: ReactNode }) {
  return (
    <Card style={{ borderColor: token.apparatus }}>
      <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: token.text, fontWeight: 600, marginBottom: 8 }}>The read</div>
      <div style={{ fontSize: 14, color: token.text, lineHeight: 1.6 }}>{children}</div>
    </Card>
  );
}

export interface BreakdownItem {
  label: string;
  value: number;
  hint?: string;
}

export function BreakdownBars({ items, emptyLabel = 'No data in this period.', valueLabel = 'views' }: { items: BreakdownItem[]; emptyLabel?: string; valueLabel?: string }) {
  if (items.length === 0) return <div style={{ fontSize: 12, color: token.muted }}>{emptyLabel}</div>;
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {items.map((item) => (
        <div key={item.label}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
            <span style={{ fontSize: 12, color: token.text }}>{item.label}</span>
            <span style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {item.value.toLocaleString()} {item.hint || valueLabel}
            </span>
          </div>
          <div style={{ height: 8, background: alpha(token.text, 0.05), borderRadius: radius.pill, overflow: 'hidden' }}>
            <div style={{ width: `${(item.value / max) * 100}%`, height: '100%', background: token.apparatus, borderRadius: radius.pill }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableScroll({ children, minWidth = ANALYTICS_TABLE_MIN_WIDTH }: { children: ReactNode; minWidth?: number }) {
  return <div style={{ overflowX: 'auto', minWidth: 0 }}><table style={{ width: '100%', minWidth, borderCollapse: 'collapse', fontFamily: font.mono, fontSize: 11 }}>{children}</table></div>;
}

export function EmptyAnalytics({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Card>
      <div style={{ fontFamily: font.display, fontSize: 18, fontWeight: 700, color: token.text, marginBottom: 6 }}>{title}</div>
      {children ? <div style={{ fontSize: 13, color: token.muted, lineHeight: 1.6, maxWidth: 620 }}>{children}</div> : null}
    </Card>
  );
}
