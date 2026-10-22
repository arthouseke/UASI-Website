import { randomBytes, randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { hashPin, verifyPin } from '@/lib/adminPin';

// Admin MFA plumbing: AAL inspection, verified-factor lookup, recovery codes and
// the "does this sensitive write need a fresh authenticator code?" gate.
//
// TOTP factors are owned by Supabase Auth. Recovery codes are ours (migration
// 00045) because Supabase does not issue them. A recovery code never mints an
// AAL2 session — it deletes the verified factors so the admin can sign in with
// their password and enrol again.

export interface AdminFactor {
  id: string;
  friendlyName: string | null;
  status: 'verified' | 'unverified';
  createdAt: string | null;
}

export function decodeAal(token: string | null | undefined): string | null {
  if (!token) return null;
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof json?.aal === 'string' ? json.aal : null;
  } catch {
    return null;
  }
}

export async function listAdminFactors(userId: string): Promise<AdminFactor[]> {
  const service = createServiceClient();
  try {
    const { data } = await service.auth.admin.mfa.listFactors({ userId });
    return (data?.factors || []).map((f) => ({
      id: f.id,
      friendlyName: f.friendly_name || null,
      status: f.status === 'verified' ? 'verified' : 'unverified',
      createdAt: f.created_at || null,
    }));
  } catch {
    return [];
  }
}

export async function hasVerifiedTotp(userId: string): Promise<boolean> {
  const factors = await listAdminFactors(userId);
  return factors.some((f) => f.status === 'verified');
}

export async function deleteVerifiedTotp(userId: string): Promise<number> {
  const service = createServiceClient();
  const factors = await listAdminFactors(userId);
  let deleted = 0;
  for (const factor of factors) {
    if (factor.status !== 'verified') continue;
    const { error } = await service.auth.admin.mfa.deleteFactor({ userId, id: factor.id });
    if (!error) deleted += 1;
  }
  return deleted;
}

/**
 * Gate for sensitive admin writes. Returns null when the request may proceed:
 * - the session is already AAL2, or
 * - the admin has no verified TOTP factor (2FA not enrolled).
 * Otherwise returns the standard 403 the admin client turns into a code prompt.
 */
export async function requireAal2(request: Request | null, userId: string): Promise<NextResponse | null> {
  let token: string | null = null;
  const header = request?.headers.get('authorization');
  if (header?.startsWith('Bearer ')) token = header.slice('Bearer '.length).trim();

  if (!token) {
    const supabase = await createClient();
    const { data: { session } } = await supabase.auth.getSession();
    token = session?.access_token ?? null;
  }

  if (decodeAal(token) === 'aal2') return null;
  if (!(await hasVerifiedTotp(userId))) return null;

  return NextResponse.json(
    { error: 'mfa_required', message: 'Confirm with your authenticator to continue.' },
    { status: 403 },
  );
}

// ---------------------------------------------------------------------------
// Recovery codes
// ---------------------------------------------------------------------------

// Unambiguous alphabet (no 0/O, 1/I/L) so codes can be read off paper.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
export const RECOVERY_CODE_COUNT = 10;

function randomCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export function normalizeRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Replaces the admin's whole code set; returns the plaintext once. */
export async function replaceRecoveryCodes(userId: string): Promise<string[]> {
  const service = createServiceClient();
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, randomCode);
  const batchId = randomUUID();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (service.from('admin_mfa_recovery_codes') as any).delete().eq('user_id', userId);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (service.from('admin_mfa_recovery_codes') as any).insert(
    codes.map((code) => ({ user_id: userId, code_hash: hashPin(normalizeRecoveryCode(code)), batch_id: batchId })),
  );
  if (error) throw new Error(error.message);
  return codes;
}

export async function countUnusedRecoveryCodes(userId: string): Promise<number> {
  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (service.from('admin_mfa_recovery_codes') as any)
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('used_at', null);
  return count || 0;
}

/** Single-use verification. Marks the matching unused code as consumed. */
export async function consumeRecoveryCode(userId: string, input: string): Promise<boolean> {
  const normalized = normalizeRecoveryCode(input);
  if (!normalized) return false;
  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: rows } = await (service.from('admin_mfa_recovery_codes') as any)
    .select('id, code_hash')
    .eq('user_id', userId)
    .is('used_at', null);

  for (const row of rows || []) {
    if (!verifyPin(normalized, row.code_hash)) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (service.from('admin_mfa_recovery_codes') as any)
      .update({ used_at: new Date().toISOString() })
      .eq('id', row.id)
      .is('used_at', null);
    return !error;
  }
  return false;
}

export async function deleteRecoveryCodes(userId: string): Promise<void> {
  const service = createServiceClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (service.from('admin_mfa_recovery_codes') as any).delete().eq('user_id', userId);
}
