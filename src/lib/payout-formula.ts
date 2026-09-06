/**
 * Studio payout formula — the SINGLE source of truth for how a qualifying
 * streaming view turns into money (Studio spec §9).
 *
 * Rules (as-built):
 *   - A view qualifies only at >= 30% completion. Below that no record is
 *     created at all (null), not a zero-payout record.
 *   - raw_amount = completion_pct * published_rate_ksh
 *   - payout     = round-half-up to the nearest whole KSh.
 *
 * Rationale for the integer-scaled rounding: `0.7 * 45` in IEEE-754 is
 * 31.4999…, so `Math.round` yields 31 — but the spec's example is 70% → KSh 32
 * (round-half-up of the exact decimal 31.5). Rounding on scaled cents
 * (completion_pct * rate * 100) and then to whole shillings reproduces exact
 * decimal half-up semantics and never drifts.
 *
 * completion_pct must be passed already clamped to [0,1]; callers feed
 * server-computed fractions only — never a client-reported completion.
 */

export const QUALIFYING_THRESHOLD = 0.3;

/** Round half away from zero on a positive absolute value (scaled-integer safe). */
function roundHalfUpScaled(value: number): number {
  // value is already positive (payout >= 0). Add 0.5 * 100 = 50 on the cent
  // scale and truncate — exact for the half-cent boundary because we've
  // converted to an integer scale first.
  const cents = Math.round(value); // exact after our own scale conversion
  return Math.floor((cents + 50) / 100);
}

/** Convert a raw completion fraction + published rate into a whole-KSh payout, or null if it doesn't qualify. */
export function computeQualifyingView(
  completionPct: number,
  publishedRateKsh: number,
): number | null {
  const c = completionPct;
  if (!Number.isFinite(c) || c < QUALIFYING_THRESHOLD) return null;
  // Scale to cents so rounding happens on an exact integer scale.
  const scaledCents = Math.round(c * publishedRateKsh * 100);
  const shillings = roundHalfUpScaled(scaledCents);
  return shillings;
}

/** Completion fraction from server-known watched seconds / duration. Clamped to [0,1]. */
export function completionFromDuration(watchedSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  if (!Number.isFinite(watchedSeconds) || watchedSeconds <= 0) return 0;
  return Math.min(watchedSeconds / durationSeconds, 1);
}

/** Whether accrual is allowed for a film, given its needs-attention flag. */
export function accrualAllowed(needsAttentionAt: string | null | undefined): boolean {
  // A flagged film stops accruing; the moment it's cleared (null) it resumes.
  return !needsAttentionAt;
}

/** Example contract (matches Studio spec §9): */
export const EXCEPTED_EXAMPLES = {
  full: 45,      // 100% → 45
  seventy: 32,   // 70%  → 31.5 → 32
  floor: 14,     // 30%  → 13.5 → 14
  noQualify: null, // 29% → null
} as const;