'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Loader2, AlertTriangle, RotateCcw } from 'lucide-react';
import PlayerControls, { type Chapter } from './PlayerControls';
import PausePanel, { PlayerFilmInfo } from './PausePanel';

type Range = { start: number; end: number };

interface Props {
  src: string;
  poster?: string;
  fit?: 'default' | 'stage';
  info?: PlayerFilmInfo;
  subtitles?: { lang: string; label: string; url: string }[];
  /** Wizard-authored display names, keyed by language, overlaid on the manifest */
  audioLabels?: { key: string; lang: string; kind: string; label: string }[];
  subtitleLabels?: { lang: string; label: string }[];
  chapters?: Chapter[];
  onEnded?: () => void;
  /**
   * Optional playback-observation hook for the Studio measurement pipeline.
   * Reports the monotonic maximum watched seconds (never a client-computed
   * completion % — the server derives completion). `duration` is called with
   * `{ known: false }` until the element reports a finite duration.
   */
  sessionId?: string;
  onPlaybackProgress?: (watchedSeconds: number, duration: { known: boolean; seconds?: number }) => void;
}

import { player as P, font } from '@/lib/tokens';

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const MAX_AUTO_HEIGHT = 1080;

const LANG_LABELS: Record<string, string> = {
  en: 'English', eng: 'English', es: 'Spanish', spa: 'Spanish', fr: 'French', fra: 'French',
  de: 'German', ger: 'German', it: 'Italian', ita: 'Italian', pt: 'Portuguese', por: 'Portuguese',
  ja: 'Japanese', jpn: 'Japanese', ko: 'Korean', kor: 'Korean', sw: 'Swahili', swa: 'Swahili',
};
function langLabel(tag?: string | null): string | null {
  if (!tag) return null;
  return LANG_LABELS[tag.toLowerCase()] || null;
}

const NATIVE_ERRORS: Record<number, string> = {
  1: 'Playback was interrupted.',
  2: 'The video could not be downloaded from the network.',
  3: 'The video could not be decoded.',
  4: 'This video format is not supported by your browser.',
};

/** Shaka Error codes we want to describe in plain language. */
const SHAKA_CODES: Record<number, string> = {
  1000: 'The stream manifest could not be parsed.',
  1001: 'The DASH manifest could not be parsed.',
  1002: 'The HLS manifest could not be parsed.',
  1003: 'The stream server returned an error response.',
  2000: 'No playable variants were found in the stream.',
  2002: 'The duration of the stream is unknown.',
  4000: 'The text tracks could not be parsed.',
  4032: 'No variant met the playback restrictions (quality/frame rate).',
};

function describeError(e: unknown): string {
  // Don't just hand the raw object to console — log its shape too, so the
  // terminal shows something useful instead of "[object Object]".
  console.error('[VideoPlayer] playback error:', e);
  try {
    if (typeof e === 'object' && e !== null) {
      const d = (e as { detail?: unknown }).detail ?? e;
      console.error('[VideoPlayer] error detail:', JSON.stringify(d, (_k, v) => (typeof v === 'bigint' ? String(v) : v), 2).slice(0, 1200));
    }
  } catch { /* ignore serialization failures */ }

  if (typeof e === 'string' && e) return e;

  const d = (e as { detail?: { message?: string; code?: number; data?: unknown[] } })?.detail;
  if (typeof d === 'string' && d) return d;
  if (d?.message) return d.message;

  if (d && d.code != null) {
    // Shaka HttpError / manifest error: data[0] = URI, data[1] = HTTP status.
    const status = Array.isArray(d.data) ? Number(d.data[1]) : NaN;
    if (d.code === 1003 && Number.isFinite(status) && status > 0) {
      return status === 404
        ? 'Stream not found (404) — it may be missing or not public yet.'
        : `Stream failed to load (HTTP ${status}).`;
    }
    const known = SHAKA_CODES[d.code];
    if (known) return known;
    if (Array.isArray(d.data) && d.data.length) {
      const bits = d.data
        .map((x) => (typeof x === 'string' && x !== '[object Object]' ? x : ''))
        .filter(Boolean)
        .join(' · ');
      return bits ? `Shaka Error ${d.code}: ${bits}` : `Shaka Error ${d.code}`;
    }
    return `Shaka Error ${d.code}`;
  }

  if (e instanceof Error && e.message) return e.message;
  try { const s = String(e); if (s && s !== '[object Object]') return s; } catch {}
  return 'The stream could not be loaded.';
}

function parseVtt(text: string): { start: number; end: number; text: string }[] {
  const cues: { start: number; end: number; text: string }[] = [];
  const toSec = (a: string, b: string, c: string, d: string) => Number(a) * 3600 + Number(b) * 60 + Number(c) + Number(d) / 1000;
  let cur: { start: number; end: number; lines: string[] } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const m = line.match(/^(\d{1,2}):(\d{2}):(\d{2})\.(\d{3})\s+-->\s+(\d{1,2}):(\d{2}):(\d{2})\.(\d{3})/);
    if (m) {
      if (cur) cues.push({ start: cur.start, end: cur.end, text: cur.lines.join('\n').trim() });
      cur = { start: toSec(m[1], m[2], m[3], m[4]), end: toSec(m[5], m[6], m[7], m[8]), lines: [] };
    } else if (cur && line && !line.startsWith('WEBVTT') && !line.startsWith('NOTE')) {
      cur.lines.push(line);
    }
  }
  if (cur) cues.push({ start: cur.start, end: cur.end, text: cur.lines.join('\n').trim() });
  return cues.filter(c => c.text);
}

