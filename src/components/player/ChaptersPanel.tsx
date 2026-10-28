'use client';

import { useState } from 'react';
import { font, palette, player as P, radius } from '@/lib/tokens';
import SidePanel from './SidePanel';
import type { Chapter } from '../PlayerControls';

/**
 * Chapter list — the manual right-hand panel. It shares the details overlay's
 * frame (SidePanel) and is only ever opened by the user, never on pause. It
 * never renders when the film has no chapters.
 *
 * On wide screens it is a real column, so opening it shrinks the video instead
 * of covering it. On narrow screens it overlays the video.
 */

const fmt = (s: number): string => {
  const v = !isFinite(s) || s < 0 ? 0 : s;
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const sec = Math.floor(v % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
};

function ChapterRow({
  label, time, active, progress, onSeek,
}: {
  label: string; time: number; active: boolean; progress: number; onSeek: () => void;
}) {
  const [hot, setHot] = useState(false);
  return (
    <button
      type="button"
      onClick={onSeek}
      onMouseEnter={() => setHot(true)}
      onMouseLeave={() => setHot(false)}
      onFocus={() => setHot(true)}
      onBlur={() => setHot(false)}
      aria-current={active ? 'true' : undefined}
      style={{
        position: 'relative', display: 'flex', alignItems: 'baseline', gap: 12,
        width: '100%', textAlign: 'left', cursor: 'pointer',
        background: hot && !active ? P.menuRow : 'none',
        border: 'none',
        borderLeft: `2px solid ${active ? P.playhead : 'transparent'}`,
        padding: '11px 18px 11px 16px',
        minHeight: 44,
        color: active || hot ? palette.newsprint : palette.smoke,
        transition: 'color 0.15s ease, background-color 0.15s ease',
      }}
    >
      <span style={{
        fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em',
        fontVariantNumeric: 'tabular-nums', flex: '0 0 auto',
        color: active ? palette.newsprint : palette.smoke,
      }}>
        {fmt(time)}
      </span>
      <span style={{
        flex: 1, minWidth: 0, fontFamily: font.body, fontSize: 13, lineHeight: 1.35,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      }}>
        {label}
      </span>
      {active && (
        <span style={{
          flex: '0 0 auto', fontFamily: font.mono, fontSize: 9, letterSpacing: '0.1em',
          color: palette.newsprint, border: `1px solid ${P.menuRule}`,
          borderRadius: radius.pill, padding: '1px 6px', textTransform: 'uppercase',
        }}>
          Now
        </span>
      )}
      {active && (
        <span aria-hidden style={{
          position: 'absolute', left: 0, bottom: 0, height: 2,
          width: `${Math.min(100, Math.max(0, progress * 100))}%`,
          background: P.playhead,
        }} />
      )}
    </button>
  );
}

export default function ChaptersPanel({
  open, overlay, chapters, currentTime, duration, onSeek, onClose,
}: {
  open: boolean;
  overlay: boolean;
  chapters: Chapter[];
  currentTime: number;
  duration: number;
  onSeek: (t: number) => void;
  onClose: () => void;
}) {
  if (!chapters.length) return null;

  const activeIdx = chapters.reduce((found, c, i) => (c.time <= currentTime + 0.25 ? i : found), -1);
  const activeStart = activeIdx >= 0 ? chapters[activeIdx].time : 0;
  const activeEnd = activeIdx >= 0
    ? (chapters[activeIdx + 1]?.time ?? (duration || activeStart))
    : 0;
  const progress = activeEnd > activeStart ? (currentTime - activeStart) / (activeEnd - activeStart) : 0;

  return (
    <SidePanel
      label="Chapters"
      title="Chapters"
      meta={chapters.length}
      open={open}
      overlay={overlay}
      width={400}
      onClose={onClose}
      bodyStyle={{ paddingBottom: overlay ? 12 : 16 }}
    >
      {chapters.map((c, i) => (
        <ChapterRow
          key={`${c.time}-${i}`}
          time={c.time}
          label={c.label || `Chapter ${i + 1}`}
          active={i === activeIdx}
          progress={i === activeIdx ? progress : 0}
          onSeek={() => onSeek(c.time)}
        />
      ))}
    </SidePanel>
  );
}
