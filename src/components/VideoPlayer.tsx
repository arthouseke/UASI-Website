'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Loader2, AlertTriangle, RotateCcw } from 'lucide-react';
import PlayerControls, { type Chapter } from './PlayerControls';
import PausePanel, { PlayerFilmInfo } from './PausePanel';
import { useShakaPlayer } from './player/useShakaPlayer';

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

import { player as P } from '@/lib/tokens';

export default function VideoPlayer({ src, poster, fit = 'default', info, subtitles, audioLabels, subtitleLabels, chapters, onEnded, onPlaybackProgress }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [p, actions] = useShakaPlayer(videoRef, containerRef, { src, subtitles, audioLabels, subtitleLabels, onEnded, onPlaybackProgress });

  const [chromeVisible, setChromeVisible] = useState(true);
  const [playedOnce, setPlayedOnce] = useState(false);
  const [pausePanelVisible, setPausePanelVisible] = useState(false);
  const [pausePanelDismissed, setPausePanelDismissed] = useState(false);
  const [pauseInfo, setPauseInfo] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      const stored = window.localStorage.getItem('ah_pause_info');
      return stored === null ? true : stored !== '0';
    } catch { return true; }
  });
  const [showStats, setShowStats] = useState(false);
  const [statsText, setStatsText] = useState('');
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset transient chrome state when the source changes (render-phase reset,
  // the React-sanctioned pattern for deriving state from a changed prop).
  const [prevSrc, setPrevSrc] = useState(src);
  if (prevSrc !== src) {
    setPrevSrc(src);
    setPlayedOnce(false);
    setPausePanelVisible(false);
    setPausePanelDismissed(false);
    setChromeVisible(true);
  }

  if (p.playing && !playedOnce) setPlayedOnce(true);

  // Auto-hide chrome while playing (§6 — near-static, interaction-only).
  useEffect(() => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    if (p.playing && !p.buffering && !p.error) {
      hideTimer.current = setTimeout(() => setChromeVisible(false), 2600);
    }
    return () => {
      if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    };
  }, [p.playing, p.buffering, p.error]);

  // Pause panel delays ~2s so it appears for a real stop, not a hiccup (§9).
  useEffect(() => {
    if (p.playing || !p.loaded || !playedOnce || p.error || !info) return;
    const t = setTimeout(() => setPausePanelVisible(true), 2000);
    return () => clearTimeout(t);
  }, [p.playing, p.loaded, playedOnce, info, p.error]);

  // Live stats line (resolution · dropped frames) while the panel is open.
  useEffect(() => {
    if (!showStats) return;
    const v = videoRef.current;
    if (!v) return;
    const parts: string[] = [];
    if (p.qualityHeight > 0) parts.push(`${p.qualityHeight}p`);
    else if (v.videoWidth > 0 && v.videoHeight > 0) parts.push(`${v.videoWidth}×${v.videoHeight}`);
    const q = v.getVideoPlaybackQuality?.();
    parts.push(`${q?.droppedVideoFrames ?? 0} dropped`);
    setStatsText(parts.join(' · '));
  }, [showStats, p.currentTime, p.qualityHeight]);

  const poke = useCallback(() => {
    setChromeVisible(true);
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    if (!p.error && p.playing && !p.buffering) {
      hideTimer.current = setTimeout(() => setChromeVisible(false), 2600);
    }
  }, [p.error, p.playing, p.buffering]);

  const dismissPausePanel = useCallback(() => {
    setPausePanelDismissed(true);
    setPausePanelVisible(false);
  }, []);

  const toggleInfo = useCallback(() => {
    setPauseInfo(prev => {
      const next = !prev;
      try { localStorage.setItem('ah_pause_info', next ? '1' : '0'); } catch { /* noop */ }
      return next;
    });
    setPausePanelVisible(false);
    setPausePanelDismissed(false);
  }, []);

  const toggleStats = useCallback(() => setShowStats(s => !s), []);

  const { playPause, seek, skip, setVolume, toggleMute, setRate, toggleFullscreen, togglePip, selectQuality, selectSubtitle, selectAudio, retry } = actions;

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  const handlersRef = useRef({
    playPause, skip, setVolume, toggleMute, toggleFullscreen,
    seekPct: (pct: number) => { void pct; },
    toggleStats,
  });
  useEffect(() => {
    handlersRef.current = {
      playPause, skip, setVolume, toggleMute, toggleFullscreen,
      seekPct: (pct: number) => seek(pct * (p.duration || 0)), toggleStats,
    };
  }, [p.duration, playPause, skip, seek, setVolume, toggleMute, toggleFullscreen, toggleStats]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const h = handlersRef.current;
      switch (e.key) {
        case ' ': case 'k': e.preventDefault(); h.playPause(); break;
        case 'j': e.preventDefault(); h.skip(-10); break;
        case 'l': e.preventDefault(); h.skip(10); break;
        case 'ArrowLeft': e.preventDefault(); h.skip(-5); break;
        case 'ArrowRight': e.preventDefault(); h.skip(5); break;
        case 'ArrowUp': e.preventDefault(); h.setVolume((videoRef.current?.volume ?? 0.5) + 0.1); break;
        case 'ArrowDown': e.preventDefault(); h.setVolume((videoRef.current?.volume ?? 0.5) - 0.1); break;
        case 'm': e.preventDefault(); h.toggleMute(); break;
        case 'n': e.preventDefault(); h.toggleStats(); break;
        case 'f': e.preventDefault(); h.toggleFullscreen(); break;
        default:
          if (/^[0-9]$/.test(e.key)) { e.preventDefault(); h.seekPct(Number(e.key) / 10); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const showChrome = chromeVisible && !p.error && p.loaded;
  const showSpinner = p.buffering && !p.error;
  const showPlayBtn = !p.playing && !p.error && p.loaded;
  const showPanel = pauseInfo && pausePanelVisible && !pausePanelDismissed && !p.error && p.loaded && playedOnce && !!info;

  const wrapperStyle: React.CSSProperties = p.fullscreen
    ? { position: 'relative', width: '100%', height: '100%', background: '#000', overflow: 'hidden', cursor: p.playing ? 'none' : 'default' }
    : fit === 'stage'
      ? { position: 'relative', width: '100%', height: '100%', background: '#000', overflow: 'hidden', cursor: p.playing ? 'none' : 'default' }
      : { position: 'relative', width: '100%', aspectRatio: '16 / 9', maxHeight: '85vh', background: '#000', overflow: 'hidden', margin: '0 auto', cursor: p.playing ? 'none' : 'default' };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      style={wrapperStyle}
      onClick={() => { if (!p.error) playPause(); }}
      onPointerMove={poke}
      onPointerDown={poke}
      onDoubleClick={(e) => { e.preventDefault(); toggleFullscreen(); }}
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

      {p.notice && (
        <div style={{
          position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: 5,
          background: 'rgba(0,0,0,0.78)', color: P.iconActive, padding: '8px 14px', borderRadius: 8,
          fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, letterSpacing: '0.02em',
          border: '1px solid rgba(237,230,214,0.12)',
        }}>
          {p.notice}
        </div>
      )}

      {showPanel && info && <PausePanel info={info} visible onDismiss={dismissPausePanel} />}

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
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 12, opacity: 0.9, transition: 'opacity 0.15s' }}
          >
            <Play size={40} fill={P.centerPlay} color={P.centerPlay} style={{ marginLeft: 3 }} />
          </button>
        </div>
      )}

      {p.error ? (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'rgba(0,0,0,0.82)' }}>
          <AlertTriangle size={26} color={P.playhead} />
          <div style={{ fontSize: 13, color: P.iconActive, fontFamily: "'Hanken Grotesk', sans-serif", textAlign: 'center', maxWidth: 380 }}>{p.error}</div>
          <button
            onClick={retry}
            style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, background: P.playhead, color: P.menuBg, border: 'none', padding: '9px 18px', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, fontWeight: 600, letterSpacing: '0.05em' }}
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
                playing={p.playing}
                buffering={p.buffering}
                currentTime={p.currentTime}
                duration={p.duration}
                buffered={p.bufferedRanges}
                volume={p.muted ? 0 : p.volume}
                muted={p.muted}
                rate={p.rate}
                fullscreen={p.fullscreen}
                fullscreenSupported={p.fullscreenSupported}
                pipSupported={p.pipSupported}
                pip={p.pip}
                qualities={p.qualities}
                qualityHeight={p.qualityHeight}
                chapters={chapters}
                subtitles={p.textTracks}
                activeSubtitle={p.activeText}
                statsOn={showStats}
                onPlayPause={playPause}
                onSeek={seek}
                onSkip={skip}
                onVolume={setVolume}
                onToggleMute={toggleMute}
                onRate={setRate}
                onToggleFullscreen={toggleFullscreen}
                onTogglePip={togglePip}
                onQuality={selectQuality}
                onSubtitle={selectSubtitle}
                audioTracks={p.audioTracks}
                activeAudio={p.activeAudio}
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
