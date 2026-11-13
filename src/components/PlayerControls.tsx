'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize,
  RotateCcw, RotateCw, Settings, ChevronRight, Check, ListVideo,
} from 'lucide-react';
import { player as P, font, palette, alpha, radius } from '@/lib/tokens';
import {
  CAPTION_BACKGROUND_LABEL,
  CAPTION_FONT_FAMILY,
  CAPTION_FONT_LABEL,
  CAPTION_FONT_OPTIONS,
  CAPTION_POSITION_LABEL,
  CAPTION_POSITION_OPTIONS,
  CAPTION_SIZE_LABEL,
  captionSummary,
  type CaptionBackground,
  type CaptionPrefs,
  type CaptionSize,
} from '@/lib/captionPrefs';

type Range = { start: number; end: number };

/**
 * Compact transport for narrow viewports. Local (not `useBreakpoint` from
 * `lib/data`) because that module also exports the full film catalogue — the
 * player must not pull 8k films into the watch bundle to measure a width.
 * Exported so VideoPlayer can pick the panel layout with the same threshold.
 */
export function useCompact(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const apply = () => setCompact(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
  return compact;
}

/** A chapter marker: `time` in seconds, optional label for tooltips/listing. */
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
  chaptersOpen: boolean;
  subtitles: { key?: string; lang: string; label: string; side?: boolean }[];
  activeSubtitle: string | null;
  audioTracks: { key: string; lang: string; kind: string; label: string }[];
  activeAudio: string | null;
  statsOn: boolean;
  infoOn: boolean;
  /** Viewer caption styling — shared by both caption renderers. */
  captionPrefs: CaptionPrefs;
  onCaptionPrefs: (patch: Partial<CaptionPrefs>) => void;
  /**
   * Reports whether a menu is open, so the fullscreen chrome auto-hide can hold
   * off. Without it, reading a caption change for 2.6s in fullscreen would
   * unmount the very menu you are using.
   */
  onMenuToggle?: (open: boolean) => void;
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
  onAudio: (key: string) => void;
  onToggleStats: () => void;
  onToggleInfo: () => void;
  onToggleChapters: () => void;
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

/** 2160 carries the consumer-facing 4K tag; everything else is plain height. */
const qualityTag = (h: number): string | null => (h >= 2160 ? '4K' : null);
const qualityChipLabel = (h: number): string => (h === -1 ? 'AUTO' : h >= 2160 ? '4K' : `${h}P`);

/**
 * Transport icon button. Colour comes from `.ah-ctl` (globals.css) rather than
 * an inline `color`, so hover/focus/disabled actually work — an inline colour
 * silently beat the stylesheet before.
 */
const iconBtn: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  minWidth: 28, minHeight: 28, padding: 4,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  borderRadius: radius.md,
};

/* ── Ticket-stub chip treatment (§5) — one shared visual language ── */
const chipBase: React.CSSProperties = {
  background: 'none', cursor: 'pointer',
  border: `1px solid ${alpha(palette.smoke, 0.4)}`,
  color: palette.smoke,
  fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em',
  padding: '3px 8px', borderRadius: radius.md, lineHeight: 1.5,
  minHeight: 24,
  display: 'inline-flex', alignItems: 'center', gap: 5,
  transition: 'color 0.15s, border-color 0.15s',
};

/**
 * Shared popover keyboard contract: focus the selected/first item on open,
 * arrow between items, Home/End, Escape closes and hands focus back, Tab closes
 * and lets focus continue naturally.
 *
 * `view` is the settings submenu's current level. A submenu here is a view
 * swap, not an expansion, so the row that was focused when it was opened no
 * longer exists — without re-running on `view`, focus would fall to `<body>`
 * and a keyboard user would be stranded outside the menu they just opened.
 */
