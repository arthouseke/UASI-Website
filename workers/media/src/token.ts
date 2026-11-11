// Playback tokens.
//
// Format: `<base64url(payloadJson)>.<base64url(HMAC-SHA256(payloadJson))>`
//
// The Next app mints the entry token (it is the only side that can resolve a
// session and apply the film's public/release gate). The Worker verifies it and
// mints its own child tokens while rewriting a manifest — so the per-segment hot
// path never calls Supabase, and never needs the Supabase URL or keys.
//
// Two kinds, because the lifetimes genuinely differ:
//   `man` — playlists. Short (minutes). A copied playlist URL dies fast.
//   `seg` — media objects. Long (hours), because a VOD variant playlist is
//           fetched once and then streams for the length of the film.
//   `key` — AES-128 key fetches (Phase 30).

export type MediaScope = 'public' | 'owner';
export type TokenKind = 'man' | 'seg' | 'key';

export interface TokenClaims {
  /** format version */
  v: 1;
  /** authorization Next already performed */
  s: MediaScope;
  /** what this token may fetch */
  k: TokenKind;
  /** member id (or a server marker) — audit + anomaly attribution */
  u: string;
  /** film id */
  f: number;
  /** transcode job id (immutable per packaged version) */
  j: string;
  /** playback session nonce — Phase 29/32 state is keyed by this */
  n: string;
  /** expiry, unix seconds */
  e: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const remainder = padded.length % 4;
  const binary = atob(remainder === 0 ? padded : padded + '='.repeat(4 - remainder));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

// Importing a key is not free; once per isolate per secret is enough.
const keyCache = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string): Promise<CryptoKey> {
  let cached = keyCache.get(secret);
  if (!cached) {
    cached = crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign', 'verify'],
    );
    keyCache.set(secret, cached);
  }
  return cached;
}

export async function signToken(claims: TokenClaims, secret: string): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

/**
 * Verify signature, expiry and kind. Returns null for anything that fails — the
 * caller must not distinguish "expired" from "forged" in its response.
 */
export async function verifyToken(
  token: string | null,
  secret: string,
  kind: TokenKind,
): Promise<TokenClaims | null> {
  if (!token) return null;

  const dot = token.lastIndexOf('.');
  if (dot <= 0 || dot === token.length - 1) return null;

  const payload = token.slice(0, dot);
  const signature = token.slice(dot + 1);

  let valid = false;
  try {
    valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      fromBase64Url(signature),
      encoder.encode(payload),
    );
  } catch {
    return null;
  }
  if (!valid) return null;

  let claims: TokenClaims;
  try {
    claims = JSON.parse(decoder.decode(fromBase64Url(payload))) as TokenClaims;
  } catch {
    return null;
  }

  if (!claims || claims.v !== 1) return null;
  if (claims.k !== kind) return null;
  if (typeof claims.e !== 'number' || claims.e * 1000 <= Date.now()) return null;
  if (typeof claims.f !== 'number' || typeof claims.j !== 'string') return null;

  return claims;
}
