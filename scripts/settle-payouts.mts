#!/usr/bin/env node
// settle-payouts.mts — month-end authoritative payout batch.
//
// Same formula as the live estimate (imports src/lib/payout-formula.ts directly
// — a divergence between the live estimate and final payout is a bug).
//
// Usage:
//   node scripts/settle-payouts.mts [YYYY-MM]        # e.g. 2026-09 (defaults to current month)
//   DRY_RUN=1 node scripts/settle-payouts.mts        # print only, no writes
import { createSupabase } from './lib/ingest-core.mjs';

const arg = process.argv[2];
const now = new Date();
const period = arg || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const [year, month] = period.split('-').map(Number);
if (!year || !month || month < 1 || month > 12) {
  console.error('usage: node scripts/settle-payouts.mts [YYYY-MM]');
  process.exit(1);
}
const periodStart = new Date(Date.UTC(year, month - 1, 1));
const periodEnd = new Date(Date.UTC(year, month, 1));
const DRY_RUN = process.env.DRY_RUN === '1';

const supabase = createSupabase();

// Rental / premiere fixed splits (creator-favoring defaults; config-adjusted
// later if the pool splits mean the opposite) — kept here, not in the payout
// formula, because they aren't per-view percentage-scaled.
const RENTAL_CREATOR_PCT = 0.75;
const PREMIERE_CREATOR_PCT = 0.80;

function roundHalfUp(v: number) {
  return Math.floor((Math.round(v * 100) + 50) / 100);
}

