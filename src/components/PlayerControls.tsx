'use client';

import { useRef, useState, useEffect, useCallback } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize,
  RotateCcw, RotateCw, Settings, Activity, ChevronRight, Check,
} from 'lucide-react';
import { player as P, font } from '@/lib/tokens';

type Range = { start: number; end: number };

interface Props {
  playing: boolean;
  buffering: boolean;
  currentTime: number;
  duration: number;
  buffered: Range[];
  volume: number;
  muted: boolean;
  rate: number;
  fullscreen: boolean;
  pipSupported: boolean;
  pip: boolean;
  qualities: { height: number }[];
  qualityHeight: number;
  subtitles: { lang: string; label: string }[];
  activeSubtitle: string | null;
  audioTracks: { lang: string; label: string }[];
  activeAudio: string | null;
  statsOn: boolean;
  infoOn: boolean;
  onPlayPause: () => void;
  onSeek: (t: number) => void;
  onSkip: (d: number) => void;
  onVolume: (v: number) => void;
  onToggleMute: () => void;
  onRate: (r: number) => void;
  onToggleFullscreen: () => void;
  onTogglePip: () => void;
  onQuality: (h: number | null) => void;
  onSubtitle: (lang: string | null) => void;
  onAudio: (lang: string | null) => void;
  onToggleStats: () => void;
  onToggleInfo: () => void;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const fmt = (s: number) => {
  const v = !isFinite(s) || s < 0 ? 0 : s;
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const sec = Math.floor(v % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
};

const iconBtn: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  padding: 4, display: 'flex', alignItems: 'center', justifyContent: 'center',
  color: P.icon, transition: 'color 0.15s',
};

/* ── Scrubber ── */
function Scrubber({ value, buffered, duration, onSeek }: { value: number; buffered: Range[]; duration: number; onSeek: (t: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const frac = (clientX: number) => {
    const el = ref.current; if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  };

  const shown = drag !== null ? drag : value;
  const pct = duration > 0 ? clamp(shown / duration, 0, 1) : 0;
  const buzz = drag !== null ? drag : (hover ?? shown);

  return (
    <div
      ref={ref}
      role="slider" aria-label="Seek"
      aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(shown)}
      tabIndex={0}
      style={{ position: 'relative', height: 18, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none', flex: 1 }}
      onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const f = frac(e.clientX); setDrag(f * duration); onSeek(f * duration); }}
      onPointerMove={(e) => { if (!ref.current) return; const f = frac(e.clientX); if (drag !== null) { setDrag(f * duration); onSeek(f * duration); } else setHover(f * duration); }}
      onPointerUp={() => setDrag(null)}
      onPointerLeave={() => { if (drag === null) setHover(null); }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); onSeek(shown - 5); }
        if (e.key === 'ArrowRight') { e.preventDefault(); onSeek(shown + 5); }
      }}
    >
      <div style={{ position: 'absolute', left: 0, right: 0, height: 2, background: P.track, borderRadius: 1 }}>
        {buffered.map((r, i) => (<div key={i} style={{ position: 'absolute', left: `${(r.start / duration) * 100}%`, width: `${((r.end - r.start) / duration) * 100}%`, height: '100%', background: P.buffered }} />))}
        <div style={{ position: 'absolute', left: 0, width: `${pct * 100}%`, height: '100%', background: P.playhead }} />
      </div>
      {(hover !== null || drag !== null) && (
        <div style={{ position: 'absolute', left: `calc(${((buzz / duration) * 100).toFixed(2)}% - 0px)`, top: 1, width: 1, height: 16, background: P.iconActive, opacity: 0.5 }} />
      )}
    </div>
  );
}

/* ── Volume slider (expand on click) ── */
function VolumeControl({ value, muted, onVolume, onToggleMute }: { value: number; muted: boolean; onVolume: (v: number) => void; onToggleMute: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const collapseTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const setFromEvent = (clientX: number) => {
    const el = ref.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    onVolume(clamp((clientX - rect.left) / rect.width, 0, 1));
  };

  const startCollapse = () => {
    clearTimeout(collapseTimer.current);
    collapseTimer.current = setTimeout(() => setExpanded(false), 1500);
  };

  const handleSpeakerClick = () => {
    if (expanded) { onToggleMute(); startCollapse(); }
    else { setExpanded(true); startCollapse(); }
  };

  // reset collapse timer on any volume interaction
  useEffect(() => { return () => clearTimeout(collapseTimer.current); }, []);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={handleSpeakerClick} className="ah-ctl" style={iconBtn}>
        {muted || value === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
      </button>
      <div
        ref={ref}
        role="slider" aria-label="Volume" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}
        style={{
          width: expanded ? 56 : 0, overflow: 'hidden', transition: 'width 0.2s ease',
          height: 20, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none',
        }}
        onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setDrag(true); setFromEvent(e.clientX); startCollapse(); }}
        onPointerMove={(e) => { if (drag) { setFromEvent(e.clientX); startCollapse(); } }}
        onPointerUp={() => setDrag(false)}
      >
        <div style={{ width: '100%', height: 2, background: P.track, borderRadius: 1, position: 'relative' }}>
          <div style={{ position: 'absolute', left: 0, height: '100%', width: `${value * 100}%`, background: P.icon, opacity: 0.5 }} />
        </div>
      </div>
    </div>
  );
}

