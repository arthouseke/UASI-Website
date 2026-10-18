'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, X, RefreshCw, AlertTriangle, Film, Clock, AudioLines, MonitorPlay, Layers, Link2 } from 'lucide-react';
import { enqueueTranscode } from '@/lib/enqueueTranscode';
import { token, alpha, control, font, radius } from '@/lib/tokens';

// Live ingest progress + probed metadata for an uploaded film.
// Polls GET /api/transcode/status and renders job stage, the ffprobe'd source
// specs (resolution / codec / color / audio / size) and the final deliverables
// (HEVC + H.264 masters, ladder rungs).

const STEPS = ['queued', 'probing', 'encoding', 'packaging', 'promoted'] as const;
const STEP_LABEL: Record<string, string> = {
  queued: 'Waiting for worker',
  probing: 'Reading metadata',
  queued_for_encode: 'Queued for encode',
  encoding: 'Encoding rungs',
  packaging: 'Packaging',
  promoting: 'Promoting',
  promoted: 'Ready to stream',
  done: 'Ready to stream',
  failed_probe: 'Probe failed',
  failed_stage1: 'Standard encode failed',
  failed_stage2: 'HQ encode failed',
  failed_stage3: 'Audio encode failed',
  failed_stage4: 'Packaging failed',
  failed_promotion: 'Publishing failed',
  rejected_budget: 'Budget exceeded',
  pending_manual_review: 'Pending review',
  failed_budget_overshoot: 'Budget exceeded',
};

interface IngestState {
  job_id?: number | null;
  status?: string | null;
  total_pct?: number | null;
  stage_label?: string | null;
  is_terminal?: boolean;
  preset?: {
    requested?: string;
    selected?: string | null;
    downgraded?: boolean;
    suggested?: string | null;
  } | null;
  error?: string | null;
  source?: Record<string, any> | null;
  rungs?: Record<string, any>[];
  film?: {
    metadata?: Record<string, any>;
    resolution?: string | null;
    audio?: string | null;
    runtime?: number | null;
    video_url?: string | null;
    status?: string | null;
  } | null;
}

function px(v: any): string | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n.toLocaleString() : null;
}

