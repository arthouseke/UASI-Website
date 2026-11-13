import { useEffect, useRef, useState, useCallback } from 'react';
import type shaka from 'shaka-player';

type Range = { start: number; end: number };
type Quality = { height: number };
type TextTrack = { key: string; lang: string; label: string; side: boolean };
type AudioTrack = { key: string; lang: string; kind: string; label: string };

/**
 * A single read of everything the "Video stats" panel shows. Built on demand
 * (never in state) so an open panel costs one poll per second instead of a
 * re-render per media event.
 */
export interface PlayerDiagnostics {
  resolution: { width: number; height: number };
  /** Height of the variant actually playing (0 = unknown). */
  activeHeight: number;
  /** User-pinned rung, or null when ABR is driving. */
  pinnedHeight: number | null;
  videoCodec: string;
  audioCodec: string;
  frameRate: number;
  /** Active variant bitrate (bits/s). */
  bandwidth: number;
  /** ABR's estimate of the connection (bits/s). */
  estimatedBandwidth: number;
  /** Seconds of media buffered ahead of the playhead. */
  bufferHealth: number;
  bufferedRanges: Range[];
  droppedFrames: number;
  totalFrames: number;
  decodedFrames: number;
  audioLabel: string;
  audioLang: string;
  audioChannels: number;
  subtitleLabel: string | null;
  /** Colour primaries of the playing variant (`srgb` | `rec2020` | `p3`), if declared. */
  colorGamut: string | null;
  /** Transfer function of the playing variant (`PQ` | `HLG` | `SDR`), if declared. */
  hdr: string | null;
  duration: number;
  currentTime: number;
  readyState: number;
  rate: number;
  volume: number;
  muted: boolean;
}

export interface UseShakaPlayerOptions {
  src: string;
  subtitles?: { lang: string; label: string; url: string }[];
  /** Wizard-authored audio names, overlaid on the manifest by `lang` + `kind`. */
  audioLabels?: { key?: string; lang: string; kind: string; label: string }[];
  /** Wizard-authored subtitle names, overlaid on the manifest by `lang`. */
  subtitleLabels?: { lang: string; label: string }[];
  onEnded?: () => void;
  onPlaybackProgress?: (watchedSeconds: number, duration: { known: boolean; seconds?: number }) => void;
  /**
   * Resume position in seconds — applied once, on the first `canplay` of a
   * given `src`. The watch page passes the member's stored
   * `watch_history.position_seconds`; the caller is responsible for the
   * "finished films start over" guard, the player only seeks.
   */
  startAt?: number;
  /**
   * The stage element Shaka should draw captions into. Registering it switches
   * the text renderer from the browser's native cue box (`video::cue`, whose
   * position cannot be moved) to Shaka's own DOM overlay, which is what makes
   * the viewer's position control real. It must be the stage, not the player
   * shell: the shell is a flex row that also contains the chapters column.
   */
  stageRef?: React.RefObject<HTMLDivElement | null>;
}

export interface UseShakaPlayerState {
  playing: boolean;
  buffering: boolean;
  error: string | null;
  notice: string | null;
  loaded: boolean;
  currentTime: number;
  duration: number;
  bufferedRanges: Range[];
  volume: number;
  muted: boolean;
  rate: number;
  fullscreen: boolean;
  pip: boolean;
  qualities: Quality[];
  qualityHeight: number;
  textTracks: TextTrack[];
  activeText: string | null;
  audioTracks: AudioTrack[];
  activeAudio: string | null;
  pipSupported: boolean;
  fullscreenSupported: boolean;
}

