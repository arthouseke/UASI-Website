'use client';

import { useEffect, useRef, useState } from 'react';
import { font, palette, player as P, radius } from '@/lib/tokens';
import type { PlayerDiagnostics } from './useShakaPlayer';

/**
 * "Video stats" — the playback diagnostics overlay.
 *
 * Reads the engine directly (no React state in the hook) and re-samples every
 * 500ms while mounted, so the panel is cheap and the rest of the player never
 * re-renders for it. Click-through: it must never eat a play/pause tap.
 *
 * Only playback facts live here — no URLs, origins, tokens or identifiers.
 */

const fmtClock = (s: number): string => {
  const v = !isFinite(s) || s < 0 ? 0 : s;
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const sec = Math.floor(v % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
};

const fmtBitrate = (bps: number): string => {
  if (!bps || !isFinite(bps)) return '—';
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(2)} Mbps`;
  return `${Math.round(bps / 1000)} kbps`;
};

const fmtNum = (n: number): string => (isFinite(n) ? n.toLocaleString('en-US') : '—');

const fmtChannels = (n: number): string => {
  if (!n) return '—';
  if (n === 1) return 'Mono';
  if (n === 2) return 'Stereo';
  if (n === 6) return '5.1';
  if (n === 8) return '7.1';
  return `${n} ch`;
};

const fmtRanges = (ranges: { start: number; end: number }[]): string => {
  if (!ranges.length) return '—';
  const head = ranges[0];
  const tail = ranges[ranges.length - 1];
  if (ranges.length === 1) return `${fmtClock(head.start)} – ${fmtClock(head.end)}`;
  return `${fmtClock(head.start)} – ${fmtClock(tail.end)} (${ranges.length})`;
};

/** Colour primaries + transfer function of the playing variant, in plain names. */
const fmtColor = (gamut: string | null, hdr: string | null): string => {
  const g = gamut === 'srgb' ? 'Rec.709'
    : gamut === 'rec2020' ? 'Rec.2020'
    : gamut === 'p3' ? 'Display P3'
    : null;
  const t = hdr === 'PQ' ? 'HDR10'
    : hdr === 'HLG' ? 'HLG'
    : hdr === 'SDR' ? 'SDR'
    : null;
  if (g && t) return `${g} · ${t}`;
  return g || t || '—';
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt style={{ color: palette.smoke, whiteSpace: 'nowrap' }}>{label}</dt>
      <dd style={{ margin: 0, color: palette.newsprint, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</dd>
    </>
  );
}

function Section({ title }: { title: string }) {
  return (
    <div
      role="presentation"
      style={{
        gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 8,
        marginTop: 6, paddingTop: 6, borderTop: `1px solid ${P.menuRule}`,
        color: palette.smoke, fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase',
      }}
    >
      {title}
    </div>
  );
}

export default function PlayerStats({ getDiagnostics }: { getDiagnostics: () => PlayerDiagnostics }) {
  const [d, setD] = useState<PlayerDiagnostics | null>(null);
  const readRef = useRef(getDiagnostics);
  useEffect(() => { readRef.current = getDiagnostics; }, [getDiagnostics]);

  useEffect(() => {
    let alive = true;
    const tick = () => { if (alive) setD(readRef.current()); };
    // First sample on the next frame rather than synchronously in the effect
    // body, then poll at 2 Hz while the panel is open.
    const raf = requestAnimationFrame(tick);
    const id = setInterval(tick, 500);
    return () => { alive = false; cancelAnimationFrame(raf); clearInterval(id); };
  }, []);

  if (!d) return null;

  const res = d.resolution.width && d.resolution.height ? `${d.resolution.width}×${d.resolution.height}` : '—';
  const activeRes = d.activeHeight ? `${d.activeHeight}p` : res;
  const qualityMode = d.pinnedHeight ? `Pinned at ${d.pinnedHeight}p` : 'Auto (ABR)';

  return (
    <div
      role="group"
      aria-label="Playback statistics"
      style={{
        position: 'absolute', top: 12, left: 12, zIndex: 12,
        pointerEvents: 'none',
        maxWidth: 'min(300px, calc(100% - 24px))',
        maxHeight: 'calc(100% - 24px)',
        overflow: 'hidden',
        background: P.menuBg,
        border: `1px solid ${P.menuBorder}`,
        borderRadius: radius.md,
        padding: '9px 11px 10px',
        fontFamily: font.mono, fontSize: 10, lineHeight: 1.55,
        letterSpacing: '0.02em', fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div style={{
        color: palette.smoke, fontSize: 9, letterSpacing: '0.16em',
        textTransform: 'uppercase', marginBottom: 4,
      }}>
        Video stats
      </div>

      <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 12, rowGap: 1 }}>
        <Section title="Playback" />
        <Row label="Resolution" value={res} />
        <Row label="Playing" value={activeRes} />
        <Row label="Quality" value={qualityMode} />
        <Row label="Frames" value={`${fmtNum(d.droppedFrames)} dropped / ${fmtNum(d.totalFrames)}`} />
        <Row label="Decoded" value={fmtNum(d.decodedFrames)} />
        <Row label="Rate" value={`${d.rate}×`} />
        <Row label="Volume" value={d.muted ? 'Muted' : `${Math.round(d.volume * 100)}%`} />

        <Section title="Stream" />
        <Row label="Video codec" value={d.videoCodec || '—'} />
        <Row label="Color space" value={fmtColor(d.colorGamut, d.hdr)} />
        <Row label="Audio codec" value={d.audioCodec || '—'} />
        <Row label="Frame rate" value={d.frameRate ? `${d.frameRate.toFixed(3)} fps` : '—'} />
        <Row label="Bitrate" value={fmtBitrate(d.bandwidth)} />
        <Row label="Connection" value={fmtBitrate(d.estimatedBandwidth)} />
        <Row label="Buffer" value={`${d.bufferHealth > 0 ? d.bufferHealth.toFixed(1) : '0.0'} s`} />
        <Row label="Buffered" value={fmtRanges(d.bufferedRanges)} />
        <Row label="Duration" value={d.duration ? fmtClock(d.duration) : '—'} />
        <Row label="Position" value={fmtClock(d.currentTime)} />

        <Section title="Tracks" />
        <Row label="Audio" value={d.audioLabel || '—'} />
        <Row label="Language" value={d.audioLang || '—'} />
        <Row label="Channels" value={fmtChannels(d.audioChannels)} />
        <Row label="Subtitles" value={d.subtitleLabel || 'Off'} />
      </dl>
    </div>
  );
}