function useMenuKeys(
  open: boolean,
  ref: React.RefObject<HTMLDivElement | null>,
  onClose: (refocusTrigger: boolean) => void,
  view = 'root',
) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    if (!el) return;

    const items = () => Array.from(
      el.querySelectorAll<HTMLElement>('[role="option"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]'),
    );

    // Listboxes open on the active option; menus open on the first item (a menu
    // is a list of commands, and its checked rows are toggles, not the cursor).
    // A submenu opens on its current choice, which is what the viewer came to change.
    const initial = items().find(i => i.getAttribute('role') === 'option' && i.getAttribute('aria-selected') === 'true')
      || (view === 'root' ? undefined : items().find(i => i.getAttribute('aria-checked') === 'true'))
      || items()[0];
    initial?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        closeRef.current(true);
        return;
      }
      if (e.key === 'Tab') { closeRef.current(false); return; }
      const list = items();
      if (!list.length) return;
      const at = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); list[(at + 1) % list.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); list[(at - 1 + list.length) % list.length]?.focus(); }
      else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus(); }
      else if (e.key === 'End') { e.preventDefault(); list[list.length - 1]?.focus(); }
    };

    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [open, ref, view]);
}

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

  // Chapter under the pointer — the tooltip names it, so the marker row is
  // readable without opening the list.
  const buzzChapter = chapters.reduce<Chapter | undefined>((found, c) => (c.time <= buzz ? c : found), undefined);

  const bubblePct = clamp(duration > 0 ? buzz / duration : 0, 0.03, 0.97);
  const showBubble = (hover !== null || drag !== null) && duration > 0;

  return (
    <div
      ref={ref}
      role="slider" aria-label="Seek"
      aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(shown)}
      aria-valuetext={`${fmt(shown)} of ${fmt(duration)}`}
      tabIndex={0}
      style={{ position: 'relative', height: 24, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none', flex: 1 }}
      onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const f = frac(e.clientX); setDrag(f * duration); onSeek(f * duration); }}
      onPointerMove={(e) => { if (!ref.current) return; const f = frac(e.clientX); if (drag !== null) { setDrag(f * duration); onSeek(f * duration); } else setHover(f * duration); }}
      onPointerUp={() => setDrag(null)}
      onPointerLeave={() => { if (drag === null) setHover(null); }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); onSeek(shown - 5); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); onSeek(shown + 5); }
        else if (e.key === 'PageDown') { e.preventDefault(); onSeek(shown - 30); }
        else if (e.key === 'PageUp') { e.preventDefault(); onSeek(shown + 30); }
        else if (e.key === 'Home') { e.preventDefault(); onSeek(0); }
        else if (e.key === 'End') { e.preventDefault(); onSeek(duration); }
      }}
    >
      {/* buffered fill — Newsprint @ 0.5 */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', transform: 'translateY(-50%)', height: 2, background: P.track, borderRadius: 1 }}>
        {buffered.map((r, i) => (<div key={i} style={{ position: 'absolute', left: `${(r.start / duration) * 100}%`, width: `${((r.end - r.start) / duration) * 100}%`, height: '100%', background: alpha(palette.newsprint, 0.5) }} />))}
      </div>

      {/* chapter markers — data-driven, positioned at real timestamps (§7); never decorative ticks */}
      {duration > 0 && chapters.map((c, i) => (
        <div key={i} aria-hidden style={{ position: 'absolute', left: `${(c.time / duration) * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 2, height: 8, background: alpha(palette.newsprint, 0.55), borderRadius: 1 }} />
      ))}

      {/* playhead — Riso Red, 2px, taller than chapter ticks */}
      <div style={{ position: 'absolute', left: `${pct * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 2, height: 14, background: P.playhead, borderRadius: 1 }} />

      {(hover !== null || drag !== null) && (
        <div style={{ position: 'absolute', left: `${(buzz / duration) * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 1, height: 16, background: P.iconActive, opacity: 0.5 }} />
      )}

      {showBubble && (
        <div style={{
          position: 'absolute', left: `${bubblePct * 100}%`, bottom: 20,
          transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: 20,
          display: 'flex', alignItems: 'center', gap: 6,
          maxWidth: 260, whiteSpace: 'nowrap',
          background: P.menuBg, border: `1px solid ${P.menuBorder}`,
          borderRadius: radius.md, padding: '3px 8px',
          fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em',
          color: palette.newsprint,
        }}>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(buzz)}</span>
          {buzzChapter?.label && (
            <span style={{ color: palette.smoke, overflow: 'hidden', textOverflow: 'ellipsis' }}>{buzzChapter.label}</span>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Volume ── */
function VolumeControl({
  value, muted, slider, onVolume, onToggleMute,
}: {
  value: number; muted: boolean; slider: boolean; onVolume: (v: number) => void; onToggleMute: () => void;
}) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [drag, setDrag] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const expanded = slider && (hover || focus || drag);

  const setFromEvent = (clientX: number) => {
    const el = ref.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    onVolume(clamp((clientX - rect.left) / rect.width, 0, 1));
  };

  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 2 }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        aria-label={muted ? 'Unmute' : 'Mute'}
        aria-pressed={muted}
        onClick={onToggleMute}
        className="ah-ctl"
        style={iconBtn}
      >
        {muted || value === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
      </button>
      <div
        ref={ref}
        role="slider"
        aria-label="Volume"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        aria-valuetext={`${Math.round(value * 100)} percent`}
        tabIndex={0}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={{
          width: expanded ? 56 : 0, overflow: 'hidden', transition: 'inline-size 0.2s ease',
          height: 24, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none',
        }}
        onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setDrag(true); setFromEvent(e.clientX); }}
        onPointerMove={(e) => { if (drag) setFromEvent(e.clientX); }}
        onPointerUp={() => setDrag(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); onVolume(clamp(value + 0.05, 0, 1)); }
          else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); onVolume(clamp(value - 0.05, 0, 1)); }
          else if (e.key === 'Home') { e.preventDefault(); onVolume(0); }
          else if (e.key === 'End') { e.preventDefault(); onVolume(1); }
        }}
      >
        <div style={{ width: '100%', height: 2, background: P.track, borderRadius: 1, position: 'relative' }}>
          <div style={{ position: 'absolute', left: 0, height: '100%', width: `${value * 100}%`, background: P.icon, opacity: 0.6 }} />
        </div>
      </div>
    </div>
  );
}

/* ── Ticket-stub chip popover (§5) — shared treatment for AUDIO / CC / 1080P ── */
function TicketChip({ label, open, onToggle, ariaLabel, maxLabelWidth, children }: {
  label: string; open: boolean; onToggle: () => void;
  ariaLabel: string; maxLabelWidth?: number; children: React.ReactNode;
}) {
  const [hov, setHov] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = (refocusTrigger: boolean) => {
    onToggle();
    if (refocusTrigger) btnRef.current?.focus();
  };
  useMenuKeys(open, panelRef, close);

  return (
    <div style={{ position: 'relative' }} data-ah-chip>
      <button
        ref={btnRef}
        aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel}
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        className="ah-ctl"
        style={{
          ...chipBase,
          textTransform: 'uppercase',
          maxWidth: maxLabelWidth,
          color: hov || open ? P.iconActive : palette.smoke,
          borderColor: hov || open ? alpha(palette.smoke, 0.7) : alpha(palette.smoke, 0.4),
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      </button>
      {open && (
        <div
          ref={panelRef}
          role="listbox"
          aria-label={ariaLabel}
          style={{
            position: 'absolute', bottom: 'calc(100% + 6px)', right: 0, zIndex: 30,
            background: P.menuBg, border: `1px solid ${P.menuBorder}`, borderRadius: radius.md,
            padding: 4, minWidth: 160, maxWidth: 260,
            fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em',
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/* ── Single option inside a ticket chip popover ── */
function ChipOption({ active, onSelect, children }: { active: boolean; onSelect: () => void; children: React.ReactNode }) {
  const [hot, setHot] = useState(false);
  return (
    <button
      role="option" aria-selected={active} tabIndex={-1}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseEnter={() => setHot(true)}
      onMouseLeave={() => setHot(false)}
      onFocus={() => setHot(true)}
      onBlur={() => setHot(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left',
        background: hot ? P.menuRow : 'none', border: 'none', cursor: 'pointer',
        padding: '5px 8px', minHeight: 24, borderRadius: radius.md,
        fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em',
        color: active || hot ? P.menuActive : P.menuInactive,
        transition: 'color 0.15s, background-color 0.15s',
      }}
    >
      <span style={{ width: 14, display: 'inline-flex', flex: '0 0 auto' }}>{active && <Check size={12} />}</span>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{children}</span>
    </button>
  );
}

/* ── Settings menu — click/keyboard only, same surface language as the chips ── */
type SettingsView = 'root' | 'speed' | 'captions';

function SettingsMenu(props: Props) {
  const { rate, onRate, pipSupported, pip, onTogglePip, statsOn, onToggleStats, infoOn, onToggleInfo, captionPrefs, onCaptionPrefs } = props;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<SettingsView>('root');
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = (refocusTrigger: boolean) => {
    setOpen(false);
    setView('root');
    if (refocusTrigger) btnRef.current?.focus();
  };
  useMenuKeys(open, panelRef, close, view);

  // Hold the chrome open while this menu is (the settings menu is the one that
  // stays open across several picks, e.g. reading three caption sizes).
  const { onMenuToggle } = props;
  useEffect(() => {
    if (!onMenuToggle) return;
    onMenuToggle(open);
    return () => onMenuToggle(false);
  }, [open, onMenuToggle]);

  const row = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    width: '100%', textAlign: 'left', padding: '5px 8px', minHeight: 24,
    background: 'none', border: 'none', cursor: 'pointer',
    borderRadius: radius.md, fontFamily: font.body, fontSize: 11,
    color: active ? P.menuActive : P.menuInactive,
    transition: 'color 0.15s, background-color 0.15s',
  });

  const value = (text: string) => (
    <span style={{ fontFamily: font.mono, fontSize: 10, color: palette.newsprint, letterSpacing: '0.04em' }}>{text}</span>
  );

  const divider = <div role="separator" style={{ height: 1, background: P.menuRule, margin: '3px 4px' }} />;

  // No subtitle track, no caption controls — the same rule the CC chip follows.
  // A styling menu for captions that cannot appear is a dead control.
  const hasCaptions = (props.subtitles?.length ?? 0) > 0;

  const toggleRow = (label: string, on: boolean, onClick: () => void) => (
    <button
      role="menuitemcheckbox" aria-checked={on} tabIndex={-1}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseEnter={e => { e.currentTarget.style.background = P.menuRow; }}
      onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
      onFocus={e => { e.currentTarget.style.background = P.menuRow; }}
      onBlur={e => { e.currentTarget.style.background = 'none'; }}
      style={row(on)}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 14, display: 'inline-flex', flex: '0 0 auto' }}>{on && <Check size={12} />}</span>
        {label}
      </span>
      {value(on ? 'On' : 'Off')}
    </button>
  );

  /** A row that opens a submenu, with its current value on the right. */
  const submenuRow = (label: string, summary: string, active: boolean, target: SettingsView) => (
    <button
      role="menuitem" aria-haspopup="menu" tabIndex={-1}
      onClick={(e) => { e.stopPropagation(); setView(target); }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseEnter={e => { e.currentTarget.style.background = P.menuRow; }}
      onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
      onFocus={e => { e.currentTarget.style.background = P.menuRow; }}
      onBlur={e => { e.currentTarget.style.background = 'none'; }}
      style={row(active)}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 14, display: 'inline-flex', flex: '0 0 auto' }} />
        {label}
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {value(summary)}
        <ChevronRight size={11} color={palette.smoke} />
      </span>
    </button>
  );

  /**
   * A caption choice. Unlike Speed, picking one keeps the submenu open: the
   * whole point is watching the words on screen change size, box, place and
   * face. `familyVar` previews a face in its own type — the only place in the
   * product a face is shown rather than described.
   */
  const choiceRow = (label: string, active: boolean, onPick: () => void, familyVar?: string) => (
    <button
      role="menuitemradio" aria-checked={active} tabIndex={-1}
      onClick={(e) => { e.stopPropagation(); onPick(); }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseEnter={e => { e.currentTarget.style.background = P.menuRow; }}
      onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
      onFocus={e => { e.currentTarget.style.background = P.menuRow; }}
      onBlur={e => { e.currentTarget.style.background = 'none'; }}
      style={row(active)}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 14, display: 'inline-flex', flex: '0 0 auto' }}>{active && <Check size={12} />}</span>
        {familyVar ? <span style={{ fontFamily: `var(${familyVar})`, fontSize: 12 }}>{label}</span> : label}
      </span>
      {familyVar && (
        <span aria-hidden style={{ fontFamily: `var(${familyVar})`, fontSize: 12, color: P.menuInactive, letterSpacing: 0 }}>
          Aa Bb 123
        </span>
      )}
    </button>
  );

  /** A submenu section heading — apparatus voice, never a menu item. */
  const groupLabel = (text: string) => (
    <div style={{
      padding: '5px 8px 2px',
      fontFamily: font.mono, fontSize: 9, letterSpacing: '0.1em',
      textTransform: 'uppercase', color: palette.smoke,
    }}>{text}</div>
  );

  const backRow = (
    <button
      role="menuitem" tabIndex={-1}
      onClick={(e) => { e.stopPropagation(); setView('root'); }}
      onPointerDown={(e) => e.stopPropagation()}
      style={{ ...row(true), fontWeight: 600, gap: 6 }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <ChevronRight size={11} style={{ transform: 'rotate(180deg)' }} /> Back
      </span>
    </button>
  );

  return (
    <div style={{ position: 'relative' }}>
      <button
        ref={btnRef}
        aria-label="Settings"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o); setView('root'); }}
        onPointerDown={(e) => e.stopPropagation()}
        className={open ? 'ah-ctl ah-ctl-strong' : 'ah-ctl'}
        style={iconBtn}
      >
        <Settings size={14} />
      </button>

      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label="Playback settings"
          style={{
            position: 'absolute', bottom: 'calc(100% + 6px)', right: 0, zIndex: 30,
            background: P.menuBg, border: `1px solid ${P.menuBorder}`, borderRadius: radius.md,
            padding: 4, minWidth: 224,
          }}
        >
          {view === 'root' ? (
            <>
              {submenuRow('Speed', rate === 1 ? '1×' : `${rate}×`, rate !== 1, 'speed')}
              {hasCaptions && submenuRow('Captions', captionSummary(captionPrefs), false, 'captions')}
              {pipSupported && (
                <>
                  {divider}
                  {toggleRow('Picture-in-Picture', pip, onTogglePip)}
                </>
              )}
              {divider}
              {toggleRow('Details overlay', infoOn, onToggleInfo)}
              {divider}
              {toggleRow('Video stats', statsOn, onToggleStats)}
            </>
          ) : view === 'speed' ? (
            <>
              {backRow}
              {divider}
              {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map(r => (
                <button
                  key={r}
                  role="menuitemradio" aria-checked={rate === r} tabIndex={-1}
                  onClick={(e) => { e.stopPropagation(); onRate(r); close(true); }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseEnter={e => { e.currentTarget.style.background = P.menuRow; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
                  onFocus={e => { e.currentTarget.style.background = P.menuRow; }}
                  onBlur={e => { e.currentTarget.style.background = 'none'; }}
                  style={row(rate === r)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 14, display: 'inline-flex', flex: '0 0 auto' }}>{rate === r && <Check size={12} />}</span>
                    {r === 1 ? '1× (Normal)' : `${r}×`}
                  </span>
                </button>
              ))}
            </>
          ) : (
            <>
              {backRow}
              {divider}
              <div role="group" aria-label="Caption size">
                {groupLabel('Size')}
                {(['small', 'medium', 'large'] as CaptionSize[]).map(s => (
                  <div key={s}>{choiceRow(CAPTION_SIZE_LABEL[s], captionPrefs.size === s, () => onCaptionPrefs({ size: s }))}</div>
                ))}
              </div>
              {divider}
              <div role="group" aria-label="Caption background">
                {groupLabel('Background')}
                {(['box', 'none'] as CaptionBackground[]).map(b => (
                  <div key={b}>{choiceRow(CAPTION_BACKGROUND_LABEL[b], captionPrefs.background === b, () => onCaptionPrefs({ background: b }))}</div>
                ))}
              </div>
              {divider}
              <div role="group" aria-label="Caption position">
                {groupLabel('Position')}
                {CAPTION_POSITION_OPTIONS.map(pz => (
                  <div key={pz}>{choiceRow(CAPTION_POSITION_LABEL[pz], captionPrefs.position === pz, () => onCaptionPrefs({ position: pz }))}</div>
                ))}
              </div>
              {divider}
              <div role="group" aria-label="Caption font">
                {groupLabel('Font')}
                {CAPTION_FONT_OPTIONS.map(f => (
                  <div key={f}>
                    {choiceRow(CAPTION_FONT_LABEL[f], captionPrefs.font === f, () => onCaptionPrefs({ font: f }), CAPTION_FONT_FAMILY[f].variable)}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Main controls ── */
export default function PlayerControls(props: Props) {
  const { playing, currentTime, duration, buffered, volume, muted,
    fullscreen, fullscreenSupported,
    chapters = [], chaptersOpen, subtitles, activeSubtitle, audioTracks, activeAudio,
    qualities, qualityHeight,
    onPlayPause, onSeek, onSkip, onVolume, onToggleMute, onToggleFullscreen, onToggleChapters } = props;

  const isMobile = useCompact();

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

  const activeAudioLabel = audioTracks.find(a => a.key === activeAudio)?.label
    || audioTracks[0]?.label
    || 'AUDIO';

  return (
    <div onClick={(e) => e.stopPropagation()} style={{ userSelect: 'none', fontFamily: font.body }}>

      {/* ── island bar ── */}
      <div style={{
        margin: isMobile ? '0 6px 6px' : '0 10px 8px',
        padding: isMobile ? '4px 8px 4px 10px' : '4px 10px 6px 14px',
        background: P.island,
        border: `1px solid ${P.border}`,
        borderRadius: radius.md,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}>

        {/* ── scrubber inside island, top ── */}
        <Scrubber value={currentTime} duration={duration} buffered={buffered} chapters={chapters} onSeek={onSeek} />

        {/* ── three-zone transport row (§2) ── */}
        <div role="group" aria-label="Player controls" style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 4 : 8, marginTop: 1 }}>

          {/* left zone: timecode + buffering + volume */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <div style={{
              fontFamily: font.mono, fontSize: 11, color: P.time,
              letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
            }}>
              {fmt(currentTime)}{!isMobile && <span style={{ color: palette.smoke }}> / {fmt(duration)}</span>}
            </div>
            {props.buffering && !isMobile && (
              <span style={{ fontFamily: font.mono, fontSize: 9, color: P.playhead, letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>buffering</span>
            )}
            <VolumeControl value={muted ? 0 : volume} muted={muted} slider={!isMobile} onVolume={onVolume} onToggleMute={onToggleMute} />
          </div>

          <div style={{ flex: 1 }} />

          {/* center zone: chapter nav / play / chapter nav (fallback: ±10s when no chapters) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 14 }}>
            {hasChapters ? (
              <button
                aria-label="Previous chapter"
                onClick={() => prevChapter && onSeek(prevChapter.time)}
                disabled={!prevChapter}
                className="ah-ctl"
                style={{ ...iconBtn, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em' }}
              >
                {isMobile ? '‹' : '‹CH'}
              </button>
            ) : (
              <button aria-label="Rewind 10 seconds" onClick={() => onSkip(-10)} className="ah-ctl" style={iconBtn}>
                <RotateCcw size={14} />
              </button>
            )}

            <button aria-label={playing ? 'Pause' : 'Play'} onClick={onPlayPause} className="ah-ctl ah-ctl-strong" style={{ ...iconBtn, padding: 6 }}>
              {playing ? <Pause size={20} /> : <Play size={20} fill={P.centerPlay} color={P.centerPlay} style={{ marginLeft: 2 }} />}
            </button>

            {hasChapters ? (
              <button
                aria-label="Next chapter"
                onClick={() => nextChapter && onSeek(nextChapter.time)}
                disabled={!nextChapter}
                className="ah-ctl"
                style={{ ...iconBtn, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em' }}
              >
                {isMobile ? '›' : 'CH›'}
              </button>
            ) : (
              <button aria-label="Forward 10 seconds" onClick={() => onSkip(10)} className="ah-ctl" style={iconBtn}>
                <RotateCw size={14} />
              </button>
            )}
          </div>

          <div style={{ flex: 1 }} />

          {/* right zone: ticket-stub chips + settings + fullscreen */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {/* Audio chip — only when MORE than one track exists (§5). No "Default":
                stereo is the default and it is a real, selectable track. */}
            {audioTracks.length > 1 && (
              <TicketChip
                label={activeAudioLabel}
                open={openChip === 'audio'}
                onToggle={() => setOpenChip(openChip === 'audio' ? null : 'audio')}
                ariaLabel="Audio track"
                maxLabelWidth={isMobile ? 84 : 140}
              >
                {audioTracks.map(t => (
                  <ChipOption key={t.key} active={activeAudio === t.key} onSelect={() => { props.onAudio(t.key); setOpenChip(null); }}>{t.label}</ChipOption>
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
                  <ChipOption key={t.key ?? t.lang} active={activeSubtitle === (t.key ?? t.lang)} onSelect={() => { props.onSubtitle(t.key ?? t.lang); setOpenChip(null); }}>{t.label}</ChipOption>
                ))}
              </TicketChip>
            )}

            {/* Quality chip — only when more than one selectable rung beyond Auto (§5) */}
            {qualities.length >= 2 && (
              <TicketChip
                label={qualityChipLabel(qualityHeight)}
                open={openChip === 'quality'}
                onToggle={() => setOpenChip(openChip === 'quality' ? null : 'quality')}
                ariaLabel="Quality"
              >
                <ChipOption active={qualityHeight === -1} onSelect={() => { props.onQuality(null); setOpenChip(null); }}>Auto</ChipOption>
                {qualities.map(q => (
                  <ChipOption key={q.height} active={qualityHeight === q.height} onSelect={() => { props.onQuality(q.height); setOpenChip(null); }}>
                    {q.height}p
                    {qualityTag(q.height) && (
                      <span style={{
                        marginLeft: 6, padding: '1px 5px', borderRadius: radius.pill,
                        border: `1px solid ${alpha(palette.smoke, 0.5)}`,
                        color: palette.newsprint, fontSize: 9, letterSpacing: '0.08em',
                      }}>
                        {qualityTag(q.height)}
                      </span>
                    )}
                  </ChipOption>
                ))}
              </TicketChip>
            )}

            {/* Chapters — manual only, and only when the film actually has them. */}
            {hasChapters && (
              <button
                aria-label={chaptersOpen ? 'Hide chapters' : 'Show chapters'}
                aria-pressed={chaptersOpen}
                onClick={(e) => { e.stopPropagation(); onToggleChapters(); }}
                onPointerDown={(e) => e.stopPropagation()}
                className={chaptersOpen ? 'ah-ctl ah-ctl-strong' : 'ah-ctl'}
                style={{
                  ...chipBase,
                  borderColor: chaptersOpen ? alpha(palette.smoke, 0.7) : alpha(palette.smoke, 0.4),
                  color: chaptersOpen ? P.iconActive : palette.smoke,
                }}
              >
                <ListVideo size={11} />
                {!isMobile && <span>{chapters.length}</span>}
              </button>
            )}

            <SettingsMenu {...props} />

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
