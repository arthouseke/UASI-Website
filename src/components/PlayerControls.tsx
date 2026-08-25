'use client';

import { useRef, useState } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize,
  RotateCcw, RotateCw, PictureInPicture2, Gauge, Captions, Info, Activity,
} from 'lucide-react';

const C = {
  text: '#EDE6D6',
  accent: '#E8362F',
  track: 'rgba(237,230,214,0.14)',
  buffered: 'rgba(237,230,214,0.32)',
  faint: 'rgba(237,230,214,0.55)',
};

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

const CTA_STYLE: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer', color: C.text, padding: 6,
  display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 4,
};

function Scrubber({ value, buffered, duration, onSeek }: { value: number; buffered: Range[]; duration: number; onSeek: (t: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const frac = (clientX: number) => {
    const el = ref.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  };

  const shown = drag !== null ? drag : value;
  const pct = duration > 0 ? clamp(shown / duration, 0, 1) : 0;
  const isActive = drag !== null || hover !== null;
  const buzz = drag !== null ? drag : (hover !== null ? hover : shown);

  return (
    <div
      ref={ref}
      role="slider"
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(shown)}
      tabIndex={0}
      style={{ position: 'relative', height: 20, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none', marginBottom: 1 }}
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        const f = frac(e.clientX);
        setDrag(f * duration);
        onSeek(f * duration);
      }}
      onPointerMove={(e) => {
        if (!ref.current) return;
        const f = frac(e.clientX);
        if (drag !== null) {
          setDrag(f * duration);
          onSeek(f * duration);
        } else {
          setHover(f * duration);
        }
      }}
      onPointerUp={(e) => {
        const f = frac(e.clientX);
        onSeek(f * duration);
        setDrag(null);
      }}
      onPointerLeave={() => { if (drag === null) setHover(null); }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') onSeek(clamp(shown + 5, 0, duration));
        if (e.key === 'ArrowLeft') onSeek(clamp(shown - 5, 0, duration));
      }}
    >
      <div style={{ position: 'absolute', left: 0, right: 0, height: 3, background: C.track, borderRadius: 2 }} />
      {buffered.map((r, i) => (
        <div key={i} style={{
          position: 'absolute', top: 0, height: 3, borderRadius: 2,
          left: `${duration > 0 ? (r.start / duration) * 100 : 0}%`,
          width: `${duration > 0 ? Math.max(0, ((r.end - r.start) / duration) * 100) : 0}%`,
          background: C.buffered,
        }} />
      ))}
      <div style={{
        position: 'absolute', top: 0, height: 3, borderRadius: 2,
        width: `${pct * 100}%`, background: C.accent, boxShadow: '0 0 8px rgba(45,95,232,0.7)',
      }} />
      <div style={{
        position: 'absolute', top: '50%', left: `${pct * 100}%`,
        width: isActive ? 13 : 11, height: isActive ? 13 : 11,
        borderRadius: '50%', background: C.text, transform: 'translate(-50%, -50%)',
        boxShadow: '0 0 0 4px rgba(0,0,0,0.35)', transition: 'width 0.12s, height 0.12s',
      }} />
      {isActive && buzz > 0 && (
        <div style={{
          position: 'absolute', top: -30, left: `${clamp((buzz / (duration || 1)) * 100, 0, 100)}%`,
          transform: 'translateX(-50%)', background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
          padding: '2px 7px', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", color: C.text, whiteSpace: 'nowrap', pointerEvents: 'none',
        }}>{fmt(buzz)}</div>
      )}
    </div>
  );
}

