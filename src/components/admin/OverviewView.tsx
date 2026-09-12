'use client';

import { useEffect, useState } from 'react';
import { token as t, font as f } from '@/lib/tokens';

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
}

function ksh(n: number): string {
  return `KSh ${n.toLocaleString('en-US')}`;
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div style={{ border: '1px solid rgba(255,255,255,0.08)', background: t.surface, borderRadius: 2, padding: '18px 20px' }}>
      <div style={{ fontSize: 9, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>{label}</div>
      <div style={{ fontFamily: f.mono, fontSize: 22, color: t.text, marginBottom: 6 }}>{value}</div>
      <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.35)' }}>{sub}</div>
    </div>
  );
}

export default function OverviewView() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState('');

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

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 10, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Overview</div>
        <h2 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 24, margin: 0 }}>Platform Dashboard</h2>
      </div>

      {error && (
        <div style={{ fontSize: 12, color: '#E05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px', marginBottom: 16 }}>
          {error}
        </div>
      )}

      {!data ? (
        !error && <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading…</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
          <StatCard label="Submission approval rate" value={approval} sub={`${data.approvedCount} approved · ${data.rejectedCount} rejected`} />
          <StatCard label="Uploads" value={`${data.uploadsThisWeek} this wk`} sub={`${data.uploadsThisMonth} this month`} />
          <StatCard label="Payouts this month" value={ksh(data.payoutsThisMonth)} sub={data.payoutPeriod ? `settled ${data.payoutPeriod}` : 'not yet settled'} />
          <StatCard label="Active viewers" value={`${data.activeViewersToday} today`} sub={`${data.activeViewers7d} this week`} />
        </div>
      )}
    </div>
  );
}
