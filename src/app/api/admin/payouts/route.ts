import { NextResponse } from 'next/server';
import { getAdminAccess } from '@/lib/adminAuth';
import { createServiceClient } from '@/lib/supabase/server';

// Month-end payout batch readout (admin IA spec §Money/Payouts; formula =
// arthouse-studio-full-spec.md §9, written by scripts/settle-payouts.mts). Gated on
// money.payouts (or super_admin).
export async function GET() {
  const access = await getAdminAccess();
  if (!access.user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!access.superAdmin && !access.permissions.includes('money.payouts')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const admin = createServiceClient();

  const { data: config } = await (admin.from('payout_config') as any).select('*').eq('id', 1).single();
  const { data: payouts } = await (admin.from('payouts') as any)
    .select('*')
    .order('period_start', { ascending: false });

  let period: string | null = null;
  let rows: any[] = [];
  if (payouts && payouts.length) {
    const latestStart = payouts[0].period_start;
    rows = payouts.filter((p: any) => p.period_start === latestStart);
    period = latestStart ? String(latestStart).slice(0, 7) : null;
  }

  const ids = [...new Set(rows.map((r: any) => r.user_id).filter(Boolean))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profs } = await (admin.from('profiles') as any).select('id, display_name').in('id', ids);
    for (const p of profs || []) names.set(p.id, p.display_name);
  }

  const rowOut = rows.map((r: any) => ({
    display_name: names.get(r.user_id) || (r.user_id ? r.user_id.slice(0, 8) : '—'),
    streaming_earnings_ksh: Number(r.streaming_earnings_ksh || 0),
    prorated_earnings_ksh: Number(r.prorated_earnings_ksh || 0),
    rental_revenue: Number(r.rental_revenue || 0),
    total_amount: Number(r.total_amount || 0),
    coverage_pct: r.coverage_pct == null ? null : Number(r.coverage_pct),
    status: r.status,
  }));

  const total = rowOut.reduce((s, r) => s + r.total_amount, 0);

  return NextResponse.json({
    config: config
      ? {
          published_rate_ksh: Number(config.published_rate_ksh),
          creator_pool_pct: Number(config.creator_pool_pct),
          proration_trigger_pct: Number(config.proration_trigger_pct),
          coverage_pct: config.coverage_pct == null ? null : Number(config.coverage_pct),
        }
      : null,
    period,
    rows: rowOut,
    summary: {
      total,
      coveragePct: rowOut.length ? rowOut[0].coverage_pct : null,
      creators: rowOut.length,
    },
  });
}
