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
  const source = ingest.source;
  const [runtime, setRuntime] = useState('');
  const [resolution, setResolution] = useState('');
  const [audio, setAudio] = useState('');

  // seed overrides from probe once it arrives
  useEffect(() => {
    const meta = ingest.film?.metadata || {};
    const autoRuntime = meta?.runtime ?? (source?.duration_sec ? Math.round(Number(source.duration_sec) / 60) : null);
    const autoRes = ingest.film?.resolution || (source?.hdr ? '4K HDR' : Number(source?.height) >= 2160 ? '4K' : Number(source?.height) >= 1080 ? 'HD' : 'SD');
    const autoAudio = ingest.film?.audio || (source?.audio_channels && Number(source.audio_channels) > 2 ? 'Surround' : 'Stereo');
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
            <Spec label="Resolution" value={<span>{px(source.width)} × {px(source.height)}</span>} />
            <Spec label="Codec" value={`${String(source.codec || '—').toUpperCase()}`} />
            <Spec label="Bit Depth" value={`${source.bit_depth ?? '—'}-bit`} />
            <Spec label="Framerate" value={source.fps ? `${Number(source.fps).toFixed(2)} fps` : '—'} />
            <Spec label="Color" value={[source.color_space, source.hdr ? 'HDR' : null].filter(Boolean).join(' · ') || '—'} />
            <Spec label="Duration" value={fmtDuration(source.duration_sec)} />
            <Spec label="Audio Codec" value={`${String(source.audio_codec || '—').toUpperCase()}`} />
            <Spec label="Audio Channels" value={source.audio_channels ? `${source.audio_channels} ch` : '—'} />
            <Spec label="Container" value={String(source.container || '—').toUpperCase()} />
            <Spec label="File Size" value={source.file_size ? `${(Number(source.file_size) / 1024 / 1024 / 1024).toFixed(2)} GB` : '—'} />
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