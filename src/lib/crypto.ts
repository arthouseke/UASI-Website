import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

// App-level encryption for sensitive profile fields (bank account number +
// KRA PIN) stored in `profiles`. AES-256-GCM, keyed by DATA_ENCRYPTION_KEY
// (64 hex chars). If the key is not configured, values pass through unmodified
// (legacy plaintext) so nothing breaks until the key is set.

const PREFIX = 'enc:v1:';

function key(): Buffer | null {
  const raw = process.env.DATA_ENCRYPTION_KEY;
  if (!raw || raw.length !== 64) return null;
  try {
    return Buffer.from(raw, 'hex');
  } catch {
    return null;
  }
}

export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

export function encryptSecret(plain: string): string {
  if (!plain) return plain;
  const k = key();
  if (!k) return plain;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, enc]).toString('base64');
}

export function decryptSecret(value: string | null | undefined): string {
  if (!value) return '';
  if (!isEncrypted(value)) return value; // legacy plaintext
  const k = key();
  if (!k) return value;
  try {
    const buf = Buffer.from(value.slice(PREFIX.length), 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', k, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return value; // malformed ciphertext — best-effort passthrough
  }
}