export interface UseShakaPlayerActions {
  playPause: () => void;
  seek: (t: number) => void;
  skip: (d: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  setRate: (r: number) => void;
  toggleFullscreen: () => void;
  togglePip: () => void;
  selectQuality: (h: number | null) => void;
  selectSubtitle: (key: string | null) => void;
  /** Switch to an audio track key (`lang|kind|index`). Stereo is the default. */
  selectAudio: (key: string) => void;
  /** One read of the live playback diagnostics (stats panel). */
  getDiagnostics: () => PlayerDiagnostics;
  retry: () => void;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * Ceiling for the ABR ladder.
 *
 * This was 1080, which meant AUTO could never select a 4K rung however large
 * the screen or however much room the connection had: the player upscaled a
 * 6.6 Mbps-average 1080p encode to fill a 4K display, next to the 17.8
 * Mbps-average 4K encode of the same film the ladder already carried. That
 * reads as "banding plus slightly bumped down", not as a downgrade — both rungs
 * are 10-bit Main10, so it was resolution and bitrate the whole way.
 *
 * `capLevelToPlayerSize` is what stops the ceiling becoming "always pull 4K":
 * Shaka caps to the element's CSS size × device pixel ratio, so a small window
 * stays on a small rung and fullscreen takes the top one. A manual pick is
 * unaffected — it disables ABR outright.
 */
const MAX_HEIGHT = 2160;

/** Auto-ABR config: display-aware, capped at the ladder's ceiling. */
const autoAbr = () => ({
  enabled: true,
  capLevelToPlayerSize: true,
  restrictions: { maxHeight: MAX_HEIGHT },
});

const LANG_LABELS: Record<string, string> = {
  en: 'English', eng: 'English', es: 'Spanish', spa: 'Spanish', fr: 'French', fra: 'French',
  de: 'German', ger: 'German', it: 'Italian', ita: 'Italian', pt: 'Portuguese', por: 'Portuguese',
  ja: 'Japanese', jpn: 'Japanese', ko: 'Korean', kor: 'Korean', sw: 'Swahili', swa: 'Swahili',
};

function langLabel(tag?: string | null): string | null {
  if (!tag) return null;
  return LANG_LABELS[tag.toLowerCase()] || null;
}

/**
 * Canonical audio label — always carries the channel layout so two renditions
 * of the same language (a 5.1 mix and its stereo downmix) read distinctly.
 * Shared by the track list and the diagnostics panel so they cannot disagree.
 */
function audioLabelFor(
  lang: string,
  kind: string,
  overrides?: { key?: string; lang: string; kind: string; label: string }[],
): string {
  const base = langLabel(lang) || (lang === 'zxx' || lang === 'mul' || lang === 'mis' ? 'Audio' : lang);
  const layout = kind === '5' ? '5.1' : 'Stereo';
  const ov = (overrides || []).find(o => o.lang === lang && o.kind === kind);
  return ov && ov.label ? ov.label : `${base} · ${layout}`;
}

/** Persisted audio preference — `lang|kind` (index is not stable across manifests). */
const AUDIO_PREF_KEY = 'ah_audio';

function describeError(e: unknown): string {
  console.error('[useShakaPlayer] error:', e);
  try {
    if (typeof e === 'object' && e !== null) {
      const d = (e as { detail?: unknown }).detail ?? e;
      console.error('[useShakaPlayer] error detail:', JSON.stringify(d, (_k, v) => (typeof v === 'bigint' ? String(v) : v), 2).slice(0, 1200));
    }
  } catch { /* noop */ }

  if (typeof e === 'string' && e) return e;

  const d = (e as { detail?: { message?: string; code?: number; data?: unknown[] } })?.detail;
  if (typeof d === 'string' && d) return d;
  if (d?.message) return d.message;

  if (d && d.code != null) {
    const status = Array.isArray(d.data) ? Number(d.data[1]) : NaN;
    if (d.code === 1003 && Number.isFinite(status) && status > 0) {
      return status === 404
        ? 'Stream not found (404) — it may be missing or not public yet.'
        : `Stream failed to load (HTTP ${status}).`;
    }
    const CODES: Record<number, string> = {
      1000: 'The stream manifest could not be parsed.',
      1001: 'The DASH manifest could not be parsed.',
      1002: 'The HLS manifest could not be parsed.',
      1003: 'The stream server returned an error response.',
      2000: 'No playable variants were found in the stream.',
      2002: 'The duration of the stream is unknown.',
      4000: 'The text tracks could not be parsed.',
      4032: 'No variant met the playback restrictions (quality/frame rate).',
    };
    const known = CODES[d.code];
    if (known) return known;
    if (Array.isArray(d.data) && d.data.length) {
      const bits = d.data.map(x => (typeof x === 'string' && x !== '[object Object]' ? x : '')).filter(Boolean).join(' · ');
      return bits ? `Shaka Error ${d.code}: ${bits}` : `Shaka Error ${d.code}`;
    }
    return `Shaka Error ${d.code}`;
  }

  if (e instanceof Error && e.message) return e.message;
  try { const s = String(e); if (s && s !== '[object Object]') return s; } catch { /* noop */ }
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

/**
 * Engine hook — owns the Shaka Player lifecycle, media-element events, and the
 * canonical track lists (quality / audio / subtitles). UI chrome lives in the
 * calling component; this hook never renders.
 *
 * Key guarantees:
 *  - ONE quality path: `selectQuality` preserves the active HLS audio group.
 *  - Audio switching goes through Shaka's `getAudioTracks()` / `selectAudioTrack()`
 *    (one AudioTrack per EXT-X-MEDIA group), keyed stably by `lang|kind|index`.
 *  - Subtitle switching uses Shaka's `selectTextTrack()` for every track —
 *    in-band and sidecar alike — because one renderer (Shaka's DOM overlay,
 *    registered via `setVideoContainer`) owns both. Native TextTrack mode is
 *    only used when Shaka is not driving the element at all.
 */
export function useShakaPlayer(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  containerRef: React.RefObject<HTMLDivElement | null>,
  options: UseShakaPlayerOptions,
): [UseShakaPlayerState, UseShakaPlayerActions] {
  const { src, stageRef } = options;

  const shakaRef = useRef<shaka.Player | null>(null);
  const shakaTextRef = useRef<Map<string, shaka.extern.TextTrack>>(new Map());
  const loadToken = useRef(0);
  const nativeSubsRef = useRef<Map<string, globalThis.TextTrack>>(new Map());
  const hasShakaTextRef = useRef(false);
  const downgradedRef = useRef(false);
  const qualityHeightRef = useRef(-1);
  // User's pinned rung (null = ABR/Auto). Tracked explicitly so adaptation events
  // can never knock a manual pick back to AUTO.
  const manualHeightRef = useRef<number | null>(null);
  // Stereo-by-default runs once per load: the manifest's DEFAULT audio group is
  // often the 5.1 mix, which is the wrong default for laptop/phone speakers.
  const audioAppliedRef = useRef(false);
  // Mirror of the track state, for on-demand diagnostics reads (no re-render).
  const tracksRef = useRef<{ audioTracks: AudioTrack[]; textTracks: TextTrack[]; activeText: string | null; activeAudio: string | null }>({
    audioTracks: [], textTracks: [], activeText: null, activeAudio: null,
  });

  // Options kept in refs so the load effect depends only on [src, retry].
  const subsRef = useRef(options.subtitles);
  const audioLabelsRef = useRef(options.audioLabels);
  const subtitleLabelsRef = useRef(options.subtitleLabels);
  const onEndedRef = useRef(options.onEnded);
  const onProgressRef = useRef(options.onPlaybackProgress);
  useEffect(() => { subsRef.current = options.subtitles; }, [options.subtitles]);
  useEffect(() => { audioLabelsRef.current = options.audioLabels; }, [options.audioLabels]);
  useEffect(() => { subtitleLabelsRef.current = options.subtitleLabels; }, [options.subtitleLabels]);
  useEffect(() => { onEndedRef.current = options.onEnded; }, [options.onEnded]);
  useEffect(() => { onProgressRef.current = options.onPlaybackProgress; }, [options.onPlaybackProgress]);

  const [state, setState] = useState<UseShakaPlayerState>({
    playing: false,
    buffering: true,
    error: null,
    notice: null,
    loaded: false,
    currentTime: 0,
    duration: 0,
    bufferedRanges: [],
    volume: 1,
    muted: false,
    rate: 1,
    fullscreen: false,
    pip: false,
    qualities: [],
    qualityHeight: -1,
    textTracks: [],
    activeText: null,
    audioTracks: [],
    activeAudio: null,
    pipSupported: false,
    fullscreenSupported: false,
  });

  const [retry, setRetry] = useState(0);

  // Keep the diagnostics mirror current without making it a dependency.
  useEffect(() => {
    tracksRef.current = {
      audioTracks: state.audioTracks,
      textTracks: state.textTracks,
      activeText: state.activeText,
      activeAudio: state.activeAudio,
    };
  }, [state.audioTracks, state.textTracks, state.activeText, state.activeAudio]);

  const codecOk = useCallback((codec?: string | null): boolean => {
    if (!codec) return false;
    const candidates: string[] = [codec];
    const swapped = codec.replace(/^hev1\./, 'hvc1.').replace(/^hvc1\./, 'hev1.');
    if (swapped && swapped !== codec) candidates.push(swapped);
    try {
      for (const c of candidates) {
        if (typeof MediaSource !== 'undefined' && typeof MediaSource.isTypeSupported === 'function') {
          if (MediaSource.isTypeSupported(`video/mp4; codecs="${c}"`)) return true;
        }
      }
      return false;
    } catch {
      return true;
    }
  }, []);

  // ── Load engine ───────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    const token = ++loadToken.current;
    hasShakaTextRef.current = false;
    shakaTextRef.current = new Map();
    downgradedRef.current = false;
    qualityHeightRef.current = -1;
    manualHeightRef.current = null;
    audioAppliedRef.current = false;

    setState(prev => ({
      ...prev, error: null, notice: null, playing: false, loaded: false, buffering: true,
      currentTime: 0, duration: 0, qualities: [], qualityHeight: -1, bufferedRanges: [],
      textTracks: [], activeText: null, audioTracks: [], activeAudio: null,
    }));

    try {
      const stored = localStorage.getItem('ah_volume');
      if (stored !== null) {
        const n = Number(stored);
        if (isFinite(n) && n >= 0 && n <= 1) video.volume = n;
      }
    } catch { /* noop */ }

    const isHls = /\.m3u8(\?.*)?$/i.test(src);

    if (isHls) {
      (async () => {
        try {
          const shakaNs = (await import('shaka-player')).default;
          shakaNs.polyfill?.installAll?.();

          const playable = ['avc1.42E01E, mp4a.40.2', 'vp09.00.10.08, mp4a.40.2', 'hev1.1.6.L93.B0, mp4a.40.2']
            .some(c => typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(`video/mp4; codecs="${c}"`));
          if (!playable) {
            console.warn('[useShakaPlayer] MSE unavailable', { ua: navigator.userAgent, ms: typeof MediaSource === 'undefined' ? 'undefined' : String(MediaSource.isTypeSupported('video/mp4')) });
            setState(prev => ({ ...prev, error: "Your browser can't play this stream (no Media Source Extensions). Open a regular Chrome/Edge tab instead of a preview pane.", loaded: true, buffering: false }));
            return;
          }

          const player = new shakaNs.Player();
          if (token !== loadToken.current) { void player.destroy(); return; }
          shakaRef.current = player;

          await player.attach(video);

          // Captions are painted by Shaka's own DOM overlay from here on: the
          // native cue box cannot be positioned, and the viewer has a position
          // control. (Sidecar VTTs are re-added as Shaka text tracks below so
          // one renderer draws everything.)
          try {
            player.setVideoContainer(stageRef?.current ?? null);
          } catch (e) {
            console.warn('[useShakaPlayer] text container unavailable', e);
          }

          let qualityPref = 'auto';
          try { qualityPref = localStorage.getItem('ah_quality') || 'auto'; } catch { /* noop */ }
          const prefHeight = Number(qualityPref);
          manualHeightRef.current = qualityPref !== 'auto' && Number.isFinite(prefHeight) && prefHeight > 0 ? prefHeight : null;
          player.configure({
            abr: qualityPref === 'auto'
              ? autoAbr()
              : { enabled: false, restrictions: { maxHeight: Math.max(prefHeight || 0, MAX_HEIGHT) } },
          });

          const syncQuals = () => {
            const tracks = player.getVariantTracks();
            const all = Array.from(new Set(tracks.map(t => t.height).filter((h): h is number => !!h))).sort((a, b) => a - b);
            const heights = all.filter(h => tracks.some(t => t.height === h && codecOk(t.videoCodec)));
            const active = tracks.find(t => t.active);
            const activeHeight = active?.height && active.height > 0 ? active.height : -1;
            qualityHeightRef.current = activeHeight;
            // A pinned pick (-1 = AUTO) is authoritative; never re-derive it from
            // the ABR readback, so an adaptation event can't flip the chip to AUTO.
            const manual = manualHeightRef.current;
            const chipHeight = manual == null ? -1 : (activeHeight > 0 ? activeHeight : manual);
            setState(prev => ({ ...prev, qualities: heights.map(h => ({ height: h })), qualityHeight: chipHeight }));
          };

          const syncAudio = () => {
            try {
              const audioList = player.getAudioTracks();
              if (audioList.length <= 1) {
                setState(prev => ({ ...prev, audioTracks: [], activeAudio: null }));
                return;
              }
              const tracks: AudioTrack[] = audioList.map((a, i) => {
                const lang = a.language || 'zxx';
                const kind = (a.channelsCount || 0) >= 6 ? '5' : '2';
                return { key: `${lang}|${kind}|${i}`, lang, kind, label: audioLabelFor(lang, kind, audioLabelsRef.current) };
              });
              let activeIdx = audioList.findIndex(a => a.active);

              // One-time default. A persisted pick wins; otherwise stereo does —
              // never the manifest's DEFAULT group, which is usually the 5.1 mix.
              if (!audioAppliedRef.current) {
                audioAppliedRef.current = true;
                let pref: string | null = null;
                try { pref = localStorage.getItem(AUDIO_PREF_KEY); } catch { /* noop */ }
                let target = pref ? tracks.findIndex(t => `${t.lang}|${t.kind}` === pref) : -1;
                if (target < 0) target = tracks.findIndex(t => t.kind === '2');
                if (target >= 0 && target !== activeIdx) {
                  try {
                    player.selectAudioTrack(audioList[target]);
                    activeIdx = target;
                  } catch (err) {
                    console.warn('[useShakaPlayer] stereo default failed', err);
                  }
                }
              }

              const active = activeIdx >= 0 ? tracks[activeIdx] : null;
              setState(prev => ({ ...prev, audioTracks: tracks, activeAudio: active ? active.key : null }));
            } catch (err) {
              console.error('[useShakaPlayer] syncAudio error', err);
            }
          };

          player.addEventListener('error', (e: Event) => {
            if (token !== loadToken.current) return;
            const activeHeight = qualityHeightRef.current;
            if (activeHeight >= 2160 && !downgradedRef.current) {
              downgradedRef.current = true;
              try { localStorage.setItem('ah_quality', 'auto'); } catch { /* noop */ }
              try { player.configure({ abr: autoAbr() }); } catch { /* noop */ }
              setState(prev => ({ ...prev, notice: 'Playback trouble on 4K — switched to auto' }));
              setTimeout(() => setState(prev => ({ ...prev, notice: null })), 4000);
              void player.unload()
                .then(() => player.load(src))
                .then(() => {
                  if (token !== loadToken.current) return;
                  setState(prev => ({ ...prev, error: null, loaded: true, buffering: false }));
                  syncQuals();
                  syncAudio();
                })
                .catch((loadErr: unknown) => {
                  if (token !== loadToken.current) return;
                  setState(prev => ({ ...prev, error: describeError(loadErr), buffering: false }));
                });
              return;
            }
            setState(prev => ({ ...prev, error: describeError(e), buffering: false }));
          });

          const onTrackChange = () => {
            if (token !== loadToken.current) return;
            syncQuals();
            syncAudio();
          };
          player.addEventListener('adaptation', onTrackChange);
          player.addEventListener('variantchanged', onTrackChange);
          player.addEventListener('trackschanged', onTrackChange);

          await player.load(src);
          if (token !== loadToken.current) { void player.destroy(); return; }

          setState(prev => ({ ...prev, duration: video.duration || 0, loaded: true, buffering: false }));
          syncQuals();
          syncAudio();

          // Re-apply a persisted fixed-quality preference (once, after load).
          try {
            const pref = localStorage.getItem('ah_quality');
            if (pref && pref !== 'auto') {
              const h = Number(pref);
              const pool = player.getVariantTracks().filter(t => t.height === h && codecOk(t.videoCodec));
              const variant = pool[0];
              if (variant) {
                player.configure({ abr: { enabled: false, restrictions: { maxHeight: Math.max(h, MAX_HEIGHT) } } });
                player.selectVariantTrack(variant, true);
                syncQuals();
              }
            }
          } catch { /* noop */ }

          // Text tracks: in-band (the packager's HLS subtitles) + the wizard's
          // sidecar VTT. Both become Shaka text tracks, because that is the only
          // thing the DOM renderer paints — a sidecar added through the media
          // element would be ignored by it and drawn by the browser instead,
          // which is how the position control would silently stop applying.
          const embedded = player.getTextTracks().map((x): TextTrack => {
            const lang = x.language || 'und';
            const key = 'shaka:' + lang;
            shakaTextRef.current.set(key, x);
            const ov = (subtitleLabelsRef.current || []).find(s => s.lang === lang);
            return { key, lang, label: (ov && ov.label) ? ov.label : (x.label || lang), side: false };
          });

          const sidecar: TextTrack[] = [];
          for (const [i, s] of (subsRef.current || []).entries()) {
            const key = 'side:' + i;
            try {
              const track = await player.addTextTrackAsync(s.url, s.lang, 'subtitles', 'text/vtt', undefined, s.label);
              if (token !== loadToken.current) { void player.destroy(); return; }
              shakaTextRef.current.set(key, track);
              sidecar.push({ key, lang: s.lang, label: s.label, side: true });
            } catch (e) {
              console.warn('[useShakaPlayer] sidecar subtitle unavailable', key, e);
            }
          }

          // Shaka owns text rendering for the rest of this load, even when the
          // film ships no subtitle at all — the selection path must not fall
          // back to native tracks that no longer exist.
          hasShakaTextRef.current = true;
          const sideKeys = new Set(sidecar.map(sc => sc.lang + '|' + sc.label));
          setState(prev => ({ ...prev, textTracks: [...embedded.filter(e => !sideKeys.has(e.lang + '|' + e.label)), ...sidecar] }));
          player.selectTextTrack(null);

          console.info('[useShakaPlayer] ladder ready', {
            variants: player.getVariantTracks().map(v => ({ h: v.height, codec: v.videoCodec || '', group: v.audioGroupId || '' })),
            audio: player.getAudioTracks().map(a => ({ lang: a.language, ch: a.channelsCount, active: a.active })),
            text: player.getTextTracks().map(x => x.language || 'und'),
          });
        } catch (e) {
          if (token !== loadToken.current) return;
          setState(prev => ({ ...prev, error: describeError(e), buffering: false }));
        }
      })();
    } else {
      video.src = src;
      video.load();
      // No Shaka on this path, so sidecars go through the media element's own
      // text tracks and the browser paints them via `::cue`. There is no DOM
      // overlay here, so their position is the browser's — the position control
      // only applies where Shaka is driving the element.
      const sidecar = (subsRef.current || []).map((s, i) => {
        const key = 'side:' + i;
        if (!nativeSubsRef.current.get(key)) {
          const tt = video.addTextTrack('subtitles', s.label, s.lang);
          tt.mode = 'disabled';
          nativeSubsRef.current.set(key, tt);
          fetch(s.url)
            .then(r => { if (!r.ok) throw new Error('sub fetch failed'); return r.text(); })
            .then(text => {
              if (typeof VTTCue === 'undefined') return;
              const target = nativeSubsRef.current.get(key);
              if (!target) return;
              for (const cue of parseVtt(text)) target.addCue(new VTTCue(cue.start, cue.end, cue.text));
            })
            .catch(() => { /* noop */ });
        }
        return { key, lang: s.lang, label: s.label, side: true };
      });
      setState(prev => ({ ...prev, textTracks: sidecar }));
    }

    return () => {
      loadToken.current += 1;
      const p = shakaRef.current;
      if (p) { void p.destroy(); }
      shakaRef.current = null;
      shakaTextRef.current = new Map();
      if (video) {
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [src, retry, videoRef, codecOk, stageRef]);

  // ── Native media-element events ───────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const obs = { maxWatched: 0, duration: -1, reported: 0 };

    const onTime = () => {
      setState(prev => ({ ...prev, currentTime: video.currentTime }));
      const cb = onProgressRef.current;
      if (cb && video.currentTime > 0) {
        if (video.currentTime > obs.maxWatched) obs.maxWatched = video.currentTime;
        if (isFinite(video.duration) && video.duration > 0) obs.duration = video.duration;
        const durKnown = obs.duration > 0;
        const now = Date.now();
        if (now - obs.reported >= 5000 || obs.maxWatched <= 0.5) {
          obs.reported = now;
          cb(obs.maxWatched, { known: durKnown, seconds: durKnown ? obs.duration : undefined });
        }
      }
    };
    const onDur = () => {
      if (!isFinite(video.duration)) return;
      setState(prev => ({ ...prev, duration: video.duration }));
      if (video.duration > 0) {
        obs.duration = video.duration;
        const cb = onProgressRef.current;
        if (cb && obs.maxWatched > 0) cb(obs.maxWatched, { known: true, seconds: video.duration });
      }
    };
    const onProgress = () => {
      const b = video.buffered;
      const ranges: Range[] = [];
      for (let i = 0; i < b.length; i++) ranges.push({ start: b.start(i), end: b.end(i) });
      setState(prev => ({ ...prev, bufferedRanges: ranges }));
    };
    const onWaiting = () => setState(prev => ({ ...prev, buffering: true }));
    const onCanPlay = () => setState(prev => ({ ...prev, buffering: false, loaded: true, playing: !video.paused, duration: isFinite(video.duration) ? video.duration : prev.duration }));
    const onPlaying = () => setState(prev => ({ ...prev, buffering: false, playing: true }));
    const onPlay = () => setState(prev => ({ ...prev, playing: true }));
    const onPause = () => {
      setState(prev => ({ ...prev, playing: false }));
      const cb = onProgressRef.current;
      if (cb && obs.maxWatched > 0) cb(obs.maxWatched, { known: obs.duration > 0, seconds: obs.duration > 0 ? obs.duration : undefined });
    };
    const onEnded = () => {
      setState(prev => ({ ...prev, playing: false }));
      const cb = onProgressRef.current;
      if (cb) {
        obs.maxWatched = Math.max(obs.maxWatched, video.duration || obs.maxWatched);
        if (isFinite(video.duration) && video.duration > 0) obs.duration = video.duration;
        cb(obs.maxWatched, { known: obs.duration > 0, seconds: obs.duration > 0 ? obs.duration : undefined });
      }
      onEndedRef.current?.();
    };
    const onVol = () => {
      setState(prev => ({ ...prev, volume: video.volume, muted: video.muted }));
      try { localStorage.setItem('ah_volume', String(video.volume)); } catch { /* noop */ }
    };
    const onRateChange = () => setState(prev => ({ ...prev, rate: video.playbackRate }));
    const onErr = () => {
      const code = video.error?.code ?? 4;
      const NATIVE_ERRORS: Record<number, string> = { 1: 'Playback was interrupted.', 2: 'The video could not be downloaded from the network.', 3: 'The video could not be decoded.', 4: 'This video format is not supported by your browser.' };
      setState(prev => ({ ...prev, error: NATIVE_ERRORS[code] ?? NATIVE_ERRORS[4], buffering: false }));
    };
    const onPipEnter = () => setState(prev => ({ ...prev, pip: true }));
    const onPipLeave = () => setState(prev => ({ ...prev, pip: false }));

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
  }, [videoRef]);

  // ── Resume position (once per src) ────────────────────────────────────────
  // The watch page hands us the member's stored position. Seek once, on the
  // first frame that can play, and never again — re-seeking on every canplay
  // would fight the viewer's own scrubbing.
  const resumeAppliedFor = useRef<string | null>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const startAt = Number(options.startAt || 0);
    if (!Number.isFinite(startAt) || startAt <= 0) return;
    if (resumeAppliedFor.current === options.src) return;

    const apply = () => {
      if (resumeAppliedFor.current === options.src) return;
      const duration = isFinite(video.duration) ? video.duration : 0;
      // Never seek into the last ten seconds: a position near the end would
      // otherwise fire `ended` the moment playback starts.
      const target = duration > 0 ? Math.min(startAt, Math.max(0, duration - 10)) : startAt;
      if (target <= 0) return;
      try { video.currentTime = target; } catch { /* not seekable yet */ }
      resumeAppliedFor.current = options.src;
    };

    if (video.readyState >= 3) { apply(); return; }
    video.addEventListener('canplay', apply);
    return () => video.removeEventListener('canplay', apply);
  }, [options.src, options.startAt, videoRef]);

