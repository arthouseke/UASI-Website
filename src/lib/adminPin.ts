import { createHash, randomBytes, timingSafeEqual } from 'crypto';

// Per-admin access PIN hashing for the Admin step-up gate. Salted + hashed with a
// constant-time compare, so each admin's own gate code is never stored plaintext.
// A PIN is only ever compared behind the route's rate limiter (5 tries / 10 min).
const PREFIX = 'pinv1:';

export function hashPin(pin: string): string {
  const salt = randomBytes(12);
  const hash = createHash('sha256').update(salt).update(Buffer.from(pin, 'utf8')).digest();
  return PREFIX + Buffer.concat([salt, hash]).toString('base64');
}

export function verifyPin(pin: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.startsWith(PREFIX)) return false;
  try {
    const buf = Buffer.from(stored.slice(PREFIX.length), 'base64');
    const salt = buf.subarray(0, 12);
    const hash = buf.subarray(12);
    const candidate = createHash('sha256').update(salt).update(Buffer.from(pin, 'utf8')).digest();
    return hash.length === candidate.length && timingSafeEqual(hash, candidate);
  } catch {
    return false;
  }
}