/**
 * Delivered-quality specs for a film, read from its own HLS master playlist.
 *
 * The `films.resolution` / `films.audio` columns are catalogue metadata: the
 * transcoder never writes them, so a real upload can serve a 4K HEVC ladder
 * while both columns are NULL. The master playlist is the only truthful source
 * for what a viewer can actually play, so the film page reads it server-side
 * (cached per manifest object key, which is versioned per job and immutable).
 *
 * Failure policy: return null. The page then renders fewer facts. It must never
 * show a quality that was not actually measured.
 */

import { mediaEntryForStoredUrl } from '@/lib/mediaToken';
import { parseMediaRef } from '@/lib/mediaUrl';

export interface DeliveryAudio {
  language: string;
  label: string;
  channels: number | null;
}

export interface DeliverySubtitle {
  language: string;
  label: string;
}

export interface DeliverySpecs {
  /** Distinct rendition heights, tallest first. */
  qualities: number[];
  maxHeight: number;
  /** '4K' | '1440p' | '1080p' | '720p' | '480p' | '<n>p' */
  qualityLabel: string;
  frameRate: number | null;
  /** 'HDR10' | 'HLG' | 'SDR' | null */
  hdr: string | null;
  /** '16:9' | '2.39:1' | … derived from the largest rendition. */
  aspectRatio: string | null;
  /** 'HEVC' | 'VP9' | 'H.264' | 'AV1' */
  videoCodecs: string[];
  audio: DeliveryAudio[];
  subtitles: DeliverySubtitle[];
}

interface Attributes {
  [key: string]: string;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 1800;
const cache = new Map<string, { value: DeliverySpecs | null; expires: number }>();

function parseAttributes(line: string): Attributes {
  const out: Attributes = {};
  const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line)) !== null) {
    const key = match[1];
    const raw = match[2].replace(/^"|"$/g, '').trim();
    out[key] = raw;
  }
  return out;
}

function codecName(codec: string): string | null {
  const c = codec.trim().toLowerCase();
  if (c.startsWith('hvc1') || c.startsWith('hev1')) return 'HEVC';
  if (c.startsWith('vp09') || c.startsWith('vp9')) return 'VP9';
  if (c.startsWith('avc1') || c.startsWith('avc3')) return 'H.264';
  if (c.startsWith('av01')) return 'AV1';
  return null;
}

function qualityLabelFor(height: number): string {
  if (height >= 2160) return '4K';
  if (height >= 1440) return '1440p';
  if (height >= 1080) return '1080p';
  if (height >= 720) return '720p';
  if (height >= 480) return '480p';
  return `${height}p`;
}

function aspectRatioFor(width: number, height: number): string | null {
  if (!width || !height) return null;
  const ratio = width / height;
  const known: { value: number; label: string }[] = [
    { value: 16 / 9, label: '16:9' },
    { value: 4 / 3, label: '4:3' },
    { value: 2.39, label: '2.39:1' },
    { value: 2.35, label: '2.35:1' },
    { value: 2, label: '2:1' },
    { value: 1.85, label: '1.85:1' },
    { value: 1.66, label: '1.66:1' },
    { value: 1.5, label: '3:2' },
  ];
  for (const entry of known) {
    if (Math.abs(ratio - entry.value) < 0.035) return entry.label;
  }
  return `${ratio.toFixed(2)}:1`;
}

/** Pure parser — exported so the QA script can exercise it without a network. */
export function parseMasterPlaylist(text: string): DeliverySpecs | null {
  if (!text || !text.includes('#EXTM3U')) return null;

  const heights = new Set<number>();
  const codecs = new Set<string>();
  const audio: DeliveryAudio[] = [];
  const subtitles: DeliverySubtitle[] = [];
  let frameRate: number | null = null;
  let hdr: string | null = null;
  let widest: { width: number; height: number } | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const attrs = parseAttributes(line.slice('#EXT-X-MEDIA:'.length));
      const type = (attrs.TYPE || '').toUpperCase();
      const language = attrs.LANGUAGE || '';
      const label = attrs.NAME || language || '';
      if (type === 'AUDIO') {
        const channels = attrs.CHANNELS ? Number(attrs.CHANNELS) : null;
        audio.push({
          language,
          label,
          channels: Number.isFinite(channels) ? channels : null,
        });
      } else if (type === 'SUBTITLES') {
        subtitles.push({ language, label: label || language });
      }
      continue;
    }

    if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
    const attrs = parseAttributes(line.slice('#EXT-X-STREAM-INF:'.length));

    if (attrs.RESOLUTION) {
      const [w, h] = attrs.RESOLUTION.split('x').map((v) => Number(v));
      if (Number.isFinite(h) && h > 0) heights.add(h);
      if (Number.isFinite(w) && Number.isFinite(h) && h > 0 && (!widest || h > widest.height)) {
        widest = { width: w, height: h };
      }
    }
    if (attrs['FRAME-RATE']) {
      const fps = Number(attrs['FRAME-RATE']);
      if (Number.isFinite(fps) && (!frameRate || fps > frameRate)) frameRate = fps;
    }
    const range = (attrs['VIDEO-RANGE'] || '').toUpperCase();
    if (range === 'PQ') hdr = 'HDR10';
    else if (range === 'HLG') hdr = 'HLG';
    else if (range === 'SDR' && !hdr) hdr = 'SDR';

    for (const codec of (attrs.CODECS || '').split(',')) {
      const name = codecName(codec);
      if (name) codecs.add(name);
    }
  }

  if (heights.size === 0) return null;
  const qualities = [...heights].sort((a, b) => b - a);
  const maxHeight = qualities[0];

  return {
    qualities,
    maxHeight,
    qualityLabel: qualityLabelFor(maxHeight),
    frameRate,
    hdr,
    aspectRatio: widest ? aspectRatioFor(widest.width, widest.height) : null,
    videoCodecs: [...codecs],
    audio,
    subtitles,
  };
}

/** Strongest audio layout a viewer can pick, e.g. '5.1' / 'Stereo' / 'Mono'. */
export function audioLayoutLabel(channels: number | null | undefined): string | null {
  if (!channels || channels <= 0) return null;
  if (channels >= 8) return '7.1';
  if (channels >= 6) return '5.1';
  if (channels >= 2) return 'Stereo';
  return 'Mono';
}

/** '5.1 · 3 tracks' / 'Stereo' / null — the hero strip's Audio value. */
export function audioSummary(specs: DeliverySpecs | null): string | null {
  if (!specs || specs.audio.length === 0) return null;
  const maxChannels = specs.audio.reduce<number>((max, track) => Math.max(max, track.channels || 0), 0);
  const layout = audioLayoutLabel(maxChannels);
  const tracks = specs.audio.length;
  if (layout && tracks > 1) return `${layout} · ${tracks} tracks`;
  return layout;
}

export async function getDeliverySpecs(
  url: string | null | undefined,
  filmId?: number,
): Promise<DeliverySpecs | null> {
  if (!url || !/\.m3u8(\?|$)/i.test(url)) return null;

  // Cache on the object key, never the URL: once delivery goes through the
  // Worker every minted URL carries a fresh token, so a URL-keyed cache would
  // miss on every single film page. The key is immutable per packaged job.
  const cacheKey = parseMediaRef(url)?.key || url;
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.value;

  // Prefer the Worker entry URL: it is the only readable path once the bucket is
  // private. `mediaEntryForStoredUrl` returns null while `MEDIA_ORIGIN` is unset,
  // which is the pre-cutover bridge back to the stored public object.
  const entryUrl = filmId ? mediaEntryForStoredUrl(url, 'public', 'server') : null;
  const target = entryUrl || url;

  let value: DeliverySpecs | null = null;
  try {
    const response = await fetch(target, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (response.ok) {
      value = parseMasterPlaylist(await response.text());
    }
  } catch {
    value = null;
  }

  cache.set(cacheKey, { value, expires: Date.now() + CACHE_TTL_MS });
  return value;
}