function VolumeSlider({ value, onVolume }: { value: number; onVolume: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const frac = (clientX: number) => {
    const el = ref.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  };
  return (
    <div
      ref={ref}
      role="slider"
      aria-label="Volume"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      tabIndex={0}
      style={{ position: 'relative', width: 72, height: 20, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none' }}
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        onVolume(frac(e.clientX));
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1) onVolume(frac(e.clientX));
      }}
    >
      <div style={{ position: 'absolute', left: 0, right: 0, height: 3, background: C.track, borderRadius: 2 }} />
      <div style={{ position: 'absolute', left: 0, height: 3, width: `${value * 100}%`, background: C.accent, borderRadius: 2 }} />
      <div style={{ position: 'absolute', left: `${value * 100}%`, top: '50%', width: 11, height: 11, borderRadius: '50%', background: C.text, transform: 'translate(-50%, -50%)', boxShadow: '0 0 0 3px rgba(0,0,0,0.3)' }} />
    </div>
  );
}

const MENU_STYLE: React.CSSProperties = {
  position: 'absolute', bottom: 'calc(100% + 10px)', right: 0, minWidth: 124, background: '#161616',
  border: '1px solid rgba(255,255,255,0.1)', padding: 4, zIndex: 30, boxShadow: '0 12px 30px rgba(0,0,0,0.45)',
};

function MenuItem({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="ah-ctl"
      style={{
        display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer',
        padding: '7px 10px', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11.5, letterSpacing: '0.03em',
        color: active ? C.text : C.faint, whiteSpace: 'nowrap', borderRadius: 3,
      }}
    >{label}</button>
  );
}