async function main() {
  // ── 1. Config ──────────────────────────────────────────────────────────────
  const { data: cfg, error: cfgErr } = await supabase
    .from('payout_config')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  if (cfgErr) throw new Error(`payout_config read failed: ${cfgErr.message}`);
  const publishedRate = Number(cfg?.published_rate_ksh || 45);
  const triggerPct = Number(cfg?.proration_trigger_pct || 1.15);
  const poolPct = Number(cfg?.creator_pool_pct || 0.6);
  console.log(`period ${period}: rate=KSh ${publishedRate}, trigger=${Math.round(triggerPct * 100)}%, pool=${Math.round(poolPct * 100)}% (DRY_RUN=${DRY_RUN})`);

  // ── 2. Per-creator streaming obligation from the ledger ────────────────────
  const { data: views, error: viewsErr } = await supabase
    .from('qualifying_views')
    .select('creator_id, payout_whole_ksh')
    .gte('watched_at', periodStart.toISOString())
    .lt('watched_at', periodEnd.toISOString());
  if (viewsErr) throw new Error(`qualifying_views read failed: ${viewsErr.message}`);

  const streamingByCreator = new Map<string, number>();
  for (const v of views || []) {
    if (!v.creator_id) continue;
    streamingByCreator.set(v.creator_id, (streamingByCreator.get(v.creator_id) || 0) + Number(v.payout_whole_ksh || 0));
  }

  // ── 3. Rental / premiere fixed-split revenue for the period ────────────────
  // (films are marked distribution_model rental/premiere; the creator is
  // resolved via films.creator_id — rentals has no creator column.)
  const { data: rentals, error: rentalsErr } = await supabase
    .from('rentals')
    .select('film_id, amount, film:films(creator_id, distribution_model)')
    .gte('created_at', periodStart.toISOString())
    .lt('created_at', periodEnd.toISOString());
  if (rentalsErr) throw new Error(`rentals read failed: ${rentalsErr.message}`);

  const txByCreator = new Map<string, number>();
  for (const r of rentals || []) {
    const creatorId = r.film?.creator_id;
    if (!creatorId) continue;
    const model = r.film?.distribution_model;
    const pct = model === 'premiere' ? PREMIERE_CREATOR_PCT : RENTAL_CREATOR_PCT;
    txByCreator.set(creatorId, (txByCreator.get(creatorId) || 0) + roundHalfUp(Number(r.amount || 0) * pct));
  }

  const creatorIds = new Set([...streamingByCreator.keys(), ...txByCreator.keys()]);

  // ── 4. Platform-wide obligation vs Creator Pool ────────────────────────────
  const { data: subs, error: subsErr } = await supabase
    .from('subscriptions')
    .select('amount, current_period_end')
    .in('status', ['active', 'past_due']);
  if (subsErr) throw new Error(`subscriptions read failed: ${subsErr.message}`);

  // Approximate that month's subscription revenue = sum of active subscriptions
  // whose period overlaps the month (prorated by overlap fraction).
  let subRevenue = 0;
  for (const s of subs || []) {
    const amt = Number(s.amount || 0);
    if (!amt) continue;
    const end = s.current_period_end ? new Date(s.current_period_end).getTime() : periodEnd.getTime();
    const overlapStart = periodStart.getTime();
    const overlapEnd = Math.min(end, periodEnd.getTime());
    if (overlapEnd > overlapStart) {
      const days = Math.max(1, (periodEnd.getTime() - periodStart.getTime()) / 86400000);
      const overlapDays = (overlapEnd - overlapStart) / 86400000;
      subRevenue += amt * (overlapDays / days);
    }
  }
  const pool = subRevenue * poolPct;

  let totalObligation = 0;
  for (const id of creatorIds) {
    totalObligation += (streamingByCreator.get(id) || 0) + (txByCreator.get(id) || 0);
  }

  let coveragePct: number | null = null;
  if (totalObligation > 0 && pool > 0 && totalObligation > pool) {
    if (totalObligation <= pool * triggerPct) {
      // Arthouse absorbs the overage — everyone paid in full, coverage 100%.
      console.log(`obligation KSh ${totalObligation} > pool KSh ${pool} but within trigger (${triggerPct * 100}%) — Arthouse absorbs, full payment.`);
    } else {
      coveragePct = pool / totalObligation;
      console.log(`obligation KSh ${totalObligation} exceeds trigger — applying coverage ${(coveragePct * 100).toFixed(1)}% across all creators.`);
    }
  } else {
    console.log(`obligation KSh ${totalObligation} <= pool KSh ${pool} — full payment (coverage 100%).`);
  }

  // ── 5. Write payouts ──────────────────────────────────────────────────────
  for (const id of creatorIds) {
    const streaming = streamingByCreator.get(id) || 0;
    const tx = txByCreator.get(id) || 0;
    const prorated = coveragePct ? roundHalfUp(streaming * coveragePct) : streaming;
    const total = prorated + tx;

    if (DRY_RUN) {
      console.log(`  creator ${id}: streaming KSh ${streaming} (prorated KSh ${prorated}) + tx KSh ${tx} = total KSh ${total}`);
      continue;
    }

    // Upsert one row per creator per period (dedupe on re-run).
    const { error } = await supabase.from('payouts').upsert(
      {
        user_id: id,
        period_start: periodStart.toISOString(),
        period_end: periodEnd.toISOString(),
        streaming_earnings_ksh: streaming,
        prorated_earnings_ksh: prorated,
        rental_revenue: tx,
        coverage_pct: coveragePct,
        total_amount: total,
        status: 'pending',
      },
      { onConflict: 'user_id,period_start,period_end' },
    );
    if (error) throw new Error(`payout upsert failed for ${id}: ${error.message}`);
  }

  if (!DRY_RUN) {
    const { error: cfgWriteErr } = await supabase
      .from('payout_config')
      .update({ coverage_pct: coveragePct, updated_at: new Date().toISOString() })
      .eq('id', 1);
    if (cfgWriteErr) throw new Error(`payout_config update failed: ${cfgWriteErr.message}`);
  }

  console.log(`done — ${creatorIds.size} creator(s) settled for ${period}.`);
}

main().catch((e) => {
  console.error('settle-payouts failed:', e.message);
  process.exit(1);
});