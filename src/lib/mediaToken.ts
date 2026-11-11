/**
 * Media token minting (Next side).
 *
 * Next is the only side that can resolve a session and apply a film's
 * public/release gate, so it mints the **entry** token. The Worker verifies it
 * and mints its own child tokens while rewriting the manifest — the segment hot
 * path never calls Supabase.
 *
 * Token format is duplicated deliberately (not imported) in
 * `workers/media/src/token.ts`: the Worker is a separate bundle with no access
 * to `node:crypto` or `src/`. Any change must land in both files.
 */

import crypto from 'node:crypto';
import { parseMediaRef, resolveLadder } from '@/lib/mediaUrl';

export type MediaScope = 'public' | 'owner';
export type MediaTokenKind = 'man' | 'seg' | 'key';

export interface MediaClaims {
  v: 1;
  s: MediaScope;
  k: MediaTokenKind;
  u: string;
  f: number;
  j: string;
  n: string;
  e: number;
}

/** Long enough for a slow first manifest fetch, short enough that a leak dies. */
export const MANIFEST_TTL_SECONDS = 120;

function base64Url(buffer: Buffer): string {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function mediaSigningSecret(): string | null {
  return process.env.MEDIA_SIGNING_SECRET || null;
}

/** Public origin of the media Worker, e.g. `https://arthouse-media.<acct>.workers.dev`. */
export function mediaOrigin(): string | null {
  const raw = process.env.MEDIA_ORIGIN;
  if (!raw) return null;
  return raw.replace(/\/+$/, '');
}

export function signMediaToken(claims: MediaClaims, secret: string): string {
  const payload = base64Url(Buffer.from(JSON.stringify(claims), 'utf8'));
  const signature = base64Url(crypto.createHmac('sha256', secret).update(payload).digest());
  return `${payload}.${signature}`;
}

export interface EntryUrlOptions {
  filmId: number;
  jobId: string;
  manifestKey: string;
  scope: MediaScope;
  /** Member id, or `'server'` for server-side reads (film page specs). */
  userId: string;
  /** Playback session nonce — Phase 29/32 state is keyed by this. */
  sessionNonce?: string;
}

/**
 * The one URL a player is given. Returns null when no Worker origin is
 * configured, which is the signal to fall back to the legacy public object.
 */
export function buildMediaEntryUrl(options: EntryUrlOptions): string | null {
  const origin = mediaOrigin();
  const secret = mediaSigningSecret();
  if (!origin || !secret) return null;

  const exp = Math.floor(Date.now() / 1000) + MANIFEST_TTL_SECONDS;
  const token = signMediaToken(
    {
      v: 1,
      s: options.scope,
      k: 'man',
      u: options.userId,
      f: options.filmId,
      j: options.jobId,
      n: options.sessionNonce || crypto.randomUUID(),
      e: exp,
    },
    secret,
  );

  const prefix = `cmaf/${options.filmId}/${options.jobId}/`;
  const rel = options.manifestKey.startsWith(prefix)
    ? options.manifestKey.slice(prefix.length)
    : options.manifestKey.split('/').pop() || 'master.m3u8';

  const path = rel
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  return `${origin}/p/${options.filmId}/${options.jobId}/${path}?k=${encodeURIComponent(options.manifestKey)}&t=${token}`;
}

/**
 * Tokenised entry URL for a stored `video_url` value. Null when the film has no
 * packaged ladder, or when the Worker is not configured yet.
 */
export function mediaEntryForStoredUrl(
  videoUrl: string | null | undefined,
  scope: MediaScope,
  userId: string,
  sessionNonce?: string,
): string | null {
  const ladder = resolveLadder(videoUrl);
  if (!ladder || ladder.filmId === null || !ladder.jobId) return null;

  return buildMediaEntryUrl({
    filmId: ladder.filmId,
    jobId: ladder.jobId,
    manifestKey: ladder.key,
    scope,
    userId,
    sessionNonce,
  });
}

/**
 * Legacy public object URL — the bridge during rollout. Used only when
 * `MEDIA_ORIGIN` is unset, so the app keeps working before the Worker is live.
 */
export function legacyPublicUrl(videoUrl: string | null | undefined): string | null {
  const ref = parseMediaRef(videoUrl);
  if (!ref) return null;
  if (/^https?:\/\//i.test(videoUrl || '')) return videoUrl || null;

  const base = (process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '');
  if (!base) return null;
  return `${base}/${ref.key}`;
}
