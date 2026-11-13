'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Loader2, AlertTriangle, RotateCcw } from 'lucide-react';
import PlayerControls, { type Chapter, useCompact } from './PlayerControls';
import PausePanel, { PlayerFilmInfo } from './PausePanel';
import PlayerStats from './player/PlayerStats';
import ChaptersPanel from './player/ChaptersPanel';
import { useShakaPlayer } from './player/useShakaPlayer';
import { useCaptionStyle } from './player/useCaptionStyle';
import { loadCaptionPrefs, saveCaptionPrefs, type CaptionPrefs } from '@/lib/captionPrefs';
import { player as P, font, palette, alpha, radius } from '@/lib/tokens';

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
  /**
   * Resume position in seconds, applied once on the first playable frame.
   * The caller decides whether to resume at all (a finished film starts over).
   */
  startAt?: number;
}

const CHROME_HIDE_MS = 2600;
const SPINNER_DELAY_MS = 400;
const CLICK_DELAY_MS = 200;

/**
 * Buffering spinner with a ~400ms grace period.
 *
 * Mounted only while the player reports buffering, so the delay resets by
 * unmounting rather than by an effect clearing state (a micro-stall must never
 * flash a spinner, and a real stall must still show one).
 */
function DelayedSpinner() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), SPINNER_DELAY_MS);
    return () => clearTimeout(t);
  }, []);
  if (!visible) return null;
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <Loader2 size={40} className="ah-spin" style={{ animation: 'ah-spin 0.9s linear infinite', color: P.iconActive, opacity: 0.9 }} />
    </div>
  );
}