/* ── Settings drawer (accordion) ── */
type SettingsCategory = 'speed' | 'quality' | 'subtitles' | 'audio' | 'pip' | 'stats' | null;

function SettingsDrawer(props: Props) {
  const { rate, onRate, qualities, qualityHeight, onQuality,
    subtitles, activeSubtitle, onSubtitle,
    audioTracks, activeAudio, onAudio,
    pipSupported, pip, onTogglePip,
    statsOn, onToggleStats, infoOn, onToggleInfo } = props;
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<SettingsCategory>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const openMenu = () => { clearTimeout(timer.current); setOpen(true); };
  const closeMenu = () => { timer.current = setTimeout(() => { setOpen(false); setCategory(null); }, 300); };

  const pick = (c: SettingsCategory) => { setCategory(category === c ? null : c); };

  const itemBtn: React.CSSProperties = {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    width: '100%', textAlign: 'left', padding: '7px 14px', fontSize: 11,
    background: 'none', border: 'none', cursor: 'pointer', fontFamily: font.body,
    color: P.menuInactive, transition: 'color 0.15s',
  };

  const optionBtn = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 8,
    width: '100%', textAlign: 'left', padding: '5px 14px 5px 28px', fontSize: 11,
    background: 'none', border: 'none', cursor: 'pointer', fontFamily: font.body,
    color: active ? P.menuActive : P.menuInactive, transition: 'color 0.15s',
  });

  const divider = <div style={{ height: 1, background: P.menuBorder, margin: '2px 0' }} />;

  const backRow = (
    <button style={{ ...itemBtn, justifyContent: 'flex-start', gap: 6, color: P.menuActive, fontWeight: 600 }} onClick={() => setCategory(null)}>
      <ChevronRight size={10} style={{ transform: 'rotate(180deg)' }} /> Back
    </button>
  );

  return (
    <div style={{ position: 'relative' }} onMouseEnter={openMenu} onMouseLeave={closeMenu}>
      <button aria-label="Settings" aria-expanded={open} className="ah-ctl" style={iconBtn}>
        <Settings size={13} />
      </button>
      {open && (
        <div style={{
          position: 'absolute', bottom: '100%', marginBottom: 6, right: 0,
          background: P.menuBg, border: `1px solid ${P.menuBorder}`,
          padding: '5px 0', minWidth: 180, fontFamily: font.body, fontSize: 11,
        }}>
          {category === null ? (
            <>
              <button style={itemBtn} onClick={() => pick('speed')}>Speed <span style={{ color: P.time, fontSize: 10 }}>{rate === 1 ? '1×' : rate + '×'}</span></button>
              {divider}
              <button style={itemBtn} onClick={() => pick('quality')}>Quality <span style={{ color: P.time, fontSize: 10 }}>{qualityHeight === -1 ? 'Auto' : qualityHeight + 'p'}</span></button>
              {subtitles.length > 0 && (<>{divider}<button style={itemBtn} onClick={() => pick('subtitles')}>Subtitles <span style={{ color: P.time, fontSize: 10 }}>{activeSubtitle ? subtitles.find(s => s.lang === activeSubtitle)?.label ?? 'On' : 'Off'}</span></button></>)}
              {audioTracks.length > 0 && (<>{divider}<button style={itemBtn} onClick={() => pick('audio')}>Audio <span style={{ color: P.time, fontSize: 10 }}>{activeAudio ? audioTracks.find(a => a.lang === activeAudio)?.label ?? 'On' : 'Default'}</span></button></>)}
              {pipSupported && (<>{divider}<button style={itemBtn} onClick={onTogglePip}>Picture-in-Picture <span style={{ color: P.time, fontSize: 10 }}>{pip ? 'On' : 'Off'}</span></button></>)}
              {divider}
              <button style={itemBtn} onClick={onToggleInfo}>Details overlay <span style={{ color: P.time, fontSize: 10 }}>{infoOn ? 'On' : 'Off'}</span></button>
              {divider}
              <button style={itemBtn} onClick={onToggleStats}>Stats <span style={{ color: P.time, fontSize: 10 }}>{statsOn ? 'On' : 'Off'}</span></button>
            </>
          ) : category === 'speed' ? (
            <>
              {backRow}
              {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map(r => (
                <button key={r} style={optionBtn(rate === r)} onClick={() => onRate(r)}>
                  <span style={{ width: 14, display: 'inline-flex' }}>{rate === r && <Check size={12} />}</span>
                  {r === 1 ? '1×' : r + '×'}
                </button>
              ))}
            </>
          ) : category === 'quality' ? (
            <>
              {backRow}
              <button style={optionBtn(qualityHeight === -1)} onClick={() => onQuality(null)}><span style={{ width: 14, display: 'inline-flex' }}>{qualityHeight === -1 && <Check size={12} />}</span>Auto</button>
              {qualities.map(q => (<button key={q.height} style={optionBtn(qualityHeight === q.height)} onClick={() => onQuality(q.height)}><span style={{ width: 14, display: 'inline-flex' }}>{qualityHeight === q.height && <Check size={12} />}</span>{q.height}p</button>))}
            </>
          ) : category === 'subtitles' ? (
            <>
              {backRow}
              <button style={optionBtn(!activeSubtitle)} onClick={() => onSubtitle(null)}><span style={{ width: 14, display: 'inline-flex' }}>{!activeSubtitle && <Check size={12} />}</span>Off</button>
              {subtitles.map(t => (<button key={t.lang} style={optionBtn(activeSubtitle === t.lang)} onClick={() => onSubtitle(t.lang)}><span style={{ width: 14, display: 'inline-flex' }}>{activeSubtitle === t.lang && <Check size={12} />}</span>{t.label}</button>))}
            </>
          ) : category === 'audio' ? (
            <>
              {backRow}
              <button style={optionBtn(!activeAudio)} onClick={() => onAudio(null)}><span style={{ width: 14, display: 'inline-flex' }}>{!activeAudio && <Check size={12} />}</span>Default</button>
              {audioTracks.map(t => (<button key={t.lang} style={optionBtn(activeAudio === t.lang)} onClick={() => onAudio(t.lang)}><span style={{ width: 14, display: 'inline-flex' }}>{activeAudio === t.lang && <Check size={12} />}</span>{t.label}</button>))}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

/* ── Main controls ── */
export default function PlayerControls(props: Props) {
  const { playing, buffering, currentTime, duration, buffered, volume, muted,
    fullscreen,
    onPlayPause, onSeek, onSkip, onVolume, onToggleMute, onToggleFullscreen } = props;

  return (
    <div onClick={(e) => e.stopPropagation()} style={{ userSelect: 'none', fontFamily: font.body }}>

      {/* ── island bar ── */}
      <div style={{
        margin: '0 10px 8px',
        padding: '4px 10px 6px 14px',
        background: P.island,
        border: `1px solid ${P.border}`,
        borderRadius: 8,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}>

        {/* ── scrubber inside island, top ── */}
        <Scrubber value={currentTime} duration={duration} buffered={buffered} onSeek={onSeek} />

        {/* ── transport row ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 1 }}>

          {/* left: transport */}
          <button aria-label="Rewind 10s" title="Back 10s" onClick={() => onSkip(-10)} className="ah-ctl" style={iconBtn}>
            <RotateCcw size={14} />
          </button>
          <button aria-label={playing ? 'Pause' : 'Play'} onClick={onPlayPause} className="ah-ctl" style={{ ...iconBtn, padding: 6 }}>
            {playing ? <Pause size={16} /> : <Play size={16} fill={P.icon} />}
          </button>
          <button aria-label="Forward 10s" title="Forward 10s" onClick={() => onSkip(10)} className="ah-ctl" style={iconBtn}>
            <RotateCw size={14} />
          </button>

          {/* time */}
          <div style={{
            fontFamily: font.mono, fontSize: 11, color: P.time,
            letterSpacing: '0.04em', marginLeft: 4, fontVariantNumeric: 'tabular-nums',
          }}>
            {fmt(currentTime)}<span style={{ color: P.track }}> / {fmt(duration)}</span>
          </div>

          {/* buffering */}
          {buffering && (
            <span style={{ fontFamily: font.mono, fontSize: 9, color: P.playhead, letterSpacing: '0.08em', textTransform: 'uppercase', marginLeft: 4 }}>buffering</span>
          )}

          <div style={{ flex: 1 }} />

          {/* right: volume */}
          <VolumeControl value={muted ? 0 : volume} muted={muted} onVolume={onVolume} onToggleMute={onToggleMute} />

          {/* right: settings */}
          <SettingsDrawer {...props} />

          {/* right: fullscreen */}
          <button aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} onClick={onToggleFullscreen} className="ah-ctl" style={iconBtn}>
            {fullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
          </button>

        </div>
      </div>
    </div>
  );
}