function fmtDuration(sec: any): string {
  const n = Math.round(Number(sec) || 0);
  if (n <= 0) return '—';
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

function resLabel(h: any): string {
  const n = Number(h) || 0;
  return n >= 2160 ? '4K' : n >= 1440 ? 'QHD' : n >= 1080 ? 'HD' : n >= 720 ? 'HD' : 'SD';
}

function audioLabel(codec: any, channels: any, rate: any): string {
  const ch = Number(channels);
  const layout = ch === 1 ? 'Mono' : ch === 2 ? 'Stereo' : ch > 0 ? `${ch} ch` : '—';
  const bits = rate ? `${Number(rate) / 1000} kHz` : '';
  return [codec ? String(codec).toUpperCase() : null, layout, bits].filter(Boolean).join(' · ') || '—';
}

function Spec({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ padding: '12px 14px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
      <div style={{ fontSize: 9, letterSpacing: '0.12em', color: alpha(token.text, 0.35), textTransform: 'uppercase', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: token.text }}>{value || '—'}</div>
    </div>
  );
}

export default function IngestPanel({ filmId, title, accent = token.accent }: { filmId: number; title: string; accent?: string }) {
  const [state, setState] = useState<IngestState>({});
  const [polling, setPolling] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [retryMsg, setRetryMsg] = useState('');
  const paused = useRef(false);

  const status = state.status || (polling ? 'queued' : undefined);
  const failed = !!status && (status.startsWith('failed') || status === 'rejected_budget');
  const done = status === 'promoted' || status === 'done';

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const supabase = (await import('@/lib/supabase/client')).createClient();
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(`/api/transcode/status?film_id=${filmId}`, {
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        });
        const json = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setState(json);
          // Server-computed is_terminal is the ONLY stop condition (§1) — no
          // client-side list of terminal states to drift out of sync.
          if (json.is_terminal) {
            paused.current = true;
            setPolling(false);
            return;
          }
        }
      } catch { /* keep polling */ }
      if (!cancelled && !paused.current) timer = setTimeout(tick, 3000);
    };
    tick();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [filmId]);

  const retry = async () => {
    setRetrying(true);
    setRetryMsg('');
    const preset = state.preset?.selected || state.preset?.requested || 'premium';
    const { error } = await enqueueTranscode(filmId, preset);
    if (error) { setRetryMsg(error); setRetrying(false); return; }
    paused.current = false;
    setPolling(true);
    setState({});
    setRetrying(false);
  };

  const stepIdx = (s: string | undefined) => {
    const i = STEPS.indexOf(s as any);
    return i === -1 ? 0 : i;
  };
  const currentIdx = failed ? STEPS.length - 1 : stepIdx(status);

  const source = state.source;
  const meta = state.film?.metadata || {};
  const masters = [
    { label: 'HEVC Master (10-bit)', url: meta.master_hevc, hint: 'films/<id>.mp4' },
    { label: 'H.264 Master (8-bit)', url: meta.master_h264, hint: 'films/<id>-h264.mp4' },
  ];
  const rungs = (Array.isArray(state.rungs) && state.rungs.length ? state.rungs : meta.ladder || []).map((r: any) => ({
    h: Number(r.height || r.h),
    codec: String(r.codec || '').toUpperCase(),
    bitDepth: r.bit_depth ?? r.bitDepth,
    bitrate: r.bitrate_kbps ?? Math.round(Number(r.bandwidth || 0) / 1000),
  }));

  return (
    <div style={{ fontFamily: font.body }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <div style={{ width: 40, height: 40, borderRadius: '50%', background: failed ? alpha(token.apparatus, 0.15) : done ? alpha(token.apparatus, 0.15) : alpha(token.muted, 0.15), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {failed ? <X size={18} color={token.apparatus} /> : done ? <Check size={18} color={token.apparatus} /> : <Film size={18} color={accent} />}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: token.text, lineHeight: 1.3 }}>{title}</div>
          <div style={{ fontSize: 11, color: failed ? token.apparatus : done ? token.apparatus : alpha(token.text, 0.45), marginTop: 2 }}>
            {failed ? 'Processing failed' : done ? 'Ready to stream' : 'Ingesting video…'}
          </div>
        </div>
        {!done && !failed && <div style={{ width: 14, height: 14, borderRadius: '50%', border: `2px solid ${alpha(token.muted, 0.25)}`, borderTopColor: accent, animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />}
      </div>

      {/* step rail */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
        {STEPS.map((s, i) => {
          const isActive = i === currentIdx && !done && !failed;
          const reached = done ? true : i <= currentIdx;
          return (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: radius.pill, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 600, color: reached ? token.text : alpha(token.text, 0.3), background: isActive ? alpha(token.apparatus, 0.18) : reached && s === 'promoted' ? alpha(token.apparatus, 0.15) : alpha(token.text, 0.03), border: `1px solid ${isActive ? alpha(token.apparatus, 0.4) : reached ? control.fieldBorder : control.fieldBg}` }}>
              {s === 'promoted' && done ? <Check size={11} color={token.apparatus} /> : null}
              {STEP_LABEL[s]}
            </div>
          );
        })}
      </div>

      {failed ? (
        <div style={{ padding: '14px 16px', background: control.danger, border: `1px solid ${control.dangerBorder}`, borderRadius: radius.md, marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: control.danger, marginBottom: 6 }}>
            <AlertTriangle size={14} /> Transcode failed
          </div>
          <div style={{ fontSize: 12, color: alpha(token.text, 0.6), lineHeight: 1.5, marginBottom: 10 }}>{state.error || 'Unknown error'}</div>
          <button onClick={retry} disabled={retrying} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: accent, border: 'none', cursor: retrying ? 'default' : 'pointer', color: token.text, fontFamily: font.body, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: radius.md }}>
            <RefreshCw size={12} /> {retrying ? 'Re-queuing…' : 'Retry transcode'}
          </button>
          {retryMsg && <div style={{ fontSize: 11, color: control.danger, marginTop: 8 }}>{retryMsg}</div>}
        </div>
      ) : (
        <div style={{ fontSize: 12, color: alpha(token.text, 0.45), marginBottom: 18 }}>
          {done ? 'Everything is live on the CDN below.' : (status ? STEP_LABEL[status] || 'Processing…' : 'Upload complete — the transcoder will pick this up shortly.')}
        </div>
      )}

      {/* source metadata */}
      {source && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 10, letterSpacing: '0.14em', color: alpha(token.text, 0.4), textTransform: 'uppercase', fontWeight: 600, marginBottom: 10 }}>Source Metadata</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <Spec label="Resolution" value={<span>{px(source.width)} × {px(source.height)} <span style={{ color: token.accent, fontWeight: 700 }}>{resLabel(source.height)}</span></span>} />
            <Spec label="Codec" value={`${String(source.codec || '—').toUpperCase()}`} />
            <Spec label="Bit Depth" value={`${source.bit_depth ?? '—'}-bit`} />
            <Spec label="Framerate" value={source.fps ? `${Number(source.fps).toFixed(2)} fps` : '—'} />
            <Spec label="Color" value={[source.color_space, source.hdr ? 'HDR' : null].filter(Boolean).join(' · ') || '—'} />
            <Spec label="Duration" value={fmtDuration(source.duration_sec)} />
            <Spec label="Audio" value={audioLabel(source.audio_codec, source.audio_channels, source.audio_sample_rate)} />
            <Spec label="File Size" value={source.file_size ? `${(Number(source.file_size) / 1024 / 1024 / 1024).toFixed(2)} GB` : '—'} />
            {source.sha256 && <Spec label="SHA-256" value={<span style={{ fontSize: 10, fontFamily: 'monospace', letterSpacing: '-0.02em', overflowWrap: 'anywhere' }}>{String(source.sha256).slice(0, 24)}…</span>} />}
          </div>
        </div>
      )}

      {/* deliverables */}
      {done && (
        <div>
          <div style={{ fontSize: 10, letterSpacing: '0.14em', color: alpha(token.text, 0.4), textTransform: 'uppercase', fontWeight: 600, marginBottom: 10 }}>Deliverables</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            {masters.map(m => (
              <div key={m.label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
                <MonitorPlay size={16} color={token.accent} style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: token.text }}>{m.label}</div>
                  <div style={{ fontSize: 10, color: alpha(token.text, 0.35) }}>{m.hint}</div>
                </div>
                {m.url && <a href={m.url} target="_blank" rel="noreferrer" style={{ color: token.accent, display: 'flex' }}><Link2 size={14} /></a>}
              </div>
            ))}
          </div>
          {rungs.length > 0 && (
            <div style={{ overflowX: 'auto', border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: alpha(token.text, 0.02), color: alpha(token.text, 0.4), textAlign: 'left' }}>
                    <th style={{ padding: '9px 12px', fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600 }}>Ladder Rung</th>
                    <th style={{ padding: '9px 12px', fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600 }}>Codec</th>
                    <th style={{ padding: '9px 12px', fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600 }}>Bit Depth</th>
                    <th style={{ padding: '9px 12px', fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600 }}>Bitrate</th>
                  </tr>
                </thead>
                <tbody>
                  {rungs.map((r: any, i: number) => (
                    <tr key={i} style={{ borderTop: `1px solid ${control.fieldBg}` }}>
                      <td style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', gap: 6, color: token.text, fontWeight: 600 }}>
                        <Layers size={12} color={accent} /> {r.h}p <span style={{ color: token.accent, fontSize: 10, fontWeight: 700 }}>{resLabel(r.h)}</span>
                      </td>
                      <td style={{ padding: '9px 12px', color: alpha(token.text, 0.7) }}>{r.codec}</td>
                      <td style={{ padding: '9px 12px', color: alpha(token.text, 0.7) }}>{r.bitDepth != null ? `${r.bitDepth}-bit` : '—'}</td>
                      <td style={{ padding: '9px 12px', color: alpha(token.text, 0.7) }}>{r.bitrate ? `${(r.bitrate / 1000).toFixed(1)} Mbps` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: radius.pill, background: alpha(token.muted, 0.12), border: `1px solid ${alpha(token.muted, 0.25)}`, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 700, color: accent }}>
              <Clock size={11} /> {state.film?.runtime ? `${state.film.runtime} min` : fmtDuration(source?.duration_sec)}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: radius.pill, background: alpha(token.muted, 0.12), border: `1px solid ${alpha(token.muted, 0.25)}`, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 700, color: accent }}>
              <MonitorPlay size={11} /> {state.film?.resolution || resLabel(source?.height)}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: radius.pill, background: alpha(token.muted, 0.12), border: `1px solid ${alpha(token.muted, 0.25)}`, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 700, color: accent }}>
              <AudioLines size={11} /> {state.film?.audio || (source ? audioLabel(source.audio_codec, source.audio_channels, source.audio_sample_rate).split(' · ')[1] || '—' : '—')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}