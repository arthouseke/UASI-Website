// Arthouse media Worker.
//
// Routes:
//   GET /health                          liveness
//   GET /p/:filmId/:jobId/:name.?        playlist (HLS or DASH), rewritten
//   GET /s/:filmId/:jobId/:name.?        media object, Range-aware
//   GET /k/:filmId/:jobId                AES-128 key (Phase 30)
//
// The bucket is private. This Worker is the only delivery path: it verifies a
// signed token, resolves the object by the `?k=` parameter (never by the path),
// and refuses anything outside `cmaf/<filmId>/<jobId>/`.

import { contentTypeFor, isInsideJob } from './keys';
import { rewriteHls, rewriteMpd } from './rewrite';
import { signToken, verifyToken, type TokenClaims } from './token';

export interface Env {
  MEDIA: R2Bucket;
  MEDIA_SIGNING_SECRET: string;
  MEDIA_ALLOWED_ORIGINS?: string;
  MEDIA_DEV_ORIGIN_PATTERN?: string;
  MEDIA_KEY_MASTER?: string;
  MEDIA_ENCRYPT?: string;
  MEDIA_SEG_TTL_SECONDS?: string;
}

/**
 * Child token lifetimes.
 *
 * A segment is requested continuously, so its token must outlive a whole film.
 * Child *playlists* are not only fetched at the start: an audio or subtitle
 * rendition is fetched the moment the viewer picks it, which can be an hour in.
 * A short playlist TTL therefore breaks track switching mid-film. Both share the
 * segment TTL deliberately — and honestly: without DRM a segment URL *is* the
 * content, so a shorter playlist TTL would buy no protection at all. The token
 * that actually matters for leak-resistance is the **entry** token, minted by
 * Next with a 120s life; everything below it is downstream of an authorised
 * session that already saw the manifest.
 */
const DEFAULT_SEGMENT_TTL_SECONDS = 4 * 60 * 60;

function segmentTtl(env: Env): number {
  const raw = Number(env.MEDIA_SEG_TTL_SECONDS);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_SEGMENT_TTL_SECONDS;
  return Math.min(Math.max(raw, 300), 24 * 60 * 60);
}

/**
 * Who is asking, and may they fetch content at all?
 *
 * Resolved once per request because the answer drives two things: the CORS
 * headers to echo, and the Origin gate below. Computing it twice per segment
 * would mean splitting `MEDIA_ALLOWED_ORIGINS` twice on the hottest path in the
 * product.
 */
interface OriginPolicy {
  /** the request's Origin header, '' when absent */
  origin: string;
  allowAll: boolean;
  /** true when this request may fetch `/p/`, `/s/` or `/k/` */
  permitted: boolean;
}

