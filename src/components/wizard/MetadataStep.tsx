'use client';

import { card, cardTitle, cardHint, TEXT } from './wizardStyles';
import { token, alpha, font, radius } from '@/lib/tokens';

// Read-only technical readout of the source file (Stage 0 probe / film_assets
// 'source' row). Rendered inside the Source step once probing completes. This is
// NOT a form — no fields to fill in, no display overrides (removed per UX spec
// §3a). HDR status + file size/container are shown.
function px(v: unknown): string | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n.toLocaleString() : null;
}

function fmtDuration(sec: unknown): string {
  const n = Math.round(Number(sec) || 0);
  if (n <= 0) return '—';
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function fmtBytes(b: unknown): string {
  const n = Number(b) || 0;
  if (n <= 0) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} GB`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} KB`;
  return `${n} B`;
}

function hdrLabel(v: unknown): string {
  const h = String(v ?? '').toLowerCase();
  if (h === 'hdr10') return 'HDR10';
  if (h === 'hlg') return 'HLG';
  if (h === 'sdr') return 'SDR';
  return '—';
}

function audioLabel(ch: unknown): string {
  const n = Number(ch) || 0;
  if (n >= 8) return '7.1 Surround';
  if (n >= 6) return '5.1 Surround';
  if (n === 2) return 'Stereo';
  if (n === 1) return 'Mono';
  return '—';
}

function Spec({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ padding: '12px 14px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
      <div style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.1em', color: token.muted, textTransform: 'uppercase', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: TEXT }}>{value || '—'}</div>
    </div>
  );
}

export default function ProbeReadout({ source }: { source: Record<string, unknown> | null }) {
  if (!source) return null;

  const isHdr = ['hdr10', 'hlg'].includes(String(source.hdr_format || '')) || !!source.hdr;

  // Per-track detail from the probe (Stage 0): multi-audio retention + embedded
  // subtitles are surfaced here so creators can confirm both tracks made it.
  const meta: Record<string, unknown> = (source.metadata && typeof source.metadata === 'object') ? source.metadata as Record<string, unknown> : {};
  const audTracks = (Array.isArray(meta.audio_tracks) ? meta.audio_tracks : []) as { channels?: unknown; language?: unknown; title?: unknown; index?: unknown }[];
  const subTracks = (Array.isArray(meta.subtitle_tracks) ? meta.subtitle_tracks : []) as { language?: unknown; title?: unknown; index?: unknown }[];
  const multiAudio = audTracks.length > 1;
  const audioValue = [
    source.audio_codec ? String(source.audio_codec).toUpperCase() : null,
    audioLabel(source.audio_channels),
    multiAudio ? `${audTracks.length} tracks (${audTracks.map(t => audioLabel(t.channels)).filter(Boolean).join(', ')})` : null,
  ].filter(Boolean).join(' · ') || '—';
  const subsValue = subTracks.length
    ? subTracks.map(t => String(t.title || (t.language ? String(t.language).toUpperCase() : `Track ${Number(t.index ?? 0) + 1}`))).join(', ')
    : '—';

  return (
    <div style={card}>
      <div style={cardTitle}>Source · Technical Specs</div>
      <div style={cardHint}>Read from the source file by the transcoder (ffprobe). The encoded ladder always uses the true source spec.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
        <Spec label="Resolution" value={<span>{px(source.source_width)} × {px(source.source_height)}{source.resolution_label ? ` · ${source.resolution_label}` : ''}</span>} />
        <Spec label="Runtime" value={fmtDuration(source.runtime_seconds)} />
        <Spec label="HDR" value={hdrLabel(isHdr ? source.hdr_format || 'hdr10' : 'sdr')} />
        <Spec label="Bit Depth" value={`${source.source_bit_depth ?? '—'}-bit`} />
        <Spec label="Bitrate" value={source.source_bitrate_kbps ? `${(Number(source.source_bitrate_kbps) / 1000).toFixed(2)} Mbps` : '—'} />
        <Spec label="Container" value={source.container ? String(source.container).toUpperCase() : '—'} />
        <Spec label="File Size" value={fmtBytes(source.file_size)} />
        <Spec label="Audio" value={audioValue} />
        <Spec label="Embedded Subs" value={subsValue} />
        <Spec label="Pixel Format" value={source.pix_fmt ? String(source.pix_fmt).toUpperCase() : '—'} />
      </div>
    </div>
  );
}

