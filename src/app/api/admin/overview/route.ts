import { NextResponse } from 'next/server';
import { getAdminAccess } from '@/lib/adminAuth';
import { createServiceClient } from '@/lib/supabase/server';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Period-over-period change. Never fabricates: `flat`/null when there's no prior baseline. */
function delta(cur: number, prev: number) {
  if (prev > 0) {
    const pct = Math.round(((cur - prev) / prev) * 100);
    if (pct === 0) return { dir: 'flat', pct: null };
    return { dir: pct > 0 ? 'up' : 'down', pct: Math.abs(pct) };
  }
  return { dir: cur > 0 ? 'up' : 'flat', pct: null };
}

// Platform Dashboard metrics (admin IA spec §Overview). Aggregates only — never a
// single creator's numbers. Gated on overview.dashboard (or super_admin).
export async function GET() {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!access.superAdmin && !access.permissions.includes('overview.dashboard')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const admin = createServiceClient();
  const now = new Date();
  const curT = now.getTime();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const prevMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const weekStart = new Date(curT - 7 * 86400000);
  const twoWeeksStart = new Date(curT - 14 * 86400000);
  const dayStart = new Date(curT - 86400000);
  const priorDayStart = new Date(curT - 2 * 86400000); // [now-48h, now-24h)

  // Submission approval rate (all-time reviewed decisions).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: submissions } = await (admin.from('submissions') as any)
    .select('status')
    .in('status', ['approved', 'rejected']);
  let approved = 0;
  let rejected = 0;
  for (const s of submissions || []) {
    if (s.status === 'approved') approved++;
    else if (s.status === 'rejected') rejected++;
  }
  const reviewed = approved + rejected;
  const approvalRate = reviewed > 0 ? approved / reviewed : null;

  // Upload volume — this month, this week, and the prior week (for the delta).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: filmsMonth } = await (admin.from('films') as any)
    .select('created_at')
    .gte('created_at', monthStart.toISOString());
  let uploadsThisWeek = 0;
  let uploadsThisMonth = 0;
  for (const f of filmsMonth || []) {
    if (!f.created_at) continue;
    const t = new Date(f.created_at).getTime();
    if (t >= monthStart.getTime()) uploadsThisMonth++;
    if (t >= weekStart.getTime()) uploadsThisWeek++;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: films2w } = await (admin.from('films') as any)
    .select('created_at')
    .gte('created_at', twoWeeksStart.toISOString());
  let uploadsPriorWeek = 0;
  for (const f of films2w || []) {
    if (!f.created_at) continue;
    const t = new Date(f.created_at).getTime();
    if (t >= twoWeeksStart.getTime() && t < weekStart.getTime()) uploadsPriorWeek++;
  }

  // Payouts — the current month's batch vs the prior month's (for the delta).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: payouts } = await (admin.from('payouts') as any)
    .select('total_amount, period_start')
    .gte('period_start', prevMonthStart.toISOString())
    .lt('period_start', nextMonth.toISOString());
  let payoutsThisMonth = 0;
  let payoutsPriorMonth = 0;
  for (const p of payouts || []) {
    const v = Number(p.total_amount || 0);
    if (new Date(p.period_start).getTime() >= monthStart.getTime()) payoutsThisMonth += v;
    else payoutsPriorMonth += v;
  }

  // Active viewers (distinct users who played something) — 24h, 7d, prior 24h.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: plays } = await (admin.from('film_plays') as any)
    .select('user_id, watched_at')
    .gte('watched_at', weekStart.toISOString());
  const todaySet = new Set<string>();
  const weekSet = new Set<string>();
  const priorDaySet = new Set<string>();
  for (const p of plays || []) {
    if (!p.user_id) continue;
    const t = new Date(p.watched_at).getTime();
    if (t >= weekStart.getTime()) weekSet.add(p.user_id);
    if (t >= dayStart.getTime()) todaySet.add(p.user_id);
    if (t >= priorDayStart.getTime() && t < dayStart.getTime()) priorDaySet.add(p.user_id);
  }

  // Views time-series — last 6 months, bucketed by UTC month from film_plays.
  const bucketKeys: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    bucketKeys.push(`${d.getUTCFullYear()}-${d.getUTCMonth()}`);
  }
  const around = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: seriesPlays } = await (admin.from('film_plays') as any)
    .select('watched_at')
    .gte('watched_at', around.toISOString());
  const buckets = new Map<string, number>();
  for (const k of bucketKeys) buckets.set(k, 0);
  for (const p of seriesPlays || []) {
    if (!p.watched_at) continue;
    const d = new Date(p.watched_at);
    const k = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    if (buckets.has(k)) buckets.set(k, buckets.get(k)! + 1);
  }
  const viewsSeries = bucketKeys.map((k) => {
    const m = Number(k.split('-')[1]);
    return { label: MONTH_LABELS[(m + 12) % 12], count: buckets.get(k) || 0 };
  });

  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

  return NextResponse.json({
    approvalRate,
    approvedCount: approved,
    rejectedCount: rejected,
    uploadsThisWeek,
    uploadsThisMonth,
    payoutsThisMonth,
    payoutPeriod: period,
    activeViewersToday: todaySet.size,
    activeViewers7d: weekSet.size,
    deltas: {
      uploads: delta(uploadsThisWeek, uploadsPriorWeek),
      viewers: delta(todaySet.size, priorDaySet.size),
      payouts: delta(payoutsThisMonth, payoutsPriorMonth),
      // approval has no clean date window in the current schema — never fabricate a trend
      approval: { dir: 'flat', pct: null },
    },
    viewsSeries,
  });
}