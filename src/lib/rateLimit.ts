import { createServiceClient } from '@/lib/supabase/server';

// Minimal DB-backed rate limiter (service-role writes to security_rate_limits,
// which has RLS enabled and no policies). Used to throttle step-up PIN entry.

export interface RateLimitOptions {
  max: number;
  windowMs: number;
  lockMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec?: number;
}

export async function checkRateLimit(key: string, opts: RateLimitOptions): Promise<RateLimitResult> {
  const supabase = createServiceClient();
  const now = Date.now();
  const { data: row } = await (supabase.from('security_rate_limits') as any)
    .select('failures, window_start, locked_until')
    .eq('key', key)
    .maybeSingle();

  const lockedUntil = row?.locked_until ? new Date(row.locked_until).getTime() : 0;
  if (lockedUntil > now) {
    return { allowed: false, retryAfterSec: Math.ceil((lockedUntil - now) / 1000) };
  }

  const windowStart = row?.window_start ? new Date(row.window_start).getTime() : now;
  const inWindow = now - windowStart < opts.windowMs;
  const failures = inWindow ? (row?.failures || 0) : 0;

  if (failures >= opts.max) {
    const lockUntil = now + opts.lockMs;
    await (supabase.from('security_rate_limits') as any).upsert(
      {
        key,
        failures,
        window_start: inWindow ? new Date(windowStart).toISOString() : new Date(now).toISOString(),
        locked_until: new Date(lockUntil).toISOString(),
      },
      { onConflict: 'key' }
    );
    return { allowed: false, retryAfterSec: Math.ceil(opts.lockMs / 1000) };
  }

  return { allowed: true };
}

export async function recordFailure(key: string, windowMs: number): Promise<void> {
  const supabase = createServiceClient();
  const now = Date.now();
  const { data: row } = await (supabase.from('security_rate_limits') as any)
    .select('failures, window_start')
    .eq('key', key)
    .maybeSingle();

  const windowStart = row?.window_start ? new Date(row.window_start).getTime() : now;
  const inWindow = now - windowStart < windowMs;
  const failures = (inWindow ? (row?.failures || 0) : 0) + 1;

  await (supabase.from('security_rate_limits') as any).upsert(
    {
      key,
      failures,
      window_start: inWindow ? new Date(windowStart).toISOString() : new Date(now).toISOString(),
      locked_until: null,
    },
    { onConflict: 'key' }
  );
}

export async function clearRateLimit(key: string): Promise<void> {
  const supabase = createServiceClient();
  await (supabase.from('security_rate_limits') as any).delete().eq('key', key);
}