  // ── Fullscreen change ─────────────────────────────────────────────────────
  useEffect(() => {
    const onFS = () => setState(prev => ({ ...prev, fullscreen: !!document.fullscreenElement }));
    document.addEventListener('fullscreenchange', onFS);
    return () => document.removeEventListener('fullscreenchange', onFS);
  }, []);

  // ── Capability detection (once) ───────────────────────────────────────────
  useEffect(() => {
    setState(prev => ({
      ...prev,
      pipSupported: typeof document !== 'undefined' && !!document.pictureInPictureEnabled,
      fullscreenSupported: typeof document !== 'undefined' && !!document.fullscreenEnabled,
    }));
  }, []);

  // ── Actions ───────────────────────────────────────────────────────────────
  const playPause = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { void v.play().catch(() => { /* noop */ }); } else { v.pause(); }
  }, [videoRef]);

  const seek = useCallback((t: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = clamp(t, 0, v.duration || t);
    setState(prev => ({ ...prev, currentTime: v.currentTime }));
  }, [videoRef]);

  const skip = useCallback((d: number) => seek((videoRef.current?.currentTime || 0) + d), [seek, videoRef]);

  const setVolume = useCallback((vol: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = clamp(vol, 0, 1);
    if (el.volume > 0) el.muted = false;
  }, [videoRef]);

  const toggleMute = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
  }, [videoRef]);

  const setRate = useCallback((r: number) => {
    if (videoRef.current) videoRef.current.playbackRate = r;
  }, [videoRef]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) await containerRef.current?.requestFullscreen();
      else await document.exitFullscreen();
    } catch { /* noop */ }
  }, [containerRef]);

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch { /* noop */ }
  }, [videoRef]);

  const selectQuality = useCallback((h: number | null) => {
    try {
      const player = shakaRef.current;
      if (!player) { console.warn('[useShakaPlayer] no player for quality change'); return; }

      if (h === null) {
        try { localStorage.setItem('ah_quality', 'auto'); } catch { /* noop */ }
        manualHeightRef.current = null;
        player.configure({ abr: autoAbr() });
        setState(prev => ({ ...prev, qualityHeight: -1 }));
        qualityHeightRef.current = -1;
        return;
      }

      const tracks = player.getVariantTracks();
      const pool = tracks.filter(t => t.height === h && codecOk(t.videoCodec));
      const active = tracks.find(t => t.active);
      const activeGroup = active?.audioGroupId;
      const variant = pool.find(t => t.audioGroupId === activeGroup) || pool[0];

      if (!variant) {
        setState(prev => ({ ...prev, notice: `No decodable ${h}p rung in this browser.` }));
        setTimeout(() => setState(prev => ({ ...prev, notice: null })), 3000);
        return;
      }

      console.info('[useShakaPlayer] quality switch', { from: active?.height, to: h, preservedAudio: variant.audioGroupId === activeGroup });
      try { localStorage.setItem('ah_quality', String(h)); } catch { /* noop */ }
      manualHeightRef.current = h;
      player.configure({ abr: { enabled: false, restrictions: { maxHeight: Math.max(h, MAX_HEIGHT) } } });
      player.selectVariantTrack(variant, true);
      qualityHeightRef.current = h;
      setState(prev => ({ ...prev, qualityHeight: h }));
    } catch (e) {
      console.error('[useShakaPlayer] selectQuality error', e);
    }
  }, [codecOk]);

  const selectSubtitle = useCallback((sel: string | null) => {
    try {
      const p = shakaRef.current;
      console.info('[useShakaPlayer] subtitle toggle', { sel, hasShaka: hasShakaTextRef.current });

      if (p && hasShakaTextRef.current) {
        // In-band and sidecar tracks alike: one renderer owns both, so the
        // viewer's position/size/face choices apply either way.
        nativeSubsRef.current.forEach(tt => { tt.mode = 'disabled'; });
        const track = sel ? shakaTextRef.current.get(sel) : null;
        p.selectTextTrack(track ?? null);
      } else {
        nativeSubsRef.current.forEach((tt, key) => { tt.mode = key === sel ? 'showing' : 'disabled'; });
      }
      setState(prev => ({ ...prev, activeText: sel }));
    } catch (e) {
      console.error('[useShakaPlayer] selectSubtitle error', e);
    }
  }, []);

  const selectAudio = useCallback((sel: string) => {
    try {
      const p = shakaRef.current;
      if (!p) { console.warn('[useShakaPlayer] no player for audio'); return; }
      const audioList = p.getAudioTracks();
      const idx = parseInt(sel.split('|')[2], 10);
      const track = Number.isFinite(idx) ? audioList[idx] : null;
      console.info('[useShakaPlayer] audio select', { sel, idx, available: audioList.map(a => a.language + '/' + (a.channelsCount || 0)) });
      if (!track) return;
      p.selectAudioTrack(track);
      // Persist the layout choice, not the index — indices shift between manifests.
      try { localStorage.setItem(AUDIO_PREF_KEY, sel.split('|').slice(0, 2).join('|')); } catch { /* noop */ }
      setState(prev => ({ ...prev, activeAudio: sel }));
    } catch (e) {
      console.error('[useShakaPlayer] selectAudio error', e);
    }
  }, []);

  /**
   * One synchronous read of everything the diagnostics panel shows. Reads the
   * engine + media element directly, so polling it costs no React renders.
   */
  const getDiagnostics = useCallback((): PlayerDiagnostics => {
    const v = videoRef.current;
    const p = shakaRef.current;
    const ui = tracksRef.current;

    const d: PlayerDiagnostics = {
      resolution: { width: 0, height: 0 },
      activeHeight: 0,
      pinnedHeight: manualHeightRef.current,
      videoCodec: '',
      audioCodec: '',
      frameRate: 0,
      bandwidth: 0,
      estimatedBandwidth: 0,
      bufferHealth: 0,
      bufferedRanges: [],
      droppedFrames: 0,
      totalFrames: 0,
      decodedFrames: 0,
      audioLabel: '',
      audioLang: '',
      audioChannels: 0,
      subtitleLabel: null,
      colorGamut: null,
      hdr: null,
      duration: 0,
      currentTime: 0,
      readyState: 0,
      rate: 1,
      volume: 1,
      muted: false,
    };

    if (v) {
      d.currentTime = v.currentTime || 0;
      d.duration = isFinite(v.duration) ? v.duration : 0;
      d.resolution = { width: v.videoWidth || 0, height: v.videoHeight || 0 };
      d.rate = v.playbackRate || 1;
      d.volume = v.volume;
      d.muted = v.muted;
      d.readyState = v.readyState;
      try {
        const q = v.getVideoPlaybackQuality?.();
        if (q) { d.droppedFrames = q.droppedVideoFrames; d.totalFrames = q.totalVideoFrames; }
      } catch { /* noop */ }
      try {
        const b = v.buffered;
        for (let i = 0; i < b.length; i++) {
          d.bufferedRanges.push({ start: b.start(i), end: b.end(i) });
          if (b.start(i) <= v.currentTime + 0.5 && b.end(i) >= v.currentTime) {
            d.bufferHealth = Math.max(d.bufferHealth, b.end(i) - v.currentTime);
          }
        }
      } catch { /* noop */ }
    }

    if (p) {
      try {
        const active = p.getVariantTracks().find(t => t.active);
        if (active) {
          d.activeHeight = active.height || 0;
          d.videoCodec = active.videoCodec || '';
          d.audioCodec = active.audioCodec || '';
          d.frameRate = active.frameRate || 0;
          d.bandwidth = active.bandwidth || 0;
          d.colorGamut = active.colorGamut || null;
          d.hdr = active.hdr || null;
        }
      } catch { /* noop */ }
      try {
        // Shaka's stats struct is loosely typed across versions — read defensively.
        const stats = p.getStats() as unknown as Record<string, number | undefined>;
        d.estimatedBandwidth = Number(stats.estimatedBandwidth) || 0;
        if (!d.bandwidth) d.bandwidth = Number(stats.streamBandwidth) || 0;
        if (!d.decodedFrames) d.decodedFrames = Number(stats.decodedFrames) || 0;
        if (!d.droppedFrames) d.droppedFrames = Number(stats.droppedFrames) || 0;
      } catch { /* noop */ }
      try {
        const a = p.getAudioTracks().find(t => t.active);
        if (a) {
          d.audioLang = a.language || 'zxx';
          d.audioChannels = a.channelsCount || 0;
          if (!d.audioCodec) d.audioCodec = a.codecs || '';
        }
      } catch { /* noop */ }
    }

    const activeAudio = ui.audioTracks.find(t => t.key === ui.activeAudio) || ui.audioTracks[0];
    if (activeAudio) {
      d.audioLabel = activeAudio.label;
      if (!d.audioLang) d.audioLang = activeAudio.lang;
      if (!d.audioChannels) d.audioChannels = activeAudio.kind === '5' ? 6 : 2;
    }

    const activeSub = ui.textTracks.find(t => t.key === ui.activeText);
    d.subtitleLabel = activeSub ? activeSub.label : null;

    return d;
    // `videoRef` is a stable ref object; it is listed so the hook's dependency
    // contract is explicit (the read target never changes identity). The source
    // itself is read from the engine, never from the URL, so it is not needed.
  }, [videoRef]);

  const retryLoad = useCallback(() => {
    setState(prev => ({ ...prev, error: null }));
    setRetry(r => r + 1);
  }, []);

  const actions: UseShakaPlayerActions = {
    playPause, seek, skip, setVolume, toggleMute, setRate, toggleFullscreen, togglePip,
    selectQuality, selectSubtitle, selectAudio, getDiagnostics, retry: retryLoad,
  };

  return [state, actions];
}