function QualityMenu({ qualities, value, onSelect }: { qualities: { height: number }[]; value: number; onSelect: (h: number | null) => void }) {
  const [open, setOpen] = useState(false);
  if (qualities.length === 0) return null;
  const label = value > 0 ? `${value}p` : 'Auto';
  return (
    <div style={{ position: 'relative' }}>
      <button
        aria-label="Quality"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="ah-ctl"
        style={{ ...CTA_STYLE, gap: 5, fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", letterSpacing: '0.04em', color: C.text, background: open ? 'rgba(255,255,255,0.06)' : 'none' }}
      >
        <Gauge size={15} /> {label}
      </button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0 }} onClick={() => setOpen(false)} />
          <div style={MENU_STYLE}>
            <MenuItem label="Auto" active={value <= 0} onClick={() => { onSelect(null); setOpen(false); }} />
            {qualities.map(q => (
              <MenuItem key={q.height} label={`${q.height}p`} active={value === q.height} onClick={() => { onSelect(q.height); setOpen(false); }} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function RateMenu({ value, onSelect }: { value: number; onSelect: (r: number) => void }) {
  const [open, setOpen] = useState(false);
  const options = [0.5, 0.75, 1, 1.25, 1.5, 2];
  return (
    <div style={{ position: 'relative' }}>
      <button
        aria-label="Playback speed"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="ah-ctl"
        style={{ ...CTA_STYLE, fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", letterSpacing: '0.04em', color: C.text, background: open ? 'rgba(255,255,255,0.06)' : 'none' }}
      >
        {value}x
      </button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0 }} onClick={() => setOpen(false)} />
          <div style={{ ...MENU_STYLE, minWidth: 82 }}>
            {options.map(r => (
              <MenuItem key={r} label={`${r}x`} active={value === r} onClick={() => { onSelect(r); setOpen(false); }} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function SubtitleMenu({ tracks, value, onSelect }: { tracks: { lang: string; label: string }[]; value: string | null; onSelect: (lang: string | null) => void }) {
  const [open, setOpen] = useState(false);
  if (tracks.length === 0) return null;
  return (
    <div style={{ position: 'relative' }}>
      <button
        aria-label="Subtitles"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="ah-ctl"
        title="Subtitles"
        style={{ ...CTA_STYLE, background: open ? 'rgba(255,255,255,0.06)' : 'none' }}
      >
        <Captions size={16} />
      </button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0 }} onClick={() => setOpen(false)} />
          <div style={{ ...MENU_STYLE, minWidth: 148 }}>
            <MenuItem label="Off" active={!value} onClick={() => { onSelect(null); setOpen(false); }} />
            {tracks.map(t => (
              <MenuItem key={t.lang} label={t.label} active={value === t.lang} onClick={() => { onSelect(t.lang); setOpen(false); }} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function PlayerControls(props: Props) {
  const { playing, buffering, currentTime, duration, buffered, volume, muted, rate,
    fullscreen, pipSupported, pip, qualities, qualityHeight,
    subtitles, activeSubtitle, statsOn, infoOn,
    onPlayPause, onSeek, onSkip, onVolume, onToggleMute, onRate, onToggleFullscreen,
    onTogglePip, onQuality, onSubtitle, onToggleStats, onToggleInfo } = props;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{ width: '100%', padding: '0 14px 8px', fontFamily: "'Hanken Grotesk', sans-serif", userSelect: 'none' }}
    >
      <Scrubber value={currentTime} duration={duration} buffered={buffered} onSeek={onSeek} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 1 }}>
        <button aria-label={playing ? 'Pause' : 'Play'} onClick={onPlayPause} className="ah-ctl" style={{ ...CTA_STYLE, color: C.text }}>
          {playing ? <Pause size={18} /> : <Play size={18} fill={C.text} />}
        </button>
        <button aria-label="Rewind 10 seconds" title="Back 10s (j)" onClick={() => onSkip(-10)} className="ah-ctl" style={CTA_STYLE}>
          <RotateCcw size={15} />
        </button>
        <button aria-label="Forward 10 seconds" title="Forward 10s (l)" onClick={() => onSkip(10)} className="ah-ctl" style={CTA_STYLE}>
          <RotateCw size={15} />
        </button>
        <div style={{ fontSize: 11, color: C.faint, letterSpacing: '0.04em', margin: '0 6px 0 2px', minWidth: 84, fontVariantNumeric: 'tabular-nums' }}>
          {fmt(currentTime)}<span style={{ color: 'rgba(237,230,214,0.35)' }}> / {fmt(duration)}</span>
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button aria-label={muted ? 'Unmute' : 'Mute'} title="Mute (m)" onClick={onToggleMute} className="ah-ctl" style={CTA_STYLE}>
            {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <VolumeSlider value={muted ? 0 : volume} onVolume={onVolume} />
        </div>
        <div style={{ width: 8 }} />
        <RateMenu value={rate} onSelect={onRate} />
        <QualityMenu qualities={qualities} value={qualityHeight} onSelect={onQuality} />
        <SubtitleMenu tracks={subtitles} value={activeSubtitle} onSelect={onSubtitle} />
        <button aria-label="Player stats" title="Player stats (n)" onClick={onToggleStats} className={statsOn ? 'ah-ctl ah-ctl-on' : 'ah-ctl ah-ctl-inactive'} style={{ ...CTA_STYLE, color: statsOn ? C.text : undefined }}>
          <Activity size={16} />
        </button>
        <button aria-label="Pause info panel" title="Info on pause (i)" onClick={onToggleInfo} className={infoOn ? 'ah-ctl ah-ctl-on' : 'ah-ctl ah-ctl-inactive'} style={{ ...CTA_STYLE, color: infoOn ? C.text : undefined }}>
          <Info size={16} />
        </button>
        {pipSupported && (
          <button aria-label={pip ? 'Exit picture-in-picture' : 'Picture-in-picture'} onClick={onTogglePip} className="ah-ctl" style={CTA_STYLE}>
            <PictureInPicture2 size={16} />
          </button>
        )}
        <button aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} title="Fullscreen (f)" onClick={onToggleFullscreen} className="ah-ctl" style={CTA_STYLE}>
          {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
        </button>
      </div>
      {buffering && (
        <div style={{ textAlign: 'center', fontSize: 10, color: C.faint, letterSpacing: '0.08em', marginTop: 4 }}>buffering&hellip;</div>
      )}
    </div>
  );
}