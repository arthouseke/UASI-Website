'use client';

import { useRef } from 'react';
import { Film, Upload as UploadIcon, Check, X, AlertTriangle, RefreshCw, Database } from 'lucide-react';
import { VIDEO_ACCEPT } from '@/lib/validateVideo';
import { enqueueTranscode } from '@/lib/enqueueTranscode';
import type { FilmDraftApi } from './useFilmDraft';
import type { IngestState } from './useIngestStatus';
import { card, cardHint, ACCENT } from './wizardStyles';

const STEPS = ['queued', 'probing', 'encoding', 'packaging', 'uploading', 'promoted'] as const;
const STEP_LABEL: Record<string, string> = {
  queued: 'Queued',
  probing: 'Analyzing',
  queued_for_encode: 'Queued for encode',
  encoding: 'Encoding',
  stage123_complete: 'Encode complete',
  packaging: 'Packaging',
  stage4_complete: 'Package complete',
  uploading: 'Uploading',
  promoted: 'Ready',
  done: 'Ready',
  rejected_budget: 'Rejected',
  pending_manual_review: 'Pending Review',
  failed_budget_overshoot: 'Budget Exceeded',
};

function Bar({ pct, accent = '#E8362F' }: { pct: number; accent?: string }) {
  return (
    <div style={{ height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 999, overflow: 'hidden', flex: 1 }}>
      <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', background: accent, transition: 'width 0.25s ease' }} />
    </div>
  );
}

function fileName(url?: string | null): string {
  if (!url) return '—';
  const clean = url.split('?')[0];
  const last = clean.split('/').pop();
  try {
    return last ? decodeURIComponent(last) : clean;
  } catch {
    return last || clean;
  }
}

