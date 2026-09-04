'use client';

import { useEffect, useState } from 'react';
import type { FilmDraftApi } from './useFilmDraft';
import type { IngestState } from './useIngestStatus';
import { card, cardTitle, cardHint, grid, inp, Field, MUTED } from './wizardStyles';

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

function Spec({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ padding: '12px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
      <div style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: '#EDE6D6' }}>{value || '—'}</div>
    </div>
  );
}

export default function MetadataStep({ w, ingest }: { w: FilmDraftApi; ingest: IngestState }) {
  // `ingest.source` is the film_assets 'source' row. The probe columns are
  // source_width / source_height / source_bit_depth / frame_rate / hdr_format /
  // runtime_seconds / source_bitrate_kbps / pix_fmt — but the generated TS type
  // doesn't include the migration-added fields, so read via a loose record.
  const source = ingest.source as Record<string, any> | null;
  const [runtime, setRuntime] = useState('');
  const [resolution, setResolution] = useState('');
  const [audio, setAudio] = useState('');

  // seed overrides from probe once it arrives
  useEffect(() => {
    const meta = ingest.film?.metadata || {};
    const autoRuntime = meta?.runtime ?? (source?.runtime_seconds ? Math.round(Number(source.runtime_seconds) / 60) : null);
    const isHdr = ['hdr10', 'hlg'].includes(String(source?.hdr_format || '')) || !!source?.hdr;
    const h = Number(source?.source_height) || 0;
    const autoRes = ingest.film?.resolution
      || (isHdr ? '4K HDR' : h >= 2000 ? '4K' : h >= 1000 ? '1080p HD' : h >= 700 ? '720p HD' : h > 0 ? 'SD' : '');
    const autoAudio = ingest.film?.audio
      || (Number(source?.audio_channels) > 2 ? 'Surround' : Number(source?.audio_channels) === 1 ? 'Mono' : 'Stereo');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (runtime === '') setRuntime(String(autoRuntime ?? ''));
    if (resolution === '') setResolution(String(autoRes ?? ''));
    if (audio === '') setAudio(String(autoAudio ?? ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.id, ingest.film?.resolution, ingest.film?.audio, ingest.film?.runtime]);

  const saveOverrides = () => {
    if (!w.filmId) return;
    const row: Record<string, unknown> = {};
    if (runtime !== '') row.runtime = parseInt(runtime, 10) || null;
    if (resolution !== '') row.resolution = resolution || null;
    if (audio !== '') row.audio = audio || null;
    w.setDetailsPatch({ runtime });
    (async () => {
      const supabase = (await import('@/lib/supabase/client')).createClient();
      await (supabase.from('films') as any).update(row).eq('id', w.filmId);
    })();
  };

  return (
    <div style={card}>
      <div style={cardTitle}>Metadata · Technical Specs</div>
      <div style={cardHint}>Read from the source file by the transcoder (ffprobe). You can override the display values below — the ladder still encodes from the true source.</div>

      {!source ? (
        <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.4)', padding: '24px 0' }}>
          The transcoder is still reading the source file. Specs will appear here automatically.
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 24 }}>
            <Spec label="Resolution" value={<span>{px(source.source_width)} × {px(source.source_height)}{source.resolution_label ? ` · ${source.resolution_label}` : ''}</span>} />
            <Spec label="Bit Depth" value={`${source.source_bit_depth ?? '—'}-bit`} />
            <Spec label="Framerate" value={source.frame_rate ? `${Number(source.frame_rate).toFixed(2)} fps` : '—'} />
            <Spec label="Color" value={[source.color_space, ['hdr10', 'hlg'].includes(String(source?.hdr_format || '')) ? 'HDR' : null].filter(Boolean).join(' · ') || '—'} />
            <Spec label="Duration" value={fmtDuration(source.runtime_seconds)} />
            <Spec label="Audio Codec" value={source.audio_codec ? `${String(source.audio_codec).toUpperCase()}` : '—'} />
            <Spec label="Audio Channels" value={source.audio_channels ? `${source.audio_channels} ch` : '—'} />
            <Spec label="Pixel Format" value={source.pix_fmt ? String(source.pix_fmt).toUpperCase() : '—'} />
            <Spec label="Bitrate" value={source.source_bitrate_kbps ? `${(Number(source.source_bitrate_kbps) / 1000).toFixed(2)} Mbps` : '—'} />
          </div>

          <div style={{ fontSize: 10, letterSpacing: '0.14em', color: MUTED, textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>Display Overrides</div>
          <div style={grid}>
            <Field label="Runtime (minutes)" >
              <input type="number" value={runtime} onChange={(e) => setRuntime(e.target.value)} onBlur={saveOverrides} style={inp} />
            </Field>
            <Field label="Resolution Label">
              <input type="text" value={resolution} onChange={(e) => setResolution(e.target.value)} onBlur={saveOverrides} placeholder="4K HDR / HD / SD" style={inp} />
            </Field>
            <Field label="Audio Label">
              <input type="text" value={audio} onChange={(e) => setAudio(e.target.value)} onBlur={saveOverrides} placeholder="Surround / Stereo" style={inp} />
            </Field>
          </div>
          <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)', marginTop: 10 }}>Overrides apply to the film page display; the encoded ladder and masters always use the true source spec.</div>
        </>
      )}
    </div>
  );
}