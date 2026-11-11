// Object-key helpers.
//
// Every delivered object lives under `cmaf/<filmId>/<jobId>/`. The Worker never
// accepts a key it was not given, and never resolves a key outside that prefix —
// so a token for film 636 cannot be redirected at film 287 or at `sources/`.

export function jobPrefix(filmId: number, jobId: string): string {
  return `cmaf/${filmId}/${jobId}`;
}

/** Resolve `rel` against the directory of `baseDir` (both job-relative or absolute). */
export function joinKey(baseDir: string, rel: string): string {
  const clean = rel.split('?')[0].split('#')[0].trim();
  // Absolute URLs are not part of our ladder; leave them to the caller.
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) return '';

  const parts = `${baseDir}/${clean}`.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      out.pop();
      continue;
    }
    out.push(part);
  }
  return out.join('/');
}

/** True only for keys strictly inside this job's directory. */
export function isInsideJob(key: string, filmId: number, jobId: string): boolean {
  if (!key || key.includes('..')) return false;
  return key.startsWith(`${jobPrefix(filmId, jobId)}/`);
}

/**
 * The extension a browser/Shaka is allowed to see.
 *
 * Shaka maps `.m4s` to `video/iso.segment`, which MSE rejects — the same trap the
 * old `/api/media` proxy worked around. Every fMP4 segment is therefore presented
 * as `.mp4`; the real object key travels in `?k=`, so nothing is guessed.
 */
export function labelExt(key: string): string {
  const name = key.split('/').pop() || '';
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'm4s' || ext === 'm4a') return 'mp4';
  if (ext === 'vtt') return 'vtt';
  if (ext === 'm3u8') return 'm3u8';
  if (ext === 'mpd') return 'mpd';
  if (ext === 'ts') return 'ts';
  if (ext === 'aac') return 'aac';
  return 'mp4';
}

export function contentTypeFor(key: string): string {
  const ext = (key.split('.').pop() || '').toLowerCase();
  switch (ext) {
    case 'm3u8':
      return 'application/vnd.apple.mpegurl';
    case 'mpd':
      return 'application/dash+xml';
    case 'vtt':
      return 'text/vtt; charset=utf-8';
    case 'ts':
      return 'video/mp2t';
    case 'aac':
      return 'audio/aac';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    default:
      // fMP4 init + media segments (real `.m4s` and `.mp4` alike).
      return 'video/mp4';
  }
}

export function basename(key: string): string {
  return key.split('/').pop() || 'media';
}

export function dirname(key: string): string {
  return key.split('/').slice(0, -1).join('/');
}
