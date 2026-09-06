import { NextRequest } from 'next/server';

const ALLOWED_HOST = (() => {
  try {
    return new URL(process.env.R2_PUBLIC_URL || '').hostname;
  } catch {
    return '';
  }
})();

function proxifyUrl(abs: URL): string {
  if (abs.protocol === 'https:' && abs.hostname.endsWith('r2.dev')) {
    const name = abs.pathname.split('/').pop() || 'media';
    // Keep a shaka-recognizable extension in the rewritten path so the HLS/DASH
    // parser can detect the container: playlists/dash/vtt keep their real
    // extension, while fMP4 segments (.m4s / init.mp4) are presented as .mp4
    // (shaka maps .m4s -> video/iso.segment, which MSE rejects).
    const ext = name.includes('.') ? name.split('.').pop()! : 'mp4';
    const safe = /^(m3u8|mpd|vtt|mp4)$/.test(ext) ? ext : 'mp4';
    return `/api/media/f.${safe}?u=${encodeURIComponent(abs.toString())}`;
  }
  return abs.toString();
}

function rewritePlaylist(text: string, base: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (line.startsWith('#') && /URI\s*=\s*["']/i.test(line)) {
        return line.replace(/URI\s*=\s*(["'])([^"']*)\1/i, (_m, quote: string, val: string) => {
          try {
            return `URI=${quote}${proxifyUrl(new URL(val, base))}${quote}`;
          } catch {
            return _m;
          }
        });
      }
      const trimmed = line.trim();
      if (trimmed && !line.startsWith('#')) {
        try {
          return proxifyUrl(new URL(trimmed, base));
        } catch {
          return line;
        }
      }
      return line;
    })
    .join('\n');
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get('u');
  if (!url) return new Response('missing url', { status: 400 });

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return new Response('bad url', { status: 400 });
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== ALLOWED_HOST) {
    return new Response('forbidden', { status: 403 });
  }

  const headers: HeadersInit = {};
  const range = request.headers.get('range');
  if (range) headers['Range'] = range;

  try {
    const upstream = await fetch(url, { headers, cache: 'no-store' });

    // R2 (and many object stores) return a missing object as an HTML error
    // page, not a manifest. Passing that through to Shaka/native video just
    // produces a cryptic parser error, so fail cleanly instead — callers can
    // then surface a real message ("stream not found") instead of "[object
    // Object]".
    if (upstream.status < 200 || upstream.status >= 300) {
      return new Response(
        upstream.status === 404
          ? 'media not found (the stream is missing or not public)'
          : `upstream error ${upstream.status}`,
        {
          status: upstream.status,
          headers: {
            'cache-control': 'no-store',
            'access-control-allow-origin': '*',
            'content-type': 'text/plain; charset=utf-8',
          },
        },
      );
    }

    const resHeaders = new Headers();
    for (const key of ['content-range', 'accept-ranges', 'last-modified', 'etag']) {
      const val = upstream.headers.get(key);
      if (val) resHeaders.set(key, val);
    }
    resHeaders.set('cache-control', 'public, max-age=3600');
    resHeaders.set('access-control-allow-origin', '*');
    resHeaders.set('access-control-expose-headers', 'Content-Length, Content-Range, Accept-Ranges');

    const ct = upstream.headers.get('content-type') || '';

    // HLS playlists are text with relative URIs that must point back through the proxy.
    if (!range && /mpegurl/i.test(ct) && upstream.status === 200) {
      const text = await upstream.text();
      const rewritten = rewritePlaylist(text, url);
      resHeaders.set('content-type', ct);
      const buf = Buffer.from(rewritten, 'utf8');
      resHeaders.set('content-length', String(buf.length));
      return new Response(buf, { status: 200, headers: resHeaders });
    }

    // Binary passthrough (segments, init.mp4, VTT, etc.), streaming with range support.
    if (ct) resHeaders.set('content-type', ct);
    const cl = upstream.headers.get('content-length');
    if (cl) resHeaders.set('content-length', cl);
    return new Response(upstream.body, { status: upstream.status, headers: resHeaders });
  } catch {
    return new Response('proxy error', { status: 502 });
  }
}
