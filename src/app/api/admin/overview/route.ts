import { NextResponse } from 'next/server';
import { getAdminAccess } from '@/lib/adminAuth';
import { createServiceClient } from '@/lib/supabase/server';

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
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const weekStart = new Date(now.getTime() - 7 * 86400000);
  const dayStart = new Date(now.getTime() - 86400000);

  // Submission approval rate.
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

  // Upload volume (films created this month; week is a subset of that window).
  const { data: films } = await (admin.from('films') as any)
    .select('created_at')
    .gte('created_at', monthStart.toISOString());
  let uploadsThisWeek = 0;
  let uploadsThisMonth = 0;
  for (const f of films || []) {
    if (!f.created_at) continue;
    const t = new Date(f.created_at).getTime();
    if (t >= monthStart.getTime()) uploadsThisMonth++;
    if (t >= weekStart.getTime()) uploadsThisWeek++;
  }

  // Total payouts settled for the current month's batch.
  const { data: payouts } = await (admin.from('payouts') as any)
    .select('total_amount')
    .gte('period_start', monthStart.toISOString())
    .lt('period_start', nextMonth.toISOString());
  let payoutsThisMonth = 0;
  for (const p of payouts || []) payoutsThisMonth += Number(p.total_amount || 0);

  // Active viewers (distinct users who played something) — last 24h / 7d.
  const { data: plays } = await (admin.from('film_plays') as any)
    .select('user_id, watched_at')
    .gte('watched_at', weekStart.toISOString());
  const todaySet = new Set<string>();
  const weekSet = new Set<string>();
  for (const p of plays || []) {
    if (!p.user_id) continue;
    weekSet.add(p.user_id);
    if (new Date(p.watched_at).getTime() >= dayStart.getTime()) todaySet.add(p.user_id);
  }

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
  });
}