function originPolicy(request: Request, env: Env): OriginPolicy {
  const allowed = (env.MEDIA_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const allowAll = allowed.includes('*');
  const origin = request.headers.get('origin') || '';

  return {
    origin,
    allowAll,
    permitted: allowAll || (!!origin && isAllowedOrigin(origin, allowed, env)),
  };
}

function corsHeaders(policy: OriginPolicy): Record<string, string> {
  const headers: Record<string, string> = {
    'access-control-allow-headers': 'range, accept, content-type',
    'access-control-allow-methods': 'GET, HEAD, OPTIONS',
    'access-control-expose-headers': 'content-length, content-range, accept-ranges',
    vary: 'origin',
  };

  if (policy.allowAll) headers['access-control-allow-origin'] = '*';
  else if (policy.origin && policy.permitted) {
    headers['access-control-allow-origin'] = policy.origin;
  }

  return headers;
}

/**
 * Content routes — the ones that return film bytes.
 *
 * `/health` is deliberately not in here: it answers probes that have no origin,
 * and locking it would break the liveness check for no protective value.
 */
const CONTENT_ROUTES = new Set(['p', 's', 'k']);

/** Route prefix → the token kind that route accepts. */
const ROUTE_TOKEN_KIND: Record<string, 'man' | 'seg' | 'key'> = {
  p: 'man',
  s: 'seg',
  k: 'key',
};

/**
 * Server-to-server reads.
 *
 * The film page's meta strip (renditions, audio layout, colour space) parses the
 * film's **own** master playlist on the server, where there is no browser and
 * therefore no `Origin`. Next marks exactly those tokens `u: 'server'` — a
 * signed claim minted only by `getDeliverySpecs`, never handed to a browser.
 *
 * Honouring it is deliberately narrower than accepting "no Origin at all": it
 * requires a valid HMAC over the claim, which a download manager cannot forge
 * without the signing secret. These tokens also live 120 s.
 */
async function isServerRead(url: URL, env: Env, route: string): Promise<boolean> {
  const kind = ROUTE_TOKEN_KIND[route];
  if (!kind) return false;
  const claims = await verifyToken(url.searchParams.get('t'), env.MEDIA_SIGNING_SECRET, kind);
  return claims?.u === 'server';
}

// Compiling the dev pattern on every request is wasteful on a hot path, and a
// malformed value must not 500 every segment — a bad pattern simply never
// matches, which fails closed exactly like an origin missing from the list.
const originPatternCache = new Map<string, RegExp | null>();

function devOriginPattern(source: string): RegExp | null {
  const cached = originPatternCache.get(source);
  if (cached !== undefined) return cached;
  let compiled: RegExp | null = null;
  try {
    compiled = new RegExp(source);
  } catch {
    compiled = null;
  }
  originPatternCache.set(source, compiled);
  return compiled;
}

function isAllowedOrigin(origin: string, allowed: string[], env: Env): boolean {
  if (allowed.includes(origin)) return true;
  const pattern = (env.MEDIA_DEV_ORIGIN_PATTERN || '').trim();
  if (!pattern) return false;
  return devOriginPattern(pattern)?.test(origin) ?? false;
}

function plain(message: string, status: number, cors: Record<string, string>): Response {
  return new Response(message, {
    status,
    headers: {
      ...cors,
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function decodeKeyParam(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

interface Route {
  filmId: number;
  jobId: string;
}

/** `/p/636/49/stream_4.m3u8` → { filmId: 636, jobId: '49' } */
function parseRoute(segments: string[]): Route | null {
  const filmId = Number(segments[1]);
  const jobId = segments[2];
  if (!Number.isInteger(filmId) || filmId <= 0) return null;
  if (!jobId) return null;
  return { filmId, jobId };
}

async function servePlaylist(
  request: Request,
  url: URL,
  env: Env,
  cors: Record<string, string>,
  segments: string[],
): Promise<Response> {
  const route = parseRoute(segments);
  if (!route) return plain('bad request', 400, cors);

  const claims = await verifyToken(url.searchParams.get('t'), env.MEDIA_SIGNING_SECRET, 'man');
  if (!claims) return plain('unauthorized', 401, cors);
  if (claims.f !== route.filmId || claims.j !== route.jobId) return plain('forbidden', 403, cors);

  const rawKey = url.searchParams.get('k');
  if (!rawKey) return plain('missing key', 400, cors);
  const key = decodeKeyParam(rawKey);
  if (!key || !isInsideJob(key, route.filmId, route.jobId)) return plain('forbidden', 403, cors);

  const object = await env.MEDIA.get(key);
  if (!object) return plain('media not found', 404, cors);

  const text = await object.text();
  const origin = url.origin;
  const now = Math.floor(Date.now() / 1000);
  const ttl = segmentTtl(env);

  const base: TokenClaims = {
    v: 1,
    s: claims.s,
    k: 'man',
    u: claims.u,
    f: claims.f,
    j: claims.j,
    n: claims.n,
    e: now + ttl,
  };

  const manToken = await signToken(base, env.MEDIA_SIGNING_SECRET);
  const segToken = await signToken(
    { ...base, k: 'seg', e: now + ttl },
    env.MEDIA_SIGNING_SECRET,
  );
  const keyToken =
    env.MEDIA_ENCRYPT === '1' && env.MEDIA_KEY_MASTER
      ? await signToken({ ...base, k: 'key', e: now + ttl }, env.MEDIA_SIGNING_SECRET)
      : null;

  const ctx = { origin, filmId: route.filmId, jobId: route.jobId, manToken, segToken, keyToken };
  const isMpd = /\.mpd$/i.test(key);
  const body = isMpd ? rewriteMpd(text, key, ctx) : rewriteHls(text, key, ctx);

  const headers = new Headers(cors);
  headers.set('content-type', isMpd ? 'application/dash+xml' : 'application/vnd.apple.mpegurl');
  headers.set('cache-control', 'private, no-store, max-age=0');
  headers.set('content-length', String(new TextEncoder().encode(body).length));

  return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
}

async function serveObject(
  request: Request,
  url: URL,
  env: Env,
  cors: Record<string, string>,
  segments: string[],
): Promise<Response> {
  const route = parseRoute(segments);
  if (!route) return plain('bad request', 400, cors);

  const claims = await verifyToken(url.searchParams.get('t'), env.MEDIA_SIGNING_SECRET, 'seg');
  if (!claims) return plain('unauthorized', 401, cors);
  if (claims.f !== route.filmId || claims.j !== route.jobId) return plain('forbidden', 403, cors);

  const rawKey = url.searchParams.get('k');
  if (!rawKey) return plain('missing key', 400, cors);
  const key = decodeKeyParam(rawKey);
  if (!key || !isInsideJob(key, route.filmId, route.jobId)) return plain('forbidden', 403, cors);

  const object = await env.MEDIA.get(key, { range: request.headers });
  if (!object) return plain('media not found', 404, cors);

  const body = 'body' in object ? object.body : null;
  if (!body) return plain('media not found', 404, cors);

  const headers = new Headers(cors);
  headers.set('accept-ranges', 'bytes');
  headers.set('etag', object.httpEtag);
  headers.set('content-type', contentTypeFor(key));
  headers.set('cache-control', 'private, no-store, max-age=0');

  const range = (object as { range?: { offset?: number; length?: number } }).range;
  if (range) {
    const start = range.offset ?? 0;
    const length = range.length ?? object.size;
    headers.set('content-range', `bytes ${start}-${start + length - 1}/${object.size}`);
    headers.set('content-length', String(length));
    return new Response(request.method === 'HEAD' ? null : body, { status: 206, headers });
  }

  headers.set('content-length', String(object.size));
  return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
}

async function serveKey(
  url: URL,
  env: Env,
  cors: Record<string, string>,
  segments: string[],
): Promise<Response> {
  const route = parseRoute(segments);
  if (!route) return plain('bad request', 400, cors);

  // Nothing is encrypted yet, so this route exists but refuses. Phase 30 fills it
  // in: HKDF(MEDIA_KEY_MASTER, film+job) → 16 raw bytes, session-gated.
  if (env.MEDIA_ENCRYPT !== '1') return plain('encryption not enabled', 501, cors);

  const claims = await verifyToken(url.searchParams.get('t'), env.MEDIA_SIGNING_SECRET, 'key');
  if (!claims) return plain('unauthorized', 401, cors);
  if (claims.f !== route.filmId || claims.j !== route.jobId) return plain('forbidden', 403, cors);

  return plain('key derivation ships in phase 30', 501, cors);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const policy = originPolicy(request, env);
    const cors = corsHeaders(policy);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return plain('method not allowed', 405, cors);
    }

    const segments = url.pathname.split('/').filter(Boolean);

    try {
      if (segments.length === 1 && segments[0] === 'health') {
        return new Response(JSON.stringify({ ok: true, worker: 'arthouse-media' }), {
          status: 200,
          headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' },
        });
      }

      // The Origin gate.
      //
      // A browser playing the film is making a CORS fetch, which always carries
      // `Origin`; a download manager pointed at the same URL fetches it itself
      // and carries none. Refusing the second costs real playback nothing (every
      // hop was verified to send it) and turns "paste the URL into IDM" into
      // "write a client that sets a header".
      //
      // Two deliberate exceptions: a request with a non-allowed Origin is refused
      // outright, while a request with *no* Origin is allowed through only for a
      // signed `u: 'server'` token (the film page's metadata read).
      //
      // Stated plainly: this is a speed bump, not a wall. A client that sets an
      // `Origin` passes, which is why only DRM would actually close this and why
      // DRM is out of scope (docs/MEDIA_PROTECTION.md § 9). The token is still
      // the auth boundary — this only narrows who bothers to present one.
      if (CONTENT_ROUTES.has(segments[0]) && !policy.permitted) {
        const serverRead = !policy.origin && (await isServerRead(url, env, segments[0]));
        if (!serverRead) {
          // Logged because it is the rejection that should never happen during
          // legitimate playback: an absent Origin is a non-browser client.
          if (!policy.origin) {
            console.warn('[arthouse-media] blocked a no-origin request', url.pathname);
          }
          return plain('forbidden origin', 403, cors);
        }
      }

      if (segments[0] === 'p') return await servePlaylist(request, url, env, cors, segments);
      if (segments[0] === 's') return await serveObject(request, url, env, cors, segments);
      if (segments[0] === 'k') return await serveKey(url, env, cors, segments);

      return plain('not found', 404, cors);
    } catch (err) {
      console.error(
        '[arthouse-media]',
        err instanceof Error ? `${err.name}: ${err.message}` : String(err),
      );
      return plain('media error', 500, cors);
    }
  },
} satisfies ExportedHandler<Env>;
