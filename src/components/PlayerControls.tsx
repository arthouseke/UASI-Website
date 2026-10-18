'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize,
  RotateCcw, RotateCw, Settings, ChevronRight, Check,
} from 'lucide-react';
import { player as P, font, palette, alpha, radius } from '@/lib/tokens';

type Range = { start: number; end: number };

/** A chapter marker: `time` in seconds, optional label for tooltips/future listings. */
export type Chapter = { time: number; label?: string };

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
  fullscreenSupported: boolean;
  pipSupported: boolean;
  pip: boolean;
  qualities: { height: number }[];
  qualityHeight: number;
  chapters?: Chapter[];
  subtitles: { key?: string; lang: string; label: string; side?: boolean }[];
  activeSubtitle: string | null;
  audioTracks: { key: string; lang: string; kind: string; label: string }[];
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

/* ── Ticket-stub chip treatment (§5) — one shared visual language ── */
const chipBase: React.CSSProperties = {
  background: 'none', cursor: 'pointer',
  border: `1px solid ${alpha(palette.smoke, 0.4)}`,
  color: palette.smoke,
  fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em',
  padding: '3px 8px', borderRadius: radius.md, lineHeight: 1.5,
  transition: 'color 0.15s, border-color 0.15s',
};
/* ── Scrubber ── */
function Scrubber({ value, buffered, duration, chapters, onSeek }: { value: number; buffered: Range[]; duration: number; chapters: Chapter[]; onSeek: (t: number) => void }) {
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
      {/* buffered fill — Newsprint @ 0.5 */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', transform: 'translateY(-50%)', height: 2, background: P.track, borderRadius: 1 }}>
        {buffered.map((r, i) => (<div key={i} style={{ position: 'absolute', left: `${(r.start / duration) * 100}%`, width: `${((r.end - r.start) / duration) * 100}%`, height: '100%', background: alpha(palette.newsprint, 0.5) }} />))}
      </div>

      {/* chapter markers — data-driven, positioned at real timestamps (§7); never decorative ticks */}
      {duration > 0 && chapters.map((c, i) => (
        <div key={i} title={c.label} style={{ position: 'absolute', left: `${(c.time / duration) * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 2, height: 8, background: alpha(palette.newsprint, 0.55), borderRadius: 1 }} />
      ))}

      {/* playhead — Riso Red, 2px, taller than chapter ticks */}
      <div style={{ position: 'absolute', left: `${pct * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 2, height: 14, background: P.playhead, borderRadius: 1 }} />

      {(hover !== null || drag !== null) && (
        <div style={{ position: 'absolute', left: `${(buzz / duration) * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 1, height: 16, background: P.iconActive, opacity: 0.5 }} />
      )}
    </div>
  );
}

/* ── Volume slider (expand on click) — behavior unchanged, moved into left zone ── */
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

  useEffect(() => { return () => clearTimeout(collapseTimer.current); }, []);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={handleSpeakerClick} className="ah-ctl" style={iconBtn}>
        {muted || value === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
      </button>
      <div
        ref={ref}
        role="slider" 
        aria-label="Volume" 
        aria-valuemin={0} 
        aria-valuemax={100} 
        aria-valuenow={Math.round(value * 100)}
        tabIndex={0}
        style={{
          width: expanded ? 56 : 0, overflow: 'hidden', transition: 'inline-size 0.2s ease',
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
/* ── Ticket-stub chip popover (§5) — shared treatment for EN / CC / 1080P ── */
function TicketChip({ label, open, onToggle, ariaLabel, children }: {
  label: string; open: boolean; onToggle: () => void;
  ariaLabel: string; children: React.ReactNode;
}) {
  const [hov, setHov] = useState(false);
  return (
    <div style={{ position: 'relative' }} data-ah-chip>
      <button
        aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel}
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        className="ah-ctl"
        style={{
          ...chipBase,
          textTransform: 'uppercase',
          color: hov ? P.iconActive : palette.smoke,
          borderColor: hov ? alpha(palette.smoke, 0.7) : alpha(palette.smoke, 0.4),
        }}
      >
        {label}
      </button>
      {open && (
        <div role="listbox" aria-label={ariaLabel} style={{
          position: 'absolute', bottom: 'calc(100% + 6px)', right: 0, zIndex: 30,
          background: P.menuBg, border: `1px solid ${P.menuBorder}`, borderRadius: radius.md,
          padding: 4, minWidth: 140,
          fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em',
        }}>
          {children}
        </div>
      )}
    </div>
  );
}

/* ── Single option inside a ticket chip popover ── */
function ChipOption({ active, onSelect, children }: { active: boolean; onSelect: () => void; children: React.ReactNode }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      role="option" aria-selected={active}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left',
        background: 'none', border: 'none', cursor: 'pointer', padding: '6px 8px',
        fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em',
        color: active ? P.menuActive : hov ? P.menuActive : P.menuInactive,
        transition: 'color 0.15s',
      }}
    >
      <span style={{ width: 14, display: 'inline-flex' }}>{active && <Check size={12} />}</span>
      {children}
    </button>
  );
}
/* ── Settings drawer (hover-open; secondary-only after §6 removes quality/subs/audio) ── */
type SettingsCategory = 'speed' | null;

function SettingsDrawer(props: Props) {
  const { rate, onRate, pipSupported, pip, onTogglePip, statsOn, onToggleStats, infoOn, onToggleInfo } = props;
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<SettingsCategory>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const openMenu = () => { clearTimeout(timer.current); setOpen(true); };
  const closeMenu = () => { timer.current = setTimeout(() => { setOpen(false); setCategory(null); }, 300); };

  const pick = (c: SettingsCategory) => setCategory(category === c ? null : c);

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
              <button 
                style={itemBtn} 
                onClick={() => pick('speed')}
                aria-expanded={category === 'speed'}
                aria-current={rate !== 1 ? 'true' : undefined}
              >
                Speed <span style={{ color: P.time, fontSize: 10 }}>{rate === 1 ? '1×' : rate + '×'}</span>
              </button>
              {divider}
              {pipSupported && (
                <>
                  <button 
                    style={itemBtn} 
                    onClick={onTogglePip}
                    aria-current={pip ? 'true' : undefined}
                  >
                    Picture-in-Picture <span style={{ color: P.time, fontSize: 10 }}>{pip ? 'On' : 'Off'}</span>
                  </button>
                  {divider}
                </>
              )}
              <button 
                style={itemBtn} 
                onClick={onToggleInfo}
                aria-current={infoOn ? 'true' : undefined}
              >
                Details overlay <span style={{ color: P.time, fontSize: 10 }}>{infoOn ? 'On' : 'Off'}</span>
              </button>
              {divider}
              <button 
                style={itemBtn} 
                onClick={onToggleStats}
                aria-current={statsOn ? 'true' : undefined}
              >
                Stats <span style={{ color: P.time, fontSize: 10 }}>{statsOn ? 'On' : 'Off'}</span>
              </button>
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
          ) : null}
        </div>
      )}
    </div>
  );
}
/* ── Main controls ── */
export default function PlayerControls(props: Props) {
  const { playing, buffering, currentTime, duration, buffered, volume, muted,
    fullscreen, fullscreenSupported,
    chapters = [], subtitles, activeSubtitle, audioTracks, activeAudio,
    qualities, qualityHeight,
    onPlayPause, onSeek, onSkip, onVolume, onToggleMute, onToggleFullscreen } = props;

  // Single open ticket-chip popover at a time.
  const [openChip, setOpenChip] = useState<'audio' | 'subs' | 'quality' | null>(null);

  // Close an open chip popover on an outside pointer-down. Guard by containment
  // (rather than relying on stopPropagation): React delegates at the root, which
  // in the App Router is `document` itself, so a document listener and React's
  // handler sit on the SAME target — stopPropagation can't stop it, and the popover
  // would unmount on pointer-down before the option's click ever fires.
  useEffect(() => {
    if (!openChip) return;
    const close = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || !target.closest('[data-ah-chip]')) setOpenChip(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [openChip]);

  const hasChapters = chapters.length > 0;

  // Chapter nav: previous = last chapter strictly before now; next = first strictly after.
  const prevChapter = hasChapters ? [...chapters].reverse().find(c => c.time < currentTime - 0.5) : undefined;
  const nextChapter = hasChapters ? chapters.find(c => c.time > currentTime + 0.5) : undefined;

  return (
    <div onClick={(e) => e.stopPropagation()} style={{ userSelect: 'none', fontFamily: font.body }}>

      {/* ── island bar ── */}
      <div style={{
        margin: '0 10px 8px',
        padding: '4px 10px 6px 14px',
        background: P.island,
        border: `1px solid ${P.border}`,
        borderRadius: radius.md,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}>

        {/* ── scrubber inside island, top ── */}
        <Scrubber value={currentTime} duration={duration} buffered={buffered} chapters={chapters} onSeek={onSeek} />

        {/* ── three-zone transport row (§2) ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 1 }}>

          {/* left zone: timecode + buffering + volume */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <div style={{
              fontFamily: font.mono, fontSize: 11, color: P.time,
              letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
            }}>
              {fmt(currentTime)}<span style={{ color: P.track }}> / {fmt(duration)}</span>
            </div>
            {buffering && (
              <span style={{ fontFamily: font.mono, fontSize: 9, color: P.playhead, letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>buffering</span>
            )}
            <VolumeControl value={muted ? 0 : volume} muted={muted} onVolume={onVolume} onToggleMute={onToggleMute} />
          </div>

          <div style={{ flex: 1 }} />

          {/* center zone: chapter nav / play / chapter nav (fallback: ±10s when no chapters) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {hasChapters ? (
              <button aria-label="Previous chapter" title="Previous chapter" onClick={() => prevChapter && onSeek(prevChapter.time)} disabled={!prevChapter} className="ah-ctl" style={{ ...iconBtn, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em', color: prevChapter ? P.icon : alpha(palette.smoke, 0.35), cursor: prevChapter ? 'pointer' : 'default' }}>
                ‹CH
              </button>
            ) : (
              <button aria-label="Rewind 10s" title="Back 10s" onClick={() => onSkip(-10)} className="ah-ctl" style={iconBtn}>
                <RotateCcw size={14} />
              </button>
            )}

            <button aria-label={playing ? 'Pause' : 'Play'} onClick={onPlayPause} className="ah-ctl" style={{ ...iconBtn, padding: 6, color: P.iconActive }}>
              {playing ? <Pause size={20} /> : <Play size={20} fill={P.centerPlay} color={P.centerPlay} style={{ marginLeft: 2 }} />}
            </button>

            {hasChapters ? (
              <button aria-label="Next chapter" title="Next chapter" onClick={() => nextChapter && onSeek(nextChapter.time)} disabled={!nextChapter} className="ah-ctl" style={{ ...iconBtn, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em', color: nextChapter ? P.icon : alpha(palette.smoke, 0.35), cursor: nextChapter ? 'pointer' : 'default' }}>
                CH›
              </button>
            ) : (
              <button aria-label="Forward 10s" title="Forward 10s" onClick={() => onSkip(10)} className="ah-ctl" style={iconBtn}>
                <RotateCw size={14} />
              </button>
            )}
          </div>

          <div style={{ flex: 1 }} />

          {/* right zone: ticket-stub chips + settings + fullscreen */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {/* Audio chip — only when MORE than one unique language (§5) */}
            {audioTracks.length > 1 && (
              <TicketChip
                label={activeAudio ? (audioTracks.find(function (a) { return a.key === activeAudio; })?.label ?? 'AUTO') : 'AUTO'}
                open={openChip === 'audio'}
                onToggle={() => setOpenChip(openChip === 'audio' ? null : 'audio')}
                ariaLabel="Audio track"
              >
                <ChipOption active={!activeAudio} onSelect={() => { props.onAudio(null); setOpenChip(null); }}>Default</ChipOption>
                {audioTracks.map(t => (
                  <ChipOption key={t.key} active={activeAudio === t.key} onSelect={function () { props.onAudio(t.key); setOpenChip(null); }}>{t.label}</ChipOption>
                ))}
              </TicketChip>
            )}

            {/* Subtitles chip — shows when at least one track exists (in-band or sidecar) */}
            {subtitles.length > 0 && (
              <TicketChip
                label="CC"
                open={openChip === 'subs'}
                onToggle={() => setOpenChip(openChip === 'subs' ? null : 'subs')}
                ariaLabel="Subtitles"
              >
                <ChipOption active={!activeSubtitle} onSelect={() => { props.onSubtitle(null); setOpenChip(null); }}>Off</ChipOption>
                {subtitles.map(t => (
                  <ChipOption key={t.key ?? t.lang} active={activeSubtitle === (t.key ?? t.lang)} onSelect={function () { props.onSubtitle(t.key ?? t.lang); setOpenChip(null); }}>{t.label}</ChipOption>
                ))}
              </TicketChip>
            )}

            {/* Quality chip — only when more than one selectable rung beyond Auto (§5) */}
            {qualities.length >= 2 && (
              <TicketChip
                label={qualityHeight === -1 ? 'AUTO' : `${qualityHeight}P`}
                open={openChip === 'quality'}
                onToggle={() => setOpenChip(openChip === 'quality' ? null : 'quality')}
                ariaLabel="Quality"
              >
                <ChipOption active={qualityHeight === -1} onSelect={() => { props.onQuality(null); setOpenChip(null); }}>Auto</ChipOption>
                {qualities.map(q => (
                  <ChipOption key={q.height} active={qualityHeight === q.height} onSelect={() => { props.onQuality(q.height); setOpenChip(null); }}>{q.height}p</ChipOption>
                ))}
              </TicketChip>
            )}

            <SettingsDrawer {...props} />

            {/* fullscreen — always shown, hidden only when the browser lacks the API (§5) */}
            {fullscreenSupported && (
              <button aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} onClick={onToggleFullscreen} className="ah-ctl" style={iconBtn}>
                {fullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
              </button>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}