export default function SourceStep({ w, ingest }: { w: FilmDraftApi; ingest: IngestState }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { videoFile, videoReady, uploading, uploadPct, filmId, busy, error } = w;

  const status = ingest.job?.status || (busy === 'queued' ? 'queued' : busy === 'uploading' ? 'downloading' : undefined);
  const failed = ingest.job?.status === 'failed' || ingest.job?.status?.startsWith('failed_');
  const rejected = ingest.job?.status === 'rejected_budget' || ingest.job?.status === 'failed_budget_overshoot';
  const pendingReview = ingest.job?.status === 'pending_manual_review';
  const done = ingest.job?.status === 'done' || ingest.job?.status === 'promoted';

  // Map new statuses to step display
  const mapStatusToStep = (s?: string): typeof STEPS[number] => {
    if (!s) return 'queued';
    if (s === 'queued' || s === 'probing') return s as typeof STEPS[number];
    if (s === 'queued_for_encode' || s === 'encoding' || s === 'stage123_complete') return 'encoding';
    if (s === 'packaging' || s === 'stage4_complete') return 'packaging';
    if (s === 'uploading') return 'uploading';
    if (s === 'done' || s === 'promoted') return 'promoted';
    return 'queued';
  };

  const stepIdx = (s?: string) => STEPS.indexOf(mapStatusToStep(s));
  const currentIdx = failed || rejected || pendingReview ? STEPS.length - 1 : stepIdx(status);

  // edit mode: the film already has a source on record; we show it plus
  // replace / re-encode actions instead of a bare dropzone.
  // Also show when we just uploaded (filmId exists, source_url exists, no new file selected).
  const existingSource = ingest?.film?.video_url || (ingest?.film as any)?.movie_file_url || null;
  const showExisting = Boolean(filmId && !videoFile && (w.isEdit || existingSource));

  const enqueue = async () => {
    if (!filmId) return;
    const { error: err } = await enqueueTranscode(filmId, ingest.job?.preset || 'medium');
    w.setError(err || '');
    if (!err) window.location.reload();
  };

  const retry = enqueue;

  const approveDowngrade = async () => {
    if (!filmId) return;
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      
      const res = await fetch('/api/media/approve-downgrade', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ film_id: filmId })
      });
      
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        w.setError(json.error || 'Approval failed');
      } else {
        window.location.reload();
      }
    } catch (err: any) {
      w.setError(err.message || 'Approval failed');
    }
  };

  const pick = (f: File) => w.submitFilm(f);

  return (
    <div style={card}>
      <input ref={fileRef} type="file" accept={VIDEO_ACCEPT} style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ''; }} />

      {showExisting ? (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, border: `1px solid ${done ? 'rgba(45,95,232,0.35)' : failed ? 'rgba(45,95,232,0.35)' : 'rgba(155,160,172,0.35)'}`, background: 'rgba(255,255,255,0.02)' }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: failed ? 'rgba(45,95,232,0.15)' : done ? 'rgba(45,95,232,0.15)' : 'rgba(155,160,172,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {failed ? <X size={18} color="#2D5FE8" /> : done ? <Check size={18} color="#2D5FE8" /> : <Film size={18} color="#9BA0AC" />}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, color: '#9BA0AC', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {done || failed ? 'Current source' : 'Processing source'} · {fileName(existingSource)}
              </div>
              <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.35)' }}>
                {done ? 'Ready to stream' : failed ? 'Processing failed' : rejected ? 'Rejected: Insufficient storage' : pendingReview ? 'Pending manual review' : (ingest.job?.status ? STEP_LABEL[ingest.job.status] || ingest.job.status : 'Queued for transcode')}
              </div>
            </div>
          </div>

          {/* step rail */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 16 }}>
            {STEPS.map((s, i) => {
              const isActive = i === currentIdx && !done && !failed;
              const reached = done ? true : i <= currentIdx;
              return (
                <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 999, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 600, color: reached ? '#EDE6D6' : 'rgba(237,230,214,0.3)', background: isActive ? 'rgba(45,95,232,0.18)' : reached && s === 'promoted' ? 'rgba(45,95,232,0.15)' : 'rgba(255,255,255,0.03)', border: `1px solid ${isActive ? 'rgba(45,95,232,0.4)' : reached ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)'}` }}>
                  {s === 'promoted' && done ? <Check size={11} color="#2D5FE8" /> : null}
                  {STEP_LABEL[s]}
                </div>
              );
            })}
          </div>

          {/* current stage bar (when transcode running) */}
          {!done && !failed && ingest.job?.stage_label && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.55)', marginBottom: 6 }}>{ingest.job.stage_label}</div>
              <Bar pct={Number(ingest.job.stage_pct) || 0} />
            </div>
          )}

          {(failed || rejected) && (
            <div style={{ padding: '14px 16px', background: 'rgba(224,85,85,0.07)', border: '1px solid rgba(224,85,85,0.2)', borderRadius: 2, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: '#e05555', marginBottom: 6 }}>
                <AlertTriangle size={14} /> {rejected ? 'Storage budget exceeded' : 'Transcode failed'}
              </div>
              <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.6)', lineHeight: 1.5, marginBottom: 10 }}>
                {rejected ? 'The selected preset would exceed the remaining storage budget. Try a lower quality preset or delete older films to free up space.' : (ingest.job?.error || 'Unknown error')}
              </div>
              {!rejected && (
                <button onClick={retry} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: ACCENT, border: 'none', cursor: 'pointer', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: 2 }}>
                  <RefreshCw size={12} /> Retry transcode
                </button>
              )}
            </div>
          )}
          {pendingReview && (
            <div style={{ padding: '14px 16px', background: 'rgba(242,169,59,0.07)', border: '1px solid rgba(242,169,59,0.2)', borderRadius: 2, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: '#F2A93B', marginBottom: 6 }}>
                <AlertTriangle size={14} /> Manual review required
              </div>
              <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.6)', lineHeight: 1.5, marginBottom: 10 }}>
                The requested quality preset won't fit the remaining storage budget. A lower-quality preset is available — once an admin approves the downgrade in the admin panel, the transcode continues automatically. You can also free space by deleting older films.
              </div>
              <button onClick={approveDowngrade} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: '#F2A93B', border: 'none', cursor: 'pointer', color: '#050505', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: 2 }}>
                <Check size={12} /> Approve Downgrade
              </button>
            </div>
          )}
          {error && (
            <div style={{ marginTop: 12, fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>
              {error}
            </div>
          )}

          {/* actions */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 20, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
            <div onClick={() => fileRef.current?.click()} style={{ flex: 1, minWidth: 220, border: '2px dashed rgba(155,160,172,0.3)', padding: '20px 20px', textAlign: 'center', cursor: 'pointer' }}>
              <UploadIcon size={22} color="rgba(155,160,172,0.5)" style={{ marginBottom: 8 }} />
              <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.55)', marginBottom: 4 }}>Replace source</div>
              <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.2)' }}>Uploads a new master and re-runs the pipeline. The current stream stays live until the new build is ready.</div>
            </div>
            <div onClick={enqueue} style={{ flex: 1, minWidth: 220, border: '1px solid rgba(255,255,255,0.1)', padding: '20px 20px', textAlign: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.02)' }}>
              <RefreshCw size={22} color="rgba(237,230,214,0.4)" style={{ marginBottom: 8 }} />
              <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.55)', marginBottom: 4 }}>Re-encode current source</div>
              <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.2)' }}>Runs the transcoder again on the existing source (e.g. after a preset change). Live streams keep playing until it finishes.</div>
            </div>
          </div>
          <div style={cardHint}>
            <Database size={12} style={{ verticalAlign: -2, marginRight: 6 }} />Source file:
            {ingest.source?.file_size ? ` ${(Number(ingest.source.file_size) / 1024 / 1024 / 1024).toFixed(2)} GB` : ''} {ingest.source?.width ? ` · ${ingest.source.width}×${ingest.source.height}` : ''}
            {ingest.source?.codec ? ` · ${String(ingest.source.codec).toUpperCase()}` : ''}
            {ingest.source?.duration_sec ? ` · ${Math.round(Number(ingest.source.duration_sec) / 60)} min` : ''}
          </div>
        </div>
      ) : !videoFile ? (
        <div>
          <div onClick={() => fileRef.current?.click()} style={{ border: '2px dashed rgba(155,160,172,0.35)', padding: '56px 36px', textAlign: 'center', cursor: 'pointer' }}>
            <UploadIcon size={32} color="rgba(155,160,172,0.5)" style={{ marginBottom: 12 }} />
            <div style={{ fontSize: 14, color: 'rgba(237,230,214,0.5)', marginBottom: 8 }}>Drop your film file here or click to browse</div>
            <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.2)' }}>MP4, MOV, M4V · Max 20GB · 4K supported. Processing starts immediately after upload.</div>
          </div>
          <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)', marginTop: 14 }}>Switch to the other tabs any time — processing keeps running in the background and this progress persists across every step.</div>
        </div>
      ) : (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, border: `1px solid ${done ? 'rgba(45,95,232,0.35)' : failed ? 'rgba(45,95,232,0.35)' : 'rgba(155,160,172,0.35)'}`, background: 'rgba(255,255,255,0.02)' }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: failed ? 'rgba(45,95,232,0.15)' : done ? 'rgba(45,95,232,0.15)' : 'rgba(155,160,172,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {failed ? <X size={18} color="#2D5FE8" /> : done ? <Check size={18} color="#2D5FE8" /> : <Film size={18} color="#9BA0AC" />}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, color: '#9BA0AC', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{videoFile.name}</div>
              <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.35)' }}>
                {done ? 'Ready to stream' : failed ? 'Processing failed' : rejected ? 'Rejected: Insufficient storage' : pendingReview ? 'Pending manual review' : uploading ? `Uploading source… ${uploadPct}%` : (ingest.job?.status ? STEP_LABEL[ingest.job.status] || ingest.job.status : 'Upload complete — queued for transcode')}
              </div>
            </div>
          </div>

          {/* step rail */}
          {filmId && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 16 }}>
              {STEPS.map((s, i) => {
                const isActive = i === currentIdx && !done && !failed;
                const reached = done ? true : i <= currentIdx;
                return (
                  <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 999, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 600, color: reached ? '#EDE6D6' : 'rgba(237,230,214,0.3)', background: isActive ? 'rgba(45,95,232,0.18)' : reached && s === 'promoted' ? 'rgba(45,95,232,0.15)' : 'rgba(255,255,255,0.03)', border: `1px solid ${isActive ? 'rgba(45,95,232,0.4)' : reached ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)'}` }}>
                    {s === 'promoted' && done ? <Check size={11} color="#2D5FE8" /> : null}
                    {STEP_LABEL[s]}
                  </div>
                );
              })}
            </div>
          )}

          {/* current stage bar (when transcode running) */}
          {filmId && !done && !failed && ingest.job?.stage_label && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.55)', marginBottom: 6 }}>{ingest.job.stage_label}</div>
              <Bar pct={Number(ingest.job.stage_pct) || 0} />
            </div>
          )}

          {/* upload progress bar (client side) */}
          {uploading && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.55)', marginBottom: 6 }}>Uploading source</div>
              <Bar pct={uploadPct} />
            </div>
          )}

          {(failed || rejected) && (
            <div style={{ padding: '14px 16px', background: 'rgba(224,85,85,0.07)', border: '1px solid rgba(224,85,85,0.2)', borderRadius: 2, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: '#e05555', marginBottom: 6 }}>
                <AlertTriangle size={14} /> {rejected ? 'Storage budget exceeded' : 'Transcode failed'}
              </div>
              <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.6)', lineHeight: 1.5, marginBottom: 10 }}>
                {rejected ? 'The selected preset would exceed the remaining storage budget. Try a lower quality preset or delete older films to free up space.' : (ingest.job?.error || 'Unknown error')}
              </div>
              {!rejected && (
                <button onClick={retry} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: ACCENT, border: 'none', cursor: 'pointer', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: 2 }}>
                  <RefreshCw size={12} /> Retry transcode
                </button>
              )}
            </div>
          )}
          {pendingReview && (
            <div style={{ padding: '14px 16px', background: 'rgba(242,169,59,0.07)', border: '1px solid rgba(242,169,59,0.2)', borderRadius: 2, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: '#F2A93B', marginBottom: 6 }}>
                <AlertTriangle size={14} /> Manual review required
              </div>
              <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.6)', lineHeight: 1.5, marginBottom: 10 }}>
                The requested quality preset won't fit the remaining storage budget. A lower-quality preset is available — once an admin approves the downgrade in the admin panel, the transcode continues automatically. You can also free space by deleting older films.
              </div>
              <button onClick={approveDowngrade} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: '#F2A93B', border: 'none', cursor: 'pointer', color: '#050505', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: 2 }}>
                <Check size={12} /> Approve Downgrade
              </button>
            </div>
          )}

          {!videoReady && !uploading && !failed && !rejected && !pendingReview && (
            <div style={cardHint}>{error || 'Waiting for the video to reach the CDN before the transcoder picks it up.'}</div>
          )}
          {error && videoFile && (
            <div style={{ marginTop: 12, fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>
              {error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
