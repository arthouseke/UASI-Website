// Manifest rewriting.
//
// Every URI a client is allowed to request is rewritten to point back at this
// Worker, with a freshly minted child token. Nothing in the response ever names
// an R2 host, and a playlist copied out of devtools is dead within minutes.

import { basename, dirname, isInsideJob, jobPrefix, joinKey, labelExt } from './keys';

export interface RewriteContext {
  origin: string;
  filmId: number;
  jobId: string;
  /** token for child playlists */
  manToken: string;
  /** token for media objects */
  segToken: string;
  /** token for AES-128 key requests (Phase 30); null while unencrypted */
  keyToken: string | null;
}

/**
 * URL for a single object.
 *
 * The path keeps the ladder's own shape (`…/1080p_hevc/seg_1.mp4`) rather than
 * collapsing to a bare filename: two renditions both contain `seg_1.m4s`, and
 * giving them the same path would make the URL misleading in logs and unsafe
 * for anything that caches on path. The extension is cosmetic (`.m4s` → `.mp4`);
 * `?k=` is authoritative.
 */
function objectUrl(ctx: RewriteContext, key: string, kind: 'man' | 'seg', templated = false): string {
  const encode = (value: string): string => {
    const encoded = encodeURIComponent(value);
    if (!templated) return encoded;
    // Shaka substitutes `$Number%05d$` across the whole URL, so restore the
    // characters percent-encoding would otherwise hide from it.
    return encoded.replace(/%24/g, '$').replace(/%25/g, '%');
  };

  const prefix = `${jobPrefix(ctx.filmId, ctx.jobId)}/`;
  const rel = key.startsWith(prefix) ? key.slice(prefix.length) : basename(key);
  const name = rel.split('/').pop() || 'media';
  const stem = name.replace(/\.[^.]+$/, '');
  const ext = labelExt(key);
  const dir = rel.slice(0, rel.length - name.length);

  const route = kind === 'man' ? 'p' : 's';
  const token = kind === 'man' ? ctx.manToken : ctx.segToken;
  const path = dir
    .split('/')
    .filter(Boolean)
    .map(encode)
    .concat(`${encode(stem)}.${ext}`)
    .join('/');

  return `${ctx.origin}/${route}/${ctx.filmId}/${ctx.jobId}/${path}?k=${encode(key)}&t=${token}`;
}

function replaceUriAttribute(
  line: string,
  baseDir: string,
  ctx: RewriteContext,
  kind: 'man' | 'seg',
): string {
  return line.replace(/URI="([^"]*)"/i, (match, value: string) => {
    const key = joinKey(baseDir, value);
    if (!key || !isInsideJob(key, ctx.filmId, ctx.jobId)) return match;
    return `URI="${objectUrl(ctx, key, kind)}"`;
  });
}

/** `#EXT-X-KEY:METHOD=AES-128,URI="…"` → the Worker's authenticated key endpoint. */
function replaceKeyUri(line: string, ctx: RewriteContext): string {
  if (/METHOD=NONE/i.test(line)) return line;
  if (!ctx.keyToken) return line;
  return line.replace(
    /URI="([^"]*)"/i,
    () => `URI="${ctx.origin}/k/${ctx.filmId}/${ctx.jobId}?t=${ctx.keyToken}"`,
  );
}

export function rewriteHls(text: string, currentKey: string, ctx: RewriteContext): string {
  const baseDir = dirname(currentKey);
  const out: string[] = [];

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed) {
      out.push(line);
      continue;
    }

    // Variant + rendition declarations carry a URI attribute.
    if (
      trimmed.startsWith('#EXT-X-MEDIA') ||
      trimmed.startsWith('#EXT-X-I-FRAME-STREAM-INF')
    ) {
      out.push(replaceUriAttribute(line, baseDir, ctx, 'man'));
      continue;
    }

    // fMP4 initialisation segment.
    if (trimmed.startsWith('#EXT-X-MAP')) {
      out.push(replaceUriAttribute(line, baseDir, ctx, 'seg'));
      continue;
    }

    if (trimmed.startsWith('#EXT-X-KEY')) {
      out.push(replaceKeyUri(line, ctx));
      continue;
    }

    if (trimmed.startsWith('#')) {
      out.push(line);
      continue;
    }

    const key = joinKey(baseDir, trimmed);
    if (!key || !isInsideJob(key, ctx.filmId, ctx.jobId)) {
      // Not one of ours — leave the line exactly as the packager wrote it.
      out.push(line);
      continue;
    }

    out.push(/\.m3u8$/i.test(key) ? objectUrl(ctx, key, 'man') : objectUrl(ctx, key, 'seg'));
  }

  return out.join('\n');
}

export function rewriteMpd(text: string, currentKey: string, ctx: RewriteContext): string {
  const baseDir = dirname(currentKey);

  const rewriteRef = (value: string): string | null => {
    const key = joinKey(baseDir, value);
    if (!key || !isInsideJob(key, ctx.filmId, ctx.jobId)) return null;
    return objectUrl(ctx, key, 'seg', true);
  };

  let out = text.replace(
    /(\b(?:initialization|media|sourceURL))="([^"]*)"/g,
    (match, attribute: string, value: string) => {
      const url = rewriteRef(value);
      return url ? `${attribute}="${url}"` : match;
    },
  );

  out = out.replace(/<BaseURL>([^<]*)<\/BaseURL>/g, (match, value: string) => {
    const url = rewriteRef(String(value).trim());
    return url ? `<BaseURL>${url}</BaseURL>` : match;
  });

  return out;
}