export default function VideoPlayer({ src, poster, fit = 'default', info, subtitles, audioLabels, subtitleLabels, chapters, onEnded, onPlaybackProgress, startAt }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // The stage — the element Shaka draws its text container into. It is the
  // stage, not the shell: the shell is a flex row whose sibling is the chapters
  // column, so an overlay registered there would span the panel too.
  const stageRef = useRef<HTMLDivElement>(null);
  // The control island, measured so bottom captions can sit above it instead of
  // behind it.
  const islandRef = useRef<HTMLDivElement>(null);
  const [islandHeight, setIslandHeight] = useState(0);

  const [p, actions] = useShakaPlayer(videoRef, containerRef, { src, subtitles, audioLabels, subtitleLabels, onEnded, onPlaybackProgress, startAt, stageRef });

  const [chromeHidden, setChromeHidden] = useState(false);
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
  // True while a player menu is open — the fullscreen auto-hide stands down.
  const [menuOpen, setMenuOpen] = useState(false);
  // Caption styling is the viewer's, not the film's, so it lives beside the
  // other sticky preferences (`ah_pause_info`, `ah_quality`, `ah_audio`) and is
  // restored before the first frame.
  const [captionPrefs, setCaptionPrefs] = useState<CaptionPrefs>(loadCaptionPrefs);
  const patchCaptionPrefs = useCallback((patch: Partial<CaptionPrefs>) => {
    setCaptionPrefs(prev => {
      const next = { ...prev, ...patch };
      saveCaptionPrefs(next);
      return next;
    });
  }, []);
  // One right-hand panel at a time: the pause details overlay or the manual
  // chapter list. Chapters never open themselves.
  const [rightPanel, setRightPanel] = useState<'info' | 'chapters' | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Read inside the pause effect without making it a dependency — otherwise
  // closing the chapter list while paused would summon the details overlay.
  const rightPanelRef = useRef(rightPanel);
  useEffect(() => { rightPanelRef.current = rightPanel; });

  // Reset transient chrome state when the source changes (render-phase reset,
  // the React-sanctioned pattern for deriving state from a changed prop).
  const [prevSrc, setPrevSrc] = useState(src);
  if (prevSrc !== src) {
    setPrevSrc(src);
    setPlayedOnce(false);
    setPausePanelVisible(false);
    setPausePanelDismissed(false);
    setChromeHidden(false);
    setRightPanel(null);
    setMenuOpen(false);
  }

  if (p.playing && !playedOnce) setPlayedOnce(true);

  // Auto-hide the chrome — FULLSCREEN ONLY. Inline, the island is permanent.
  // An open menu suspends it: the menu lives inside the chrome.
  useEffect(() => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    if (p.fullscreen && p.playing && !p.buffering && !p.error && !menuOpen) {
      hideTimer.current = setTimeout(() => setChromeHidden(true), CHROME_HIDE_MS);
    }
    return () => {
      if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    };
  }, [p.playing, p.buffering, p.error, p.fullscreen, menuOpen]);

  // Leaving fullscreen always restores the chrome. Handled in the external
  // event (not an effect watching state) so it is a real subscription update.
  useEffect(() => {
    const onFs = () => {
      if (document.fullscreenElement) return;
      setChromeHidden(false);
      if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Pause panel delays ~2s so it appears for a real stop, not a hiccup (§9).
  useEffect(() => {
    if (p.playing || !p.loaded || !playedOnce || p.error || !info) return;
    if (rightPanelRef.current === 'chapters') return;
    const t = setTimeout(() => setPausePanelVisible(true), 2000);
    return () => clearTimeout(t);
  }, [p.playing, p.loaded, playedOnce, info, p.error]);

  // Buffering spinner waits ~400ms so a micro-stall doesn't flash. Owned by a
  // child that only mounts while buffering, so it resets by unmounting.
  const buffering = p.buffering && !p.error;

  const poke = useCallback(() => {
    setChromeHidden(false);
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    if (p.fullscreen && !p.error && p.playing && !p.buffering && !menuOpen) {
      hideTimer.current = setTimeout(() => setChromeHidden(true), CHROME_HIDE_MS);
    }
  }, [p.error, p.playing, p.buffering, p.fullscreen, menuOpen]);

  const dismissPausePanel = useCallback(() => {
    setPausePanelDismissed(true);
    setPausePanelVisible(false);
    setRightPanel(null);
  }, []);

  const toggleInfo = useCallback(() => {
    setPauseInfo(prev => {
      const next = !prev;
      try { localStorage.setItem('ah_pause_info', next ? '1' : '0'); } catch { /* noop */ }
      return next;
    });
    setPausePanelVisible(false);
    setPausePanelDismissed(false);
    setRightPanel(null);
  }, []);

  const toggleStats = useCallback(() => setShowStats(s => !s), []);

  const toggleChapters = useCallback(() => {
    setRightPanel(prev => {
      if (prev === 'chapters') return null;
      // Manual open supersedes the automatic pause overlay for this pause.
      setPausePanelVisible(false);
      return 'chapters';
    });
  }, []);

  const closeChapters = useCallback(() => setRightPanel(null), []);

  const { playPause, seek, skip, setVolume, toggleMute, setRate, toggleFullscreen, togglePip, selectQuality, selectSubtitle, selectAudio, getDiagnostics, retry } = actions;

  // ── Surface click: play/pause, but never on the first half of a double-click
  // (double-click is fullscreen — the old code toggled playback on its way there).
  const onSurfaceClick = useCallback(() => {
    if (p.error) return;
    if (clickTimer.current) return;
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null;
      playPause();
    }, CLICK_DELAY_MS);
  }, [p.error, playPause]);

  const onSurfaceDoubleClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    if (clickTimer.current) { clearTimeout(clickTimer.current); clickTimer.current = null; }
    toggleFullscreen();
  }, [toggleFullscreen]);

  useEffect(() => () => { if (clickTimer.current) clearTimeout(clickTimer.current); }, []);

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

      // A focused control owns Space/Enter, and an open menu owns its own keys —
      // without this, focusing Play and pressing Space toggled twice (net no-op).
      if (t && typeof t.closest === 'function') {
        const inMenu = t.closest('[role="option"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="slider"]');
        if (inMenu) return;
        if (t.closest('button, a, [role="button"]') && (e.key === ' ' || e.key === 'Enter')) return;
      }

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

  const showChrome = (!p.fullscreen || !chromeHidden) && !p.error && p.loaded;
  const showPlayBtn = !p.playing && !p.error && p.loaded;
  const hasChapters = !!chapters && chapters.length > 0;
  const chaptersOpen = rightPanel === 'chapters' && hasChapters;
  const showPanel = pauseInfo && pausePanelVisible && !pausePanelDismissed && !p.error && p.loaded && playedOnce && !!info && rightPanel !== 'chapters';
  const hideCursor = p.fullscreen && chromeHidden && p.playing;
  const isMobile = useCompact();

  // Captions follow the chrome. The island is measured only while it is
  // mounted, and drops back to 0 the moment it leaves — in fullscreen it
  // auto-hides, so the words settle lower instead of floating above nothing.
  useEffect(() => {
    const el = islandRef.current;
    if (!el) {
      setIslandHeight(0);
      return;
    }
    const read = () => setIslandHeight(el.offsetHeight || 0);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [showChrome]);

  useCaptionStyle(videoRef, captionPrefs, islandHeight, !!p.notice);

  // The shell is the fullscreen target and the flex row: the stage column plus,
  // when the chapter list is open on a wide screen, the panel as a real column
  // (so the video shrinks instead of being covered). On a narrow screen the
  // panel overlays the stage instead.
  const shellStyle: React.CSSProperties = {
    position: 'relative',
    display: 'flex',
    flexDirection: 'row',
    width: '100%',
    background: palette.void,
    overflow: 'hidden',
    cursor: hideCursor ? 'none' : 'default',
    ...(p.fullscreen || fit === 'stage'
      ? { height: '100%' }
      : { aspectRatio: '16 / 9', maxHeight: '85vh', margin: '0 auto' }),
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-roledescription="video player"
      aria-label={info?.title ? `Video player: ${info.title}` : 'Video player'}
      aria-busy={p.buffering || undefined}
      className="ah-player"
      style={shellStyle}
    >
      <div
        ref={stageRef}
        style={{ position: 'relative', flex: '1 1 auto', minWidth: 0, height: '100%', overflow: 'hidden' }}
        onClick={onSurfaceClick}
        onPointerMove={poke}
        onPointerDown={poke}
        onDoubleClick={onSurfaceDoubleClick}
      >
        <video
          ref={videoRef}
          poster={poster}
          playsInline
          preload="metadata"
          aria-label={info?.title}
          onContextMenu={(e) => e.preventDefault()}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: palette.void, pointerEvents: 'none' }}
        />

        <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', boxShadow: `inset 0 0 160px ${alpha(palette.void, 0.55)}` }} />

        {p.notice && (
          <div
            role="status"
            aria-live="polite"
            style={{
              position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: 14,
              background: alpha(palette.void, 0.86), color: palette.newsprint, padding: '8px 14px', borderRadius: radius.md,
              fontFamily: font.body, fontSize: 12, letterSpacing: '0.02em',
              border: `1px solid ${P.menuRule}`,
            }}
          >
            {p.notice}
          </div>
        )}

        {showStats && <PlayerStats getDiagnostics={getDiagnostics} />}

        {buffering && <DelayedSpinner />}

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
          <div role="alert" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, background: alpha(palette.void, 0.86) }}>
            <AlertTriangle size={26} color={P.playhead} />
            <div style={{ fontSize: 13, color: palette.newsprint, fontFamily: font.body, textAlign: 'center', maxWidth: 380 }}>{p.error}</div>
            <button
              onClick={retry}
              style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, background: P.playhead, color: palette.void, border: 'none', padding: '9px 18px', borderRadius: radius.md, cursor: 'pointer', fontFamily: font.body, fontSize: 12, fontWeight: 600, letterSpacing: '0.05em' }}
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
                  position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 20,
                  background: p.fullscreen
                    ? `linear-gradient(to top, ${alpha(palette.void, 0.6)} 0%, ${alpha(palette.void, 0.2)} 55%, transparent 100%)`
                    : `linear-gradient(to top, ${alpha(palette.void, 0.45)} 0%, ${alpha(palette.void, 0.12)} 60%, transparent 100%)`,
                  padding: p.fullscreen ? '64px 8px 6px' : '40px 8px 6px',
                }}
              >
                <div ref={islandRef}>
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
                    chaptersOpen={chaptersOpen}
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
                    onToggleChapters={toggleChapters}
                    captionPrefs={captionPrefs}
                    onCaptionPrefs={patchCaptionPrefs}
                    onMenuToggle={setMenuOpen}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* The chapter list is a sibling of the stage, so on a wide screen it is a
          real layout column and the video resizes to fit. Both panels stay
          mounted while closing so the exit transition can play. */}
      {hasChapters && (
        <ChaptersPanel
          open={chaptersOpen}
          overlay={isMobile}
          chapters={chapters}
          currentTime={p.currentTime}
          duration={p.duration}
          onSeek={seek}
          onClose={closeChapters}
        />
      )}

      {info && <PausePanel info={info} open={showPanel} onDismiss={dismissPausePanel} />}
    </div>
  );
}
