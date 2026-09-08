import { NextRequest } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor } from '@/lib/serverAuth';

/**
 * Studio server helpers — auth + shared query shapes for the creator-facing
 * Oveview / Films / Analytics / Revenue surface (spec §1–§6).
 */

export interface StudioCaller {
  userId: string;
  isAdmin: boolean;
  /** If false (creator), scope to own films; if true (admin), all films. */
}

export type StudioCallerResult = StudioCaller | Response;

/** Resolve + authorize a Studio API caller (Bearer token; creator or admin). */
export async function requireStudioCaller(request: NextRequest): Promise<StudioCallerResult> {
  const supabase = createServiceClient();
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }
  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData?.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }
  const userId = userData.user.id;
  const [{ data: profile }, actor] = await Promise.all([
    (supabase.from('profiles') as any)
      .select('is_creator')
      .eq('id', userId)
      .maybeSingle(),
    getServerActor(supabase, userId),
  ]);
  const isAdmin = actor.superAdmin || actor.permissions.length > 0;
  const isCreator = profile?.is_creator === true;
  if (!isAdmin && !isCreator) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }
  return { userId, isAdmin };
}

/** Inclusive start of current month (UTC). */
export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
}

/** Convert a range param into `{ since: Date | null }`. */
export function rangeWindow(range: string | null, now = new Date()): { since: Date | null } {
  if (range === '7d') return { since: new Date(now.getTime() - 7 * 24 * 3600 * 1000) };
  if (range === 'month') return { since: monthStart(now) };
  return { since: null }; // all
}

/** Film rows scoped to the caller (creator → own, admin → all). */
export function filmScopeQuery(supabase: ReturnType<typeof createServiceClient>, caller: StudioCaller, select: string) {
  let q = (supabase.from('films') as any).select(select);
  if (!caller.isAdmin) q = q.eq('creator_id', caller.userId);
  return q;
}

/** True if a completed percentage means a full completion (99.9%+). */
export function isFullCompletion(completionPct: number): boolean {
  return completionPct >= 0.999;
}

/** The KSh 45 published rate from payout_config. */
export async function getPublishedRate(supabase: ReturnType<typeof createServiceClient>): Promise<number> {
  const { data } = await (supabase.from('payout_config') as any).select('published_rate_ksh, creator_pool_pct, proration_trigger_pct, coverage_pct').eq('id', 1).maybeSingle();
  return Number(data?.published_rate_ksh || 45);
}