export default function VideoPlayer({ src, poster, fit = 'default', info, subtitles, audioLabels, subtitleLabels, chapters, onEnded, sessionId, onPlaybackProgress }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const shakaRef = useRef<{ destroy: () => Promise<unknown> } | null>(null);
  const loadToken = useRef(0);
  const srcRef = useRef(src);
  const cbRef = useRef({ onEnded });
  const infoRef = useRef(info);
  const subsRef = useRef(subtitles);
  const audioLabelsRef = useRef(audioLabels);
  const subtitleLabelsRef = useRef(subtitleLabels);
  const nativeSubsRef = useRef<Map<string, TextTrack>>(new Map());
  const addSubsDone = useRef(false);
  const hasShakaTextRef = useRef(false);
  const showStatsRef = useRef(false);
  const qualityHeightRef = useRef(-1);
  const downgradedRef = useRef(false);
  // Playback observation for the Studio pipeline: monotonic max watched
  // seconds + last known duration, kept in refs so the timeupdate handler
  // (registered once on mount) never goes stale.
  const obsRef = useRef({ maxWatched: 0, duration: -1, reported: 0, started: false });
  const sessionIdRef = useRef(sessionId);
  const onProgressRef = useRef(onPlaybackProgress);
  useEffect(() => { sessionIdRef.current = sessionId; }, [sessionId]);
  useEffect(() => { onProgressRef.current = onPlaybackProgress; }, [onPlaybackProgress]);
  useEffect(() => { srcRef.current = src; }, [src]);
  useEffect(() => { cbRef.current = { onEnded }; }, [onEnded]);
  useEffect(() => { infoRef.current = info; }, [info]);
  useEffect(() => { subsRef.current = subtitles; }, [subtitles]);
  useEffect(() => { audioLabelsRef.current = audioLabels; }, [audioLabels]);
  useEffect(() => { subtitleLabelsRef.current = subtitleLabels; }, [subtitleLabels]);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [bufferedRanges, setBufferedRanges] = useState<Range[]>([]);
  const [qualities, setQualities] = useState<{ height: number }[]>([]);
  const [qualityHeight, setQualityHeight] = useState(-1);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [retry, setRetry] = useState(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [playedOnce, setPlayedOnce] = useState(false);
  const [pausePanelVisible, setPausePanelVisible] = useState(false);
  const [pausePanelDismissed, setPausePanelDismissed] = useState(false);
  // Details-overlay preference — the Settings drawer can turn it off. Persisted
  // so the choice sticks across sessions (default on).
  const [pauseInfo, setPauseInfo] = useState(true);
  const [textTracks, setTextTracks] = useState<{ key: string; lang: string; label: string; side: boolean }[]>([]);
  const [activeText, setActiveText] = useState<string | null>(null);
  const [audioTracks, setAudioTracks] = useState<{ key: string; lang: string; kind: string; label: string }[]>([]);
  const [activeAudio, setActiveAudio] = useState<string | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [statsText, setStatsText] = useState('');

  useEffect(() => { showStatsRef.current = showStats; }, [showStats]);
  useEffect(() => { qualityHeightRef.current = qualityHeight; }, [qualityHeight]);

  const [pipSupported, setPipSupported] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const initOnce = useRef(false);
  const setContainer = useCallback((el: HTMLDivElement | null) => {
    containerRef.current = el;
    if (el && !initOnce.current) {
      initOnce.current = true;
      setPipSupported(typeof document !== 'undefined' && !!document.pictureInPictureEnabled);
      setFullscreenSupported(typeof document !== 'undefined' && !!document.fullscreenEnabled);
      // Load the details-overlay preference (default on) so the drawer reflects
      // the persisted choice from the start.
      try {
        const stored = localStorage.getItem('ah_pause_info');
        if (stored !== null) setPauseInfo(stored !== '0');
      } catch { /* noop */ }
    }
  }, []);

  const isHls = /\.m3u8(\?.*)?$/i.test(src);

  // Route cross-origin R2 media through the same-origin proxy (avoids CORS on the bucket).
  const toProxyUrl = (u: string): string => {
    try {
      const parsed = new URL(u);
      if (parsed.protocol === 'https:' && parsed.hostname.endsWith('r2.dev')) {
        return `/api/media?u=${encodeURIComponent(u)}`;
      }
    } catch { /* keep original */ }
    return u;
  };

  // ---- load engine (native video vs shaka-player HLS) ----
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    const token = ++loadToken.current;
    // Restore persisted volume (ah_volume) before any playback starts (spec §4).
    try {
      const stored = localStorage.getItem('ah_volume');
      if (stored !== null) {
        const n = Number(stored);
        if (isFinite(n) && n >= 0 && n <= 1) video.volume = n;
      }
    } catch { /* noop */ }
    hasShakaTextRef.current = false;
    downgradedRef.current = false;
    setError(null);
    setPlaying(false);
    setLoaded(false);
    setBuffering(true);
    setCurrentTime(0);
    setDuration(0);
    setQualities([]);
    setQualityHeight(-1);
    setBufferedRanges([]);
    setTextTracks([]);
    setActiveText(null);
    setPausePanelVisible(false);

    const codecOk = (codec?: string | null): boolean => {
      if (!codec) return false;
      // HEVC is the classic false-negative: `hev1.…` may be rejected by
      // isTypeSupported while the browser decodes `hvc1.…` (or vice-versa).
      // Test both box types so a real 4K HEVC rung is listed where it can play.
      const candidates: string[] = [codec];
      const swapped = codec.replace(/^hev1\./, 'hvc1.').replace(/^hvc1\./, 'hev1.');
      if (swapped && swapped !== codec) candidates.push(swapped);
      try {
        for (const c of candidates) {
          if (typeof MediaSource !== 'undefined' && typeof MediaSource.isTypeSupported === 'function') {
            if (MediaSource.isTypeSupported(`video/mp4; codecs="${c}"`)) return true;
          } else {
            const v = videoRef.current;
            if (v && v.canPlayType(`video/mp4; codecs="${c}"`) !== '') return true;
          }
        }
        return false;
      } catch {
        return true;
      }
    };

    const syncQuals = () => {
      const p = shakaRef.current as unknown as {
        getVariantTracks: () => { height: number | null; videoCodec?: string | null; active: boolean }[];
      } | null;
      if (!p) return;
      const tracks = p.getVariantTracks();
      const all = Array.from(new Set(tracks.map(t => t.height).filter((h): h is number => !!h))).sort((a, b) => a - b);
      // 4K stays opt-in: only listed when at least one 2160p variant's codec is decodable.
      const heights = all.filter(h => h < 2160 || tracks.some(t => t.height === h && codecOk(t.videoCodec)));
      setQualities(heights.map(h => ({ height: h })));
      const active = tracks.find(t => t.active);
      setQualityHeight(active?.height && active.height > 0 ? active.height : -1);
    };

    const selectQuality = (h: number | null) => {
      const p = shakaRef.current as unknown as {
        getVariantTracks: () => { height: number | null; bandwidth: number }[];
        selectVariantTrack: (t: unknown, clear: boolean) => void;
        configure: (cfg: unknown) => void;
      } | null;
      if (!p) return;
      try {
        if (h == null) {
          p.configure({ abr: { enabled: true, restrictions: { maxHeight: MAX_AUTO_HEIGHT } } });
          try { localStorage.setItem('ah_quality', 'auto'); } catch { /* noop */ }
        } else {
          const track = p.getVariantTracks().filter(t => t.height === h).sort((a, b) => (a.bandwidth ?? 0) - (b.bandwidth ?? 0))[0];
          if (!track) return;
          p.configure({ abr: { enabled: false, restrictions: { maxHeight: Math.max(h, MAX_AUTO_HEIGHT) } } });
          p.selectVariantTrack(track, true);
          try { localStorage.setItem('ah_quality', String(h)); } catch { /* noop */ }
        }
        syncQuals();
      } catch {
        /* noop */
      }
    };

    const applyQualityPref = () => {
      try {
        const pref = localStorage.getItem('ah_quality');
        if (pref && pref !== 'auto') selectQuality(Number(pref));
      } catch { /* noop */ }
    };

    const subList = function () { return (subsRef.current || []).map(function (s, i) { return { key: 'side:' + i, lang: s.lang, label: s.label, side: true }; }); };

    if (isHls) {
      (async () => {
        try {
          const shaka = (await import('shaka-player')).default as unknown as {
            polyfill?: { installAll?: () => void };
            Player: new () => {
              attach: (m: HTMLVideoElement, c: null) => Promise<void>;
              load: (u: string) => Promise<void>;
              unload: () => Promise<unknown>;
              destroy: () => Promise<unknown>;
              getVariantTracks: () => { height?: number | null; videoCodec?: string | null; active?: boolean; audioCodec?: string; language?: string; audioLanguage?: string; label?: string; audioLabel?: string; channelsCount?: number | null; audioGroupId?: string | null; audioId?: number | null; }[];
              selectVariantTrack: (t: unknown, clear: boolean) => void;
              configure: (cfg: unknown) => void;
              getTextTracks?: () => { language?: string; label?: string }[];
              setTextTrackVisibility?: (on: boolean) => void;
              selectTextLanguage?: (lang: string) => void;
              selectAudioLanguage?: (lang: string) => void;
              addEventListener: (t: string, cb: (e: { detail?: unknown }) => void) => void;
              removeEventListener: (t: string, cb: (e: { detail?: unknown }) => void) => void;
            };
          };
          shaka.polyfill?.installAll?.();

          // Shaka 5.x filters variants via MediaCapabilities.decodingInfo(), which
          // can report supported:false for codecs that actually play (avc1/vp9/aac),
          // dropping every variant -> Shaka Error 4032. Patch decodingInfo so the
          // codecs we ship are always accepted; pass through the real result otherwise.
          try {
            const mc = navigator.mediaCapabilities;
            const origDecodingInfo = mc.decodingInfo.bind(mc);
            mc.decodingInfo = (async (cfg: MediaDecodingConfiguration): Promise<MediaCapabilitiesDecodingInfo> => {
              const real = await origDecodingInfo(cfg).catch(() => null);
              if (real?.supported) return real;
              const codecs = [cfg.video?.contentType, cfg.audio?.contentType].filter(Boolean).join(' ');
              if (/avc1|avc3|vp09|vp8|mp4a|opus/.test(codecs)) {
                return { supported: true, smooth: true, powerEfficient: false, keySystemAccess: null };
              }
              return real || { supported: false, smooth: false, powerEfficient: false, keySystemAccess: null };
            }) as typeof mc.decodingInfo;
          } catch { /* keep original decodingInfo if unavailable */ }

          // MSE pre-flight: test a REAL codec combo we encode with a codecs
          // parameter - modern engines return false for isTypeSupported
          // ('video/mp4') with the bare container, which wrongly blocked real
          // Chrome and iPad Safari.
          const playable = ['avc1.42E01E, mp4a.40.2', 'vp09.00.10.08, mp4a.40.2', 'hev1.1.6.L93.B0, mp4a.40.2']
            .some(function (c) { return typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('video/mp4; codecs="' + c + '"'); });
          if (!playable) {
            // Self-diagnosing: log the browser agent so a report tells us whether
            // this is a real Chrome/Edge (MSE disabled by policy/flag) or an
            // embedded webview faking a Chrome UA (VS Code Simple Browser).
            console.warn('[VideoPlayer] MSE unavailable here', { ua: navigator.userAgent, ms: typeof MediaSource === 'undefined' ? 'undefined' : String(MediaSource.isTypeSupported('video/mp4')) });
            setError("Your browser can't play this stream (no Media Source Extensions). Open a regular Chrome/Edge tab instead of a preview pane.");
            setLoaded(true);
            return;
          }

          const player = new shaka.Player();
          const shakaAny = player as unknown as { addEventListener: (t: string, cb: (...a: never[]) => void) => void };
          if (token !== loadToken.current) { void player.destroy(); return; }
          shakaRef.current = player;
          const net = (player as unknown as {
            getNetworkingEngine?: () => { registerRequestFilter?: (f: (type: unknown, request: { uris: string[] }, context: unknown) => void) => void };
          }).getNetworkingEngine?.();
          if (net?.registerRequestFilter) {
            net.registerRequestFilter((_type, request) => {
              request.uris = request.uris.map(toProxyUrl);
            });
          }
          await player.attach(video, null);
          // Default ABR cap: auto never exceeds 1080p (4K is opt-in).
          let qualityPref = 'auto';
          try { qualityPref = localStorage.getItem('ah_quality') || 'auto'; } catch { /* noop */ }
          const prefHeight = Number(qualityPref);
          player.configure({
            abr: {
              enabled: qualityPref === 'auto',
              restrictions: { maxHeight: qualityPref !== 'auto' && prefHeight >= 2160 ? prefHeight : MAX_AUTO_HEIGHT },
            },
            // NOTE: no manifest.hls override here on purpose. The proxy serves
            // fMP4 segments as .mp4, Shaka maps them to video/mp4 from the
            // extension table, and codecs come from the master CODECS, so 4K
            // VP9/HEVC keep their real signatures. (A pinned avc1 fallback broke
            // 4K; enableAudioGroups / mediaPlaylistMimeType are not valid Shaka
            // 5.2.5 keys and were rejected at configure time.)
          });
          shakaAny.addEventListener('error', (e: never) => {
            if (token !== loadToken.current) return;
            const tracks = player.getVariantTracks();
            const active = tracks.find((t: { active?: boolean }) => t.active);
            const activeHeight = active?.height && active.height > 0 ? active.height : qualityHeightRef.current;
            if (activeHeight >= 2160 && !downgradedRef.current) {
              // 4K selected (explicitly or by ABR) but decode failed — auto-drop to 1080p once.
              downgradedRef.current = true;
              try { localStorage.setItem('ah_quality', 'auto'); } catch { /* noop */ }
              try {
                player.configure({ abr: { enabled: true, restrictions: { maxHeight: MAX_AUTO_HEIGHT } } });
              } catch { /* noop */ }
              setNotice('Playback trouble on 4K — switched to 1080p');
              window.setTimeout(() => { setNotice(null); }, 4000);
              void player.unload()
                .then(() => player.load(src))
                .then(() => {
                  if (token !== loadToken.current) return;
                  setError(null);
                  setLoaded(true);
                  setBuffering(false);
                  syncQuals();
                })
                .catch((loadErr: unknown) => {
                  if (token !== loadToken.current) return;
                  setError(describeError(loadErr));
                  setBuffering(false);
                });
              return;
            }
            setError(describeError(e));
            setBuffering(false);
          });
          shakaAny.addEventListener('adaptation', () => {
            if (token !== loadToken.current) return;
            syncQuals();
          });
        shakaAny.addEventListener('trackschanged', () => {
            if (token !== loadToken.current) return;
            syncQuals();
          });
          await player.load(src);
          if (token !== loadToken.current) { void player.destroy(); return; }
          setDuration(video.duration || 0);
          setLoaded(true);
          setBuffering(false);
          syncQuals();
          applyQualityPref();
                    // Embedded text tracks (Shaka) + sidecar subs (wizard uploads) merged
          // into one selectable list. Wizard labels overlay the manifest names.
          const st = (player.getTextTracks?.() ?? []) as { language?: string; label?: string }[];
          const subOver = subtitleLabelsRef.current || [];
          const embLabel = function (lang: string, fallback: string) {
            const ov = subOver.find(function (o) { return o.lang === lang; });
            return ov && ov.label ? ov.label : fallback;
          };
          const embedded = st.map(function (x) {
            return {
              key: 'shaka:' + (x.language || 'und'),
              lang: x.language || 'und',
              label: embLabel(x.language || 'und', x.label || x.language || 'Subtitles'),
              side: false,
            };
          });
          hasShakaTextRef.current = embedded.length !== 0;
          const sidecar = (subsRef.current || []).map(function (s, i) {
            return { key: 'side:' + i, lang: s.lang, label: s.label, side: true };
          });
          // A user-added file with the same lang+label replaces the embedded copy.
          const sideLangs = new Set<string>();
          for (const sc of sidecar) sideLangs.add(sc.lang + '|' + sc.label);
          setTextTracks([...embedded.filter(function (e) { return !sideLangs.has(e.lang + '|' + e.label); }), ...sidecar]);
          player.setTextTrackVisibility?.(false);
          console.info('[VideoPlayer] ladder ready', {
            variants: (player.getVariantTracks?.() || []).map(function (v) { return { h: v.height, codec: v.videoCodec || '', group: v.audioGroupId || '', lang: v.audioLanguage || v.language || '', ch: v.channelsCount || 0 }; }),
            text: (player.getTextTracks?.() || []).map(function (x) { return x.language || 'und'; }),
          });
          // Audio tracks: keyed by HLS audio group (unique per source track +
          // rendition) so same-language tracks never collapse or share a name.
          try {
            type AudioEntry = { key: string; lang: string; kind: string; label: string };
            const audioOver = audioLabelsRef.current || [];
            const byKey = function (key: string) {
              return audioOver.find(function (o) { return o.key === key; });
            };
            const defaultLabel = function (lang: string, kind: string) {
              const name = langLabel(lang) || (lang === 'zxx' || lang === 'mul' || lang === 'mis' ? 'Audio' : lang || 'Audio');
              return name + (kind === '5' ? ' \u00b7 5.1' : ' \u00b7 Stereo');
            };
            const rows: { group: string; lang: string; kind: string }[] = [];
            for (const v of player.getVariantTracks()) {
              if (!v.audioCodec) continue;
              const group = v.audioGroupId || '';
              if (!group) continue;
              const lang = v.language || v.audioLanguage || '';
              const kind = 5 < (v.channelsCount || 0) ? '5' : '2';
              if (!rows.some(function (r) { return r.group === group; })) rows.push({ group, lang, kind });
            }
            if (rows.length === 0) {
              const seen = new Set<string>();
              for (const v of player.getVariantTracks()) {
                if (!v.audioCodec) continue;
                const lang = v.language || v.audioLanguage || '';
                const kind = 5 < (v.channelsCount || 0) ? '5' : '2';
                const key = lang + '|' + kind;
                if (seen.has(key) || !lang) continue;
                seen.add(key);
                rows.push({ group: '', lang, kind });
              }
            }
            const unique: AudioEntry[] = rows.map(function (r) {
              const key = r.group || (r.lang + '|' + r.kind);
              const label = byKey(key)?.label || defaultLabel(r.lang, r.kind);
              return { key: r.group || (r.lang + '|' + r.kind), lang: r.lang, kind: r.kind, label };
            });
            if (1 < unique.length) setAudioTracks(unique);
          } catch { /* noop */ }
        } catch (e) {
          if (token !== loadToken.current) return;
          setError(describeError(e));
          setBuffering(false);
        }
      })();
    } else {
      video.src = src;
      video.load();
      setTextTracks(subList());
    }

    return () => {
      loadToken.current += 1;
      const p = shakaRef.current;
      if (p) { void p.destroy(); }
      shakaRef.current = null;
      if (video) {
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [src, retry, isHls]);

  // ---- sidecar subtitle VTT -> native TextTracks (mount once per source kind) ----
  useEffect(() => {
    const v = videoRef.current;
    if (!v || addSubsDone.current) return;
    if (subtitles && subtitles.length === 0) return;
    addSubsDone.current = true;
        for (const [i, s] of (subtitles ?? []).entries()) {
      const key = 'side:' + i;
      const existing = nativeSubsRef.current.get(key);
      if (existing) continue;
      const tt = v.addTextTrack('subtitles', s.label, s.lang);
      tt.mode = 'disabled';
      nativeSubsRef.current.set(key, tt);
      fetch(toProxyUrl(s.url))
        .then(function (r) { if (!r.ok) { throw new Error('sub fetch failed'); } return r.text(); })
        .then(function (text) {
          if (typeof VTTCue === 'undefined') return;
          const target = nativeSubsRef.current.get(key);
          if (!target) return;
          for (const cue of parseVtt(text)) target.addCue(new VTTCue(cue.start, cue.end, cue.text));
        })
        .catch(function () { /* noop */ });
    }
  }, [subtitles, isHls]);

  // ---- native/video element events (mount once) ----
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const live = () => !!srcRef.current;

    const buildStats = () => {
      const v = videoRef.current;
      if (!v) return '';
      const hl = /\.m3u8/.test(srcRef.current);
      const parts: string[] = [];
      const resid = qualityHeightRef.current;
      if (hl && resid > 0) {
        parts.push(`${resid}p`);
      } else if (v.videoWidth > 0 && v.videoHeight > 0) {
        parts.push(`${v.videoWidth}×${v.videoHeight}`);
      }
      if (hl) {
        const bw = (shakaRef.current as unknown as { getStats?: () => { streamBandwidth?: number } })?.getStats?.().streamBandwidth ?? 0;
        if (bw > 0) parts.push(`${(bw / 1048576).toFixed(1)} Mbps`);
      }
      const q = (v as unknown as { getVideoPlaybackQuality?: () => { droppedVideoFrames?: number } }).getVideoPlaybackQuality?.();
      const dropped = q?.droppedVideoFrames ?? 0;
      parts.push(`${dropped} dropped`);
      return parts.join(' · ');
    };

    const onTime = () => {
      if (!live()) return;
      setCurrentTime(video.currentTime);
      if (showStatsRef.current) setStatsText(buildStats());
      // Playback observation (if a callback is wired): track monotonic max
      // watched seconds, update duration when known, and report on a throttle
      // (and immediately on 'ended').
      const cb = onProgressRef.current;
      if (cb && video.currentTime > 0) {
        obsRef.current.started = true;
        if (video.currentTime > obsRef.current.maxWatched) obsRef.current.maxWatched = video.currentTime;
        if (isFinite(video.duration) && video.duration > 0) obsRef.current.duration = video.duration;
        const durKnown = obsRef.current.duration > 0;
        const durSec = durKnown ? obsRef.current.duration : undefined;
        const now = Date.now();
        if (now - obsRef.current.reported >= 5000 || obsRef.current.maxWatched <= 0.5) {
          obsRef.current.reported = now;
          cb(obsRef.current.maxWatched, { known: durKnown, seconds: durSec });
        }
      }
    };
    const onDur = () => {
      if (!live()) return;
      if (isFinite(video.duration)) setDuration(video.duration);
      if (isFinite(video.duration) && video.duration > 0) {
        obsRef.current.duration = video.duration;
        const cb = onProgressRef.current;
        if (cb && obsRef.current.maxWatched > 0) {
          cb(obsRef.current.maxWatched, { known: true, seconds: video.duration });
        }
      }
    };
    const onProgress = () => {
      if (!live()) return;
      const b = video.buffered;
      const ranges: Range[] = [];
      for (let i = 0; i < b.length; i++) ranges.push({ start: b.start(i), end: b.end(i) });
      setBufferedRanges(ranges);
    };
    const onWaiting = () => { if (live()) setBuffering(true); };
    const onCanPlay = () => {
      if (!live()) return;
      setBuffering(false);
      setLoaded(true);
      setPlaying(!video.paused);
      if (isFinite(video.duration)) setDuration(video.duration);
    };
    const onPlaying = () => { if (live()) { setBuffering(false); setPlaying(true); } };
    const onPlay = () => { if (live()) { setPlaying(true); setPlayedOnce(true); setPausePanelVisible(false); setPausePanelDismissed(false); setChromeVisible(true); } };
    const onPause = () => {
      if (!live()) return;
      setPlaying(false);
      setChromeVisible(true);
      // Flush observation on pause so a creator who pauses at/after the 30%
      // threshold is counted even if they close the tab without 'ended'.
      const cb = onProgressRef.current;
      if (cb && obsRef.current.maxWatched > 0) {
        cb(obsRef.current.maxWatched, { known: obsRef.current.duration > 0, seconds: obsRef.current.duration > 0 ? obsRef.current.duration : undefined });
      }
    };
    const onEnded = () => {
      if (!live()) return;
      setPlaying(false);
      setPausePanelVisible(false);
      setChromeVisible(true);
      // Final observation: watched to the end is a 100% completion.
      const cb = onProgressRef.current;
      if (cb) {
        obsRef.current.started = true;
        obsRef.current.maxWatched = Math.max(obsRef.current.maxWatched, video.duration || obsRef.current.maxWatched);
        obsRef.current.duration = isFinite(video.duration) && video.duration > 0 ? video.duration : obsRef.current.duration;
        cb(obsRef.current.maxWatched, { known: obsRef.current.duration > 0, seconds: obsRef.current.duration > 0 ? obsRef.current.duration : undefined });
      }
      cbRef.current.onEnded?.();
    };
    const onVol = () => { if (live()) { setVolume(video.volume); setMuted(video.muted); try { localStorage.setItem('ah_volume', String(video.volume)); } catch { /* noop */ } } };
    const onRateChange = () => { if (live()) setRate(video.playbackRate); };
    const onErr = () => {
      if (!live()) return;
      const code = video.error?.code ?? 4;
      setError(NATIVE_ERRORS[code] ?? NATIVE_ERRORS[4]);
      setBuffering(false);
    };
    const onPipEnter = () => setPip(true);
    const onPipLeave = () => setPip(false);

    video.addEventListener('timeupdate', onTime);
    video.addEventListener('durationchange', onDur);
    video.addEventListener('loadedmetadata', onDur);
    video.addEventListener('progress', onProgress);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    video.addEventListener('volumechange', onVol);
    video.addEventListener('ratechange', onRateChange);
    video.addEventListener('error', onErr);
    video.addEventListener('enterpictureinpicture', onPipEnter);
    video.addEventListener('leavepictureinpicture', onPipLeave);

    return () => {
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('durationchange', onDur);
      video.removeEventListener('loadedmetadata', onDur);
      video.removeEventListener('progress', onProgress);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('volumechange', onVol);
      video.removeEventListener('ratechange', onRateChange);
      video.removeEventListener('error', onErr);
      video.removeEventListener('enterpictureinpicture', onPipEnter);
      video.removeEventListener('leavepictureinpicture', onPipLeave);
    };
  }, []);

  // ---- fullscreen change ----
  useEffect(() => {
    const onFS = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFS);
    return () => document.removeEventListener('fullscreenchange', onFS);
  }, []);

  // ---- auto-hide chrome ----
  useEffect(() => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    if (playing && !buffering && !error) {
      hideTimer.current = setTimeout(() => setChromeVisible(false), 2600);
    }
    return () => {
      if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    };
  }, [playing, buffering, error]);

  // ---- pause info panel (deliberate ~2s delay so it appears for an actual stop, not a momentary interruption; spec §9) ----
  useEffect(() => {
    if (playing || !loaded || !playedOnce || error || !info) return;
    const t = setTimeout(() => setPausePanelVisible(true), 2000);
    return () => clearTimeout(t);
  }, [playing, loaded, playedOnce, info, error]);

  // ---- controller actions ----
  const playPause = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { void v.play().catch(() => { /* noop */ }); } else { v.pause(); }
  }, []);
  const seek = useCallback((t: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = clamp(t, 0, duration || t);
    setCurrentTime(v.currentTime);
  }, [duration]);
  const skip = useCallback((d: number) => seek((videoRef.current?.currentTime || 0) + d), [seek]);
  const setVol = useCallback((v: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = clamp(v, 0, 1);
    if (el.volume > 0) el.muted = false;
  }, []);
  const toggleMute = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
  }, []);
  const applyRate = useCallback((r: number) => {
    if (videoRef.current) videoRef.current.playbackRate = r;
  }, []);
  const toggleFS = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await containerRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch { /* noop */ }
  }, []);
  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch { /* noop */ }
  }, []);
  
  const selectQuality = useCallback(function (h: number | null) {
    try {
      const ply = shakaRef.current as unknown as {
        configure?: { (c: object): void };
        getVariantTracks?: { (): Array<{ 
          height?: number | null; 
          videoCodec?: string | null;
          audioId?: number | null;
          active?: boolean;
        }> };
        selectVariantTrack?: { (t: unknown, clear: boolean): void };
      } | null;
      
      // Guard: no player instance
      if (!ply) { 
        console.warn('[Player] no shaka instance for quality change'); 
        return; 
      }
      
      // Auto mode
      if (h === null) {
        localStorage.setItem('ah_quality', 'auto');
        ply.configure?.({ abr: { enabled: true } });
        setQualityHeight(-1);
        return;
      }
      
      const variants = ply.getVariantTracks?.() || [];
      const active = variants.find(v => v.active);
      
      const probe = function (codec?: string | null) {
        try { 
          return typeof codec === 'string' && typeof MediaSource !== 'undefined' 
            ? MediaSource.isTypeSupported(`video/mp4; codecs="${codec}"`) 
            : false; 
        } catch { return false; }
      };
      
      // Pool of decodable variants at target height
      const pool = variants.filter(t => t.height === h && probe(t.videoCodec));
      
      // Preserve active audio: prefer variant with same audioId, else first decodable
      const variant = pool.find(t => t.audioId === active?.audioId) || pool[0];
      
      if (!variant) { 
        setNotice(`No decodable ${h}p rung in this browser.`); 
        return; 
      }
      
      console.info('[Player] quality switch', { 
        from: active?.height, 
        to: h, 
        audioId: active?.audioId, 
        preserved: variant.audioId === active?.audioId 
      });
      
      localStorage.setItem('ah_quality', String(h));
      ply.configure?.({ abr: { enabled: false } });
      ply.selectVariantTrack?.(variant, true);
      setQualityHeight(h);
    } catch (e) {
      console.error('[Player] selectQuality error', e);
    }
  }, []);

  const selectSubtitle = useCallback(function (sel: string | null) {
    try {
      const entry = textTracks.find(function (tx) { return tx.key === sel; });
      const isSide = !!entry && entry.side;
      const p = shakaRef.current as unknown as {
      setTextTrackVisibility?: { (on: boolean): void };
      selectTextLanguage?: { (lang: string): void };
    } | null;
      console.info('[Player] subtitle toggle', { sel: sel, isSide: isSide, hasShaka: hasShakaTextRef.current, hasMethod: typeof p?.setTextTrackVisibility === 'function' });
    if (isSide) {
      if (hasShakaTextRef.current && p?.setTextTrackVisibility) p.setTextTrackVisibility(false);
      nativeSubsRef.current.forEach(function (tt, key) { tt.mode = key === sel ? 'showing' : 'disabled'; });
    } else if (hasShakaTextRef.current && p?.setTextTrackVisibility) {
      if (sel) { p.setTextTrackVisibility(true); p.selectTextLanguage?.(entry?.lang ?? sel); }
      else { p.setTextTrackVisibility(false); }
      nativeSubsRef.current.forEach(function (tt) { tt.mode = 'disabled'; });
    } else {
      nativeSubsRef.current.forEach(function (tt, key) { tt.mode = key === sel ? 'showing' : 'disabled'; });
    }
      setActiveText(sel);
    } catch (e) {
      console.error('[Player] selectSubtitle error', e);
    }
  }, [textTracks]);

  const selectAudio = useCallback(function (sel: string | null) {
    try {
    if (!sel) { setActiveAudio(null); return; }
    const p = shakaRef.current as unknown as {
      getVariantTracks?: { (): Array<{ active?: boolean; videoId?: number | null; audioGroupId?: string | null; language?: string; audioLanguage?: string; channelsCount?: number | null }> };
      selectVariantTrack?: { (t: unknown, clear: boolean): void };
      getAudioTracks?: { (): { language?: string; channelsCount?: number | null }[] };
      selectAudioTrack?: { (t: unknown): void };
      selectAudioLanguage?: { (lang: string): void };
    } | null;
    if (!p) { console.warn('[Player] no shaka for audio'); return; }
    const variants = p.getVariantTracks?.() || [];
      console.info('[Player] audio key', sel, { tracks: (p.getAudioTracks?.() || []).map(function (a) { return a.language + '/' + (a.channelsCount || 0); }), hasAudioTrack: typeof p.selectAudioTrack === 'function', hasVariant: typeof p.selectVariantTrack === 'function' });
    const active = variants.find(function (v) { return v.active; });
    const groupVariant = variants.find(function (v) {
      return !!v.audioGroupId && v.audioGroupId === sel && v.videoId === (active?.videoId ?? -1);
    }) || variants.find(function (v) { return !!v.audioGroupId && v.audioGroupId === sel; });
    if (groupVariant) { p.selectVariantTrack?.(groupVariant, false); setActiveAudio(sel); return; }
    const parts2 = sel.split('|');
    const lang0 = parts2[0] || '';
    const kind2 = parts2[1] || '2';
    const sw = variants.find(function (v) {
      return (v.language || v.audioLanguage || '') + '|' + (6 <= (v.channelsCount || 0) ? '5' : '2') === sel
        && v.videoId === (active?.videoId ?? -1);
    }) || variants.find(function (v) {
      return (v.language || v.audioLanguage || '') + '|' + (6 <= (v.channelsCount || 0) ? '5' : '2') === sel;
    });
    if (sw) { p.selectVariantTrack?.(sw, false); setActiveAudio(sel); return; }
    const tag = (p.getAudioTracks?.() || []).find(function (a) {
      return a.language === lang0 && (kind2 === '5') === (5 < (a.channelsCount || 0));
    });
    if (tag) { p.selectAudioTrack?.(tag); setActiveAudio(sel); return; }
    if (sel) { p.selectAudioLanguage?.(lang0); setActiveAudio(sel); return; }
    } catch (e) {
      console.error('[Player] selectAudio error', e);
    }
  }, []);  const toggleStats = useCallback(() => {
    setShowStats(s => !s);
  }, []);

  const dismissPausePanel = useCallback(() => {
    setPausePanelDismissed(true);
    setPausePanelVisible(false);
  }, []);

  const toggleInfo = useCallback(() => {
    setPauseInfo(prev => {
      const next = !prev;
      try { localStorage.setItem('ah_pause_info', next ? '1' : '0'); } catch { /* noop */ }
      setPausePanelVisible(false);
      setPausePanelDismissed(false);
      return next;
    });
  }, []);

  // ---- keyboard shortcuts ----
  type KeyHandlers = {
    playPause: () => void;
    skip: (d: number) => void;
    setVol: (v: number) => void;
    toggleMute: () => void;
    toggleFS: () => void;
    seekPct: (p: number) => void;
    toggleStats: () => void;
  };
  const handlersRef = useRef<KeyHandlers>({
    playPause: () => {},
    skip: () => {},
    setVol: () => {},
    toggleMute: () => {},
    toggleFS: () => {},
    seekPct: () => {},
    toggleStats: () => {},
  });
  useEffect(() => {
    handlersRef.current = {
      playPause, skip, setVol: (v) => setVol(v), toggleMute, toggleFS, seekPct: (p) => seek(p * (duration || 0)),
      toggleStats,
    };
  }, [duration, playPause, skip, seek, setVol, toggleMute, toggleFS, toggleStats]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const h = handlersRef.current;
      switch (e.key) {
        case ' ': case 'k':
          e.preventDefault(); h.playPause(); break;
        case 'j':
          e.preventDefault(); h.skip(-10); break;
        case 'l':
          e.preventDefault(); h.skip(10); break;
        case 'ArrowLeft':
          e.preventDefault(); h.skip(-5); break;
        case 'ArrowRight':
          e.preventDefault(); h.skip(5); break;
        case 'ArrowUp':
          e.preventDefault(); h.setVol((videoRef.current?.volume ?? 0.5) + 0.1); break;
        case 'ArrowDown':
          e.preventDefault(); h.setVol((videoRef.current?.volume ?? 0.5) - 0.1); break;
        case 'm':
          e.preventDefault(); h.toggleMute(); break;
        case 'n':
          e.preventDefault(); h.toggleStats(); break;
        case 'f':
          e.preventDefault(); h.toggleFS(); break;
        default:
          if (/^[0-9]$/.test(e.key)) { e.preventDefault(); h.seekPct(Number(e.key) / 10); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- auto-hide poke ----
  const poke = () => {
    setChromeVisible(true);
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    if (!error && playing && !buffering) {
      hideTimer.current = setTimeout(() => setChromeVisible(false), 2600);
    }
  };

  const pct = duration > 0 ? clamp(currentTime / duration, 0, 1) : 0;
  const showChrome = chromeVisible && !error && loaded;
  const showSpinner = buffering && !error;
  const showPlayBtn = !playing && !error && loaded;
  const showPanel = pauseInfo && pausePanelVisible && !pausePanelDismissed && !error && loaded && playedOnce && !!info;

  const wrapperStyle: React.CSSProperties = fullscreen
    ? { position: 'relative', width: '100%', height: '100%', background: '#000', overflow: 'hidden',  cursor: playing ? 'none' : 'default' }
    : fit === 'stage'
      ? { position: 'relative', width: '100%', height: '100%', background: '#000', overflow: 'hidden',  cursor: playing ? 'none' : 'default' }
      : { position: 'relative', width: '100%', aspectRatio: '16 / 9', maxHeight: '85vh', background: '#000', overflow: 'hidden', margin: '0 auto',  cursor: playing ? 'none' : 'default' };

  return (
    <div
      ref={setContainer}
      tabIndex={0}
      style={wrapperStyle}
      onClick={() => { if (!error) playPause(); }}
      onPointerMove={poke}
      onPointerDown={poke}
      onDoubleClick={(e) => { e.preventDefault(); toggleFS(); }}
    >
      <video
        ref={videoRef}
        poster={poster}
        playsInline
        preload="metadata"
        onContextMenu={(e) => e.preventDefault()}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#000', pointerEvents: 'none' }}
      />

      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', boxShadow: 'inset 0 0 160px rgba(0,0,0,0.55)' }} />

      {notice && (
        <div style={{
          position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: 5,
          background: 'rgba(0,0,0,0.78)', color: P.iconActive, padding: '8px 14px', borderRadius: 8,
          fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, letterSpacing: '0.02em',
          border: '1px solid rgba(237,230,214,0.12)',
        }}>
          {notice}
        </div>
      )}

      {showPanel && <PausePanel info={info} visible onDismiss={dismissPausePanel} />}

      {showSpinner && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <Loader2 size={40} className="ah-spin" style={{ animation: 'ah-spin 0.9s linear infinite', color: P.iconActive, opacity: 0.9 }} />
        </div>
      )}

      {showPlayBtn && (
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 10 }}>
          <button
            aria-label="Play"
            onClick={(e) => { e.stopPropagation(); playPause(); }}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              padding: 12, opacity: 0.9, transition: 'opacity 0.15s',
            }}
          >
            <Play size={40} fill={P.centerPlay} color={P.centerPlay} style={{ marginLeft: 3 }} />
          </button>
        </div>
      )}

      {error ? (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'rgba(0,0,0,0.82)' }}>
          <AlertTriangle size={26} color={P.playhead} />
          <div style={{ fontSize: 13, color: P.iconActive, fontFamily: "'Hanken Grotesk', sans-serif", textAlign: 'center', maxWidth: 380 }}>{error}</div>
          <button
            onClick={() => { setError(null); setRetry(r => r + 1); }}
            style={{
              marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, background: P.playhead, color: P.menuBg, border: 'none',
              padding: '9px 18px', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, fontWeight: 600, letterSpacing: '0.05em',
            }}
          >
            <RotateCcw size={13} /> Retry
          </button>
        </div>
      ) : (
        <>
          {showChrome && (
            <div
              className="ah-chrome-rise"
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute', left: 0, right: 0, bottom: 0,
                background: 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.2) 55%, transparent 100%)',
                padding: '64px 8px 6px',
              }}
            >
              <PlayerControls
                playing={playing}
                buffering={buffering}
                currentTime={currentTime}
                duration={duration}
                buffered={bufferedRanges}
                volume={muted ? 0 : volume}
                muted={muted}
                rate={rate}
                fullscreen={fullscreen}
                fullscreenSupported={fullscreenSupported}
                pipSupported={pipSupported}
                pip={pip}
                qualities={qualities}
                qualityHeight={qualityHeight}
                chapters={chapters}
                subtitles={textTracks}
                activeSubtitle={activeText}
                statsOn={showStats}
                onPlayPause={playPause}
                onSeek={seek}
                onSkip={skip}
                onVolume={setVol}
                onToggleMute={toggleMute}
                onRate={applyRate}
                onToggleFullscreen={toggleFS}
                onTogglePip={togglePip}
                onQuality={selectQuality}
                onSubtitle={selectSubtitle}
                audioTracks={audioTracks}
                activeAudio={activeAudio}
                onAudio={selectAudio}
                onToggleStats={toggleStats}
                infoOn={pauseInfo}
                onToggleInfo={toggleInfo}
              />
            </div>
          )}

          {showStats && (
            <div style={{
              position: 'absolute', bottom: showChrome ? 46 : 14, right: 14, pointerEvents: 'none',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 10, letterSpacing: '0.05em',
              color: 'rgba(237,230,214,0.65)', background: 'rgba(0,0,0,0.45)', border: '1px solid rgba(237,230,214,0.08)',
              padding: '4px 9px', borderRadius: 8, whiteSpace: 'nowrap',
            }}>
              {statsText || '—'}
            </div>
          )}
        </>
      )}
    </div>
  );
}