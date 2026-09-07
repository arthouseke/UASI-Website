'use client';

import { useEffect, useState } from 'react';

interface PayoutRow {
  display_name: string;
  streaming_earnings_ksh: number;
  prorated_earnings_ksh: number;
  rental_revenue: number;
  total_amount: number;
  coverage_pct: number | null;
  status: string;
}

interface PayoutsData {
  config: { published_rate_ksh: number; creator_pool_pct: number; proration_trigger_pct: number; coverage_pct: number | null } | null;
  period: string | null;
  rows: PayoutRow[];
  summary: { total: number; coveragePct: number | null; creators: number };
}

function ksh(n: number): string {
  return `KSh ${n.toLocaleString('en-US')}`;
}

export default function PayoutsView() {
  const [data, setData] = useState<PayoutsData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/payouts');
        if (!res.ok) {
          setError('Unable to load payouts.');
          return;
        }
        setData(await res.json());
      } catch {
        setError('Unable to load payouts.');
      }
    })();
  }, []);

  const coverageNote = (coveragePct: number | null) =>
    coveragePct == null ? 'full payment — pool covered obligations' : `coverage: ${Math.round(coveragePct * 100)}% this month`;

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 10, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Money</div>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, margin: 0 }}>Payouts</h2>
      </div>

      {error && (
        <div style={{ fontSize: 12, color: '#E05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px', marginBottom: 16 }}>
          {error}
        </div>
      )}

      {!data ? (
        !error && <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading…</div>
      ) : (
        <div>
          {data.config && (
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: 'rgba(237,230,214,0.45)', marginBottom: 20 }}>
              rate {ksh(data.config.published_rate_ksh)} · creator pool {Math.round(data.config.creator_pool_pct * 100)}% · proration trigger {Math.round(data.config.proration_trigger_pct * 100)}%
            </div>
          )}

          {data.rows.length === 0 ? (
            <div style={{ border: '1px dashed rgba(255,255,255,0.1)', padding: '48px 32px', textAlign: 'center', color: 'rgba(237,230,214,0.3)', fontSize: 13 }}>
              No payouts settled yet — run the month-end batch with <span style={{ fontFamily: "'IBM Plex Mono', monospace" }}>node scripts/settle-payouts.mts</span>.
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 16 }}>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 18, color: '#EDE6D6' }}>{ksh(data.summary.total)}</span>
                <span style={{ fontSize: 12, color: 'rgba(237,230,214,0.4)' }}>across {data.summary.creators} creator{data.summary.creators === 1 ? '' : 's'} · {data.period} · {coverageNote(data.summary.coveragePct)}</span>
              </div>

              <div style={{ border: '1px solid rgba(255,255,255,0.08)', background: '#1a1a1a', borderRadius: 2 }}>
                <div style={{ display: 'flex', padding: '10px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 9, letterSpacing: '0.14em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', fontWeight: 600 }}>
                  <span style={{ flex: 1 }}>Creator</span>
                  <span style={{ width: 120, textAlign: 'right' }}>Streaming</span>
                  <span style={{ width: 110, textAlign: 'right' }}>Prorated</span>
                  <span style={{ width: 90, textAlign: 'right' }}>Rental</span>
                  <span style={{ width: 110, textAlign: 'right' }}>Total</span>
                  <span style={{ width: 90, textAlign: 'right' }}>Status</span>
                </div>
                {data.rows.map((r, i) => (
                  <div key={i} style={{ display: 'flex', padding: '10px 16px', borderBottom: i === data.rows.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.04)', fontSize: 12 }}>
                    <span style={{ flex: 1 }}>{r.display_name}</span>
                    <span style={{ width: 120, textAlign: 'right', fontFamily: "'IBM Plex Mono', monospace", color: 'rgba(237,230,214,0.6)' }}>{ksh(r.streaming_earnings_ksh)}</span>
                    <span style={{ width: 110, textAlign: 'right', fontFamily: "'IBM Plex Mono', monospace", color: 'rgba(237,230,214,0.6)' }}>{ksh(r.prorated_earnings_ksh)}</span>
                    <span style={{ width: 90, textAlign: 'right', fontFamily: "'IBM Plex Mono', monospace", color: 'rgba(237,230,214,0.6)' }}>{ksh(r.rental_revenue)}</span>
                    <span style={{ width: 110, textAlign: 'right', fontFamily: "'IBM Plex Mono', monospace", color: '#EDE6D6' }}>{ksh(r.total_amount)}</span>
                    <span style={{ width: 90, textAlign: 'right', color: 'rgba(237,230,214,0.4)' }}>{r.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
