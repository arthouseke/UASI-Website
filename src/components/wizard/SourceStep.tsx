'use client';

import { useRef, useState, useEffect } from 'react';
import { Film, Upload as UploadIcon, Check, X, AlertTriangle, RefreshCw, Database } from 'lucide-react';
import { VIDEO_ACCEPT } from '@/lib/validateVideo';
import { enqueueTranscode, resumeTranscodeStage } from '@/lib/enqueueTranscode';
import EncodeProcessList from './EncodeProcessList';
import ProbeReadout from './MetadataStep';
import TracksEditor from './TracksEditor';
import { creatorPhase } from './phases';
import type { FilmDraftApi } from './useFilmDraft';
import type { IngestState } from './useIngestStatus';
import { card, cardHint, ACCENT, TEXT, MUTED } from './wizardStyles';
import { palette as p, control, alpha, token, font, radius } from '@/lib/tokens';
import { canResumeUpload, clearResumeState, type ResumeState } from '@/lib/uploadSource';

const STEPS = ['queued', 'probing', 'encoding', 'packaging', 'promoted'] as const;
const STEP_LABEL: Record<string, string> = {
  queued: 'Queued',
  probing: 'Analyzing',
  queued_for_encode: 'Queued for encode',
  encoding: 'Encoding',
  stage123_complete: 'Encode complete',
  packaging: 'Packaging',
  packaged: 'Package complete',
  promoting: 'Promoting',
  promoted: 'Ready',
  done: 'Ready',
  rejected_budget: 'Rejected',
  pending_manual_review: 'Pending Review',
  failed_budget_overshoot: 'Budget Exceeded',
};

function Bar({ pct, accent = ACCENT }: { pct: number; accent?: string }) {
  return (
    <div style={{ height: 4, background: alpha(token.text, 0.06), borderRadius: radius.pill, overflow: 'hidden', flex: 1 }}>
      <div style={{ width: '100%', height: '100%', background: accent, transform: `scaleX(${Math.max(0, Math.min(100, pct)) / 100})`, transformOrigin: 'left', transition: 'transform 0.25s ease' }} />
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
  const [resumeState, setResumeState] = useState<ResumeState | null>(null);
  const [showResumePrompt, setShowResumePrompt] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [resumeValidation, setResumeValidation] = useState('');

  // Check for resumable upload when filmId changes
  useEffect(() => {
    if (filmId && !videoFile && !uploading) {
      const saved = canResumeUpload(filmId, new File([], ''));
      if (saved) {
        setResumeState(saved);
      }
    }
  }, [filmId, videoFile, uploading]);

  // Creator-facing status text (UX spec §2): simplified phase language.
  const statusText = (raw?: string | null) => {
    if (w.mode === 'creator') {
      const p = creatorPhase(raw);
      if (p.key === 'review' || p.key === 'failed') return p.label;
      if (p.key === 'retrying') return p.label;
      return p.label;
    }
    return raw ? (STEP_LABEL[raw] || raw) : 'Upload complete — queued for transcode';
  };

  // New contract: ingest.status is the authoritative job.status from the API.
  const status = ingest.status || (busy === 'queued' ? 'queued' : busy === 'uploading' ? 'downloading' : undefined);
  const failed = !!status && status.startsWith('failed');
  const rejected = status === 'rejected_budget' || status === 'failed_budget_overshoot';
  const pendingReview = status === 'pending_manual_review';
  const retryingPromotion = status === 'queued_for_promotion';
  const done = status === 'promoted' || status === 'done';

  // Map new statuses to step display
  const mapStatusToStep = (s?: string): typeof STEPS[number] => {
    if (!s) return 'queued';
    if (s === 'queued' || s === 'probing') return s as typeof STEPS[number];
    if (s === 'queued_for_encode' || s === 'encoding' || s === 'queued_for_promotion' || s === 'promoting') return 'encoding';
    if (s === 'packaging' || s === 'packaged') return 'packaging';
    if (s === 'promoted' || s === 'done') return 'promoted';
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
    const preset = ingest.preset?.selected || ingest.preset?.requested || 'premium';
    const { error: err } = await enqueueTranscode(filmId, preset);
    w.setError(err || '');
    if (!err) window.location.reload();
  };

  // Retry branches on failure type (Phase 2 §4): a failed_promotion only
  // re-runs the DB pointer flip — packaging already succeeded, re-encoding
  // would burn a full HEVC pass for nothing. A failed_stage4 resumes from the
  // existing encodes. Everything else is a fresh job.
  const retry = async () => {
    if (!filmId || rejected) return;
    setResumeValidation('');
    if (status === 'failed_promotion' && ingest.job_id) {
      try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch('/api/transcode/retry-promotion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}) },
          body: JSON.stringify({ job_id: ingest.job_id }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) { w.setError(json.error || 'Promotion retry failed'); return; }
        window.location.reload();
      } catch (err: any) {
        w.setError(err.message || 'Promotion retry failed');
      }
      return;
    }
    if (status === 'failed_stage4') {
      if (!ingest.job_id) {
        w.setError('The failed job could not be identified. Use Re-encode current source.');
        return;
      }
      const { error: err, validation } = await resumeTranscodeStage(ingest.job_id);
      w.setError(err || '');
      setResumeValidation(validation || '');
      if (!err) window.location.reload();
      return;
    }
    await enqueue();
  };

  const retryLabel = status === 'failed_stage4'
    ? 'Resume packaging'
    : status === 'failed_promotion'
      ? 'Retry publish'
      : 'Retry transcode';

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

  const pick = (f: File) => {
    // Check for resumable upload before starting new upload
    if (filmId) {
      const saved = canResumeUpload(filmId, f);
      if (saved) {
        setPendingFile(f);
        setShowResumePrompt(true);
        return;
      }
    }
    
    // Auto-grab the video's title from its filename until the user changes it:
    // strip the extension, turn [-_.]+ into spaces, title-case words.
    if (w.details.title.trim() === '' || /^untitled|untitled film/i.test(w.details.title)) {
      const raw = f.name.replace(/\.[^.]+$/, '').replace(/[-_.]+/g, ' ').trim();
      const cleaned = raw.split(/\s+/).map(wd => wd.charAt(0).toUpperCase() + wd.slice(1)).join(' ');
      if (cleaned) w.setDetailsPatch({ title: cleaned });
    }
    w.submitFilm(f);
  };

  const resumeUpload = () => {
    if (pendingFile && resumeState) {
      w.submitFilm(pendingFile, resumeState);
      setShowResumePrompt(false);
      setPendingFile(null);
    }
  };

  const startFresh = () => {
    if (pendingFile && filmId) {
      clearResumeState(filmId);
      setResumeState(null);
      w.submitFilm(pendingFile);
      setShowResumePrompt(false);
      setPendingFile(null);
    }
  };

  return (
    <div style={card}>
      <input ref={fileRef} type="file" accept={VIDEO_ACCEPT} style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ''; }} />

      {/* Resume Upload Prompt */}
      {showResumePrompt && resumeState && pendingFile && (
        <div style={{ padding: 20, background: alpha(p.protest, 0.08), border: `1px solid ${alpha(p.protest, 0.3)}`, borderRadius: radius.md, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: alpha(p.protest, 0.15), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <RefreshCw size={16} color={p.protest} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: TEXT, marginBottom: 6 }}>Resume previous upload?</div>
              <div style={{ fontSize: 13, color: alpha(TEXT, 0.7), lineHeight: 1.5, marginBottom: 12 }}>
                Found an interrupted upload of <strong>{resumeState.fileName}</strong>.<br />
                <strong>{resumeState.completedParts.length} of {resumeState.totalParts} parts</strong> already uploaded ({Math.round((resumeState.completedParts.length / resumeState.totalParts) * 100)}% complete).
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={resumeUpload}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', background: p.protest, border: 'none', borderRadius: radius.md, color: p.void, fontFamily: font.body, fontSize: 13, fontWeight: 600, cursor: 'pointer', transition: 'opacity 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.opacity = '0.9'}
                  onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                >
                  <RefreshCw size={14} /> Resume Upload
                </button>
                <button
                  onClick={startFresh}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', background: 'transparent', border: `1px solid ${alpha(TEXT, 0.3)}`, borderRadius: radius.md, color: TEXT, fontFamily: font.body, fontSize: 13, fontWeight: 600, cursor: 'pointer', transition: 'border-color 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = alpha(TEXT, 0.5)}
                  onMouseLeave={e => e.currentTarget.style.borderColor = alpha(TEXT, 0.3)}
                >
                  Start Fresh
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showExisting ? (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, border: `1px solid ${done ? alpha(p.protest, 0.35) : failed ? alpha(p.protest, 0.35) : alpha(token.muted, 0.35)}`, background: alpha(token.text, 0.02) }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: failed ? alpha(p.protest, 0.15) : done ? alpha(p.protest, 0.15) : alpha(token.muted, 0.15), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {failed ? <X size={18} color={p.protest} /> : done ? <Check size={18} color={p.protest} /> : <Film size={18} color={MUTED} />}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, color: MUTED, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {done || failed ? 'Current source' : 'Processing source'} · {fileName(existingSource)}
              </div>
              <div style={{ fontSize: 10, color: alpha(TEXT, 0.35) }}>
                {done ? 'Ready to stream' : failed ? 'Processing failed' : rejected ? 'Rejected: Insufficient storage' : pendingReview ? 'Pending manual review' : retryingPromotion ? (ingest.stage_label || 'Retrying publish') : uploading ? `Uploading source… ${uploadPct}%` : statusText(status)}
              </div>
            </div>
          </div>

          {/* step rail */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 16 }}>
            {STEPS.map((s, i) => {
              const isActive = i === currentIdx && !done && !failed;
              const reached = done ? true : i <= currentIdx;
              return (
                <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: radius.pill, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 600, color: reached ? TEXT : alpha(TEXT, 0.3), background: isActive ? alpha(p.protest, 0.18) : reached && s === 'promoted' ? alpha(p.protest, 0.15) : alpha(token.text, 0.03), border: `1px solid ${isActive ? alpha(p.protest, 0.4) : reached ? control.fieldBorder : control.fieldBg}` }}>
                  {s === 'promoted' && done ? <Check size={11} color={p.protest} /> : null}
                  {STEP_LABEL[s]}
                </div>
              );
            })}
          </div>

          {/* Cancel — new-upload drafts only, while anything is still in flight */}
          {!w.isEdit && !done && filmId && (
            <button
              onClick={async () => { if (window.confirm('Cancel this upload and discard the draft? This cannot be undone.')) await w.cancelUpload(); }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 16, padding: '9px 16px', background: 'transparent', border: `1px solid ${alpha(token.muted, 0.4)}`, borderRadius: radius.md, color: alpha(TEXT, 0.6), fontFamily: font.body, fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', transition: 'all 0.15s' }}
              onMouseEnter={e => { e.currentTarget.style.color = TEXT; e.currentTarget.style.borderColor = alpha(ACCENT, 0.6); }}
              onMouseLeave={e => { e.currentTarget.style.color = alpha(TEXT, 0.6); e.currentTarget.style.borderColor = alpha(token.muted, 0.4); }}
            >
              <X size={13} /> Cancel Upload
            </button>
          )}

          {/* current stage bar (when transcode running) */}
          {!done && !failed && !rejected && !pendingReview && ingest.stage_label && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: alpha(TEXT, 0.55), marginBottom: 6 }}>{ingest.stage_label}</div>
              <Bar pct={Number(ingest.total_pct) || 0} />
            </div>
          )}

          {(failed || rejected) && (
            <div style={{ padding: '14px 16px', background: alpha(control.danger, 0.07), border: `1px solid ${alpha(control.danger, 0.2)}`, borderRadius: radius.md, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: control.danger, marginBottom: 6 }}>
                <AlertTriangle size={14} /> {rejected ? 'Storage budget exceeded' : status === 'failed_promotion' ? 'Encoding succeeded, publishing failed' : status === 'failed_stage4' ? 'Packaging failed' : 'Transcode failed'}
              </div>
              <div style={{ fontSize: 12, color: alpha(TEXT, 0.6), lineHeight: 1.5, marginBottom: 10 }}>
                {rejected
                  ? 'Storage budget exceeded — free up space, then use Re-encode current source.'
                  : status === 'failed_promotion'
                    ? 'The film encoded successfully, but publishing to the live stream failed. Retry only the publish step.'
                    : status === 'failed_stage4'
                      ? (ingest.error || 'Packaging failed. Resume packaging to reuse the completed encodes — no re-encode is needed.')
                      : (ingest.error || 'Unknown error')}
              </div>
              {resumeValidation && (
                <pre style={{ margin: '0 0 10px', padding: 10, maxHeight: 180, overflow: 'auto', whiteSpace: 'pre-wrap', background: alpha(token.text, 0.04), border: `1px solid ${alpha(control.danger, 0.2)}`, borderRadius: radius.md, fontFamily: font.mono, fontSize: 10, color: alpha(TEXT, 0.65) }}>{resumeValidation}</pre>
              )}
              {!rejected && (
                <button onClick={retry} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: ACCENT, border: 'none', cursor: 'pointer', color: TEXT, fontFamily: font.body, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: radius.md }}>
                  <RefreshCw size={12} /> {retryLabel}
                </button>
              )}
            </div>
          )}
          {retryingPromotion && (
            <div style={{ padding: '14px 16px', background: alpha(p.protest, 0.07), border: `1px solid ${alpha(p.protest,0.25)}`, borderRadius: radius.md, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: p.protest, marginBottom: 6 }}>
                <RefreshCw size={14} /> {ingest.stage_label || 'Retrying publish'}
              </div>
              <div style={{ fontSize: 12, color: alpha(TEXT, 0.6), lineHeight: 1.5 }}>
                The encode finished, but the publish step hit a transient error and is retrying automatically. No re-encode is needed.
              </div>
            </div>
          )}
          {pendingReview && (
            <div style={{ padding: '14px 16px', background: alpha(p.matatu, 0.07), border: `1px solid ${alpha(p.matatu,0.2)}`, borderRadius: radius.md, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: p.matatu, marginBottom: 6 }}>
                <AlertTriangle size={14} /> Manual review required
              </div>
              <div style={{ fontSize: 12, color: alpha(TEXT, 0.6), lineHeight: 1.5, marginBottom: 10 }}>
                The requested quality preset won't fit the remaining storage budget. A lower-quality preset is available — once an admin approves the downgrade in the admin panel, the transcode continues automatically. You can also free space by deleting older films.
              </div>
              <button onClick={approveDowngrade} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: p.matatu, border: 'none', cursor: 'pointer', color: p.void, fontFamily: font.body, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: radius.md }}>
                <Check size={12} /> Approve Downgrade
              </button>
            </div>
          )}
          {error && (
            <div style={{ marginTop: 12, fontSize: 12, color: control.danger, background: alpha(control.danger, 0.08), border: `1px solid ${alpha(control.danger, 0.2)}`, padding: '10px 14px' }}>
              {error}
            </div>
          )}

          {/* actions */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 20, paddingTop: 18, borderTop: `1px solid ${alpha(token.text, 0.07)}` }}>
            <div onClick={() => fileRef.current?.click()} style={{ flex: 1, minWidth: 220, border: `2px dashed ${control.fieldBorder}`, padding: '20px 20px', textAlign: 'center', cursor: 'pointer' }}>
              <UploadIcon size={22} color={alpha(token.muted, 0.5)} style={{ marginBottom: 8 }} />
              <div style={{ fontSize: 12, color: alpha(TEXT, 0.55), marginBottom: 4 }}>Replace source</div>
              <div style={{ fontSize: 10, color: alpha(TEXT, 0.2) }}>Uploads a new master and re-runs the pipeline. The current stream stays live until the new build is ready.</div>
            </div>
            <div onClick={enqueue} style={{ flex: 1, minWidth: 220, border: `1px solid ${control.chrome}`, padding: '20px 20px', textAlign: 'center', cursor: 'pointer', background: alpha(token.text, 0.02) }}>
              <RefreshCw size={22} color={alpha(TEXT, 0.4)} style={{ marginBottom: 8 }} />
              <div style={{ fontSize: 12, color: alpha(TEXT, 0.55), marginBottom: 4 }}>Re-encode current source</div>
              <div style={{ fontSize: 10, color: alpha(TEXT, 0.2) }}>Runs the transcoder again on the existing source (e.g. after a preset change). Live streams keep playing until it finishes.</div>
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
          <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${alpha(token.muted, 0.35)}`, padding: '56px 36px', textAlign: 'center', cursor: 'pointer' }}>
            <UploadIcon size={32} color={alpha(token.muted, 0.5)} style={{ marginBottom: 12 }} />
            <div style={{ fontSize: 14, color: alpha(TEXT, 0.5), marginBottom: 8 }}>Drop your film file here or click to browse</div>
            <div style={{ fontSize: 10, color: alpha(TEXT, 0.2) }}>MKV, MOV, MP4 · Max 20GB · 4K supported. Processing starts immediately after upload.</div>
          </div>
          <div style={{ fontSize: 11, color: alpha(TEXT, 0.3), marginTop: 14 }}>Switch to the other tabs any time — processing keeps running in the background and this progress persists across every step.</div>
        </div>
      ) : (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, border: `1px solid ${done ? alpha(p.protest, 0.35) : failed ? alpha(p.protest, 0.35) : alpha(token.muted, 0.35)}`, background: alpha(token.text, 0.02) }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: failed ? alpha(p.protest, 0.15) : done ? alpha(p.protest, 0.15) : alpha(token.muted, 0.15), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {failed ? <X size={18} color={p.protest} /> : done ? <Check size={18} color={p.protest} /> : <Film size={18} color={MUTED} />}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, color: MUTED, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{videoFile.name}</div>
              <div style={{ fontSize: 10, color: alpha(TEXT, 0.35) }}>
                {done ? 'Ready to stream' : failed ? 'Processing failed' : rejected ? 'Rejected: Insufficient storage' : pendingReview ? 'Pending manual review' : retryingPromotion ? (ingest.stage_label || 'Retrying publish') : uploading ? `Uploading source… ${uploadPct}%` : statusText(status)}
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
                  <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: radius.pill, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 600, color: reached ? TEXT : alpha(TEXT, 0.3), background: isActive ? alpha(p.protest, 0.18) : reached && s === 'promoted' ? alpha(p.protest, 0.15) : alpha(token.text, 0.03), border: `1px solid ${isActive ? alpha(p.protest, 0.4) : reached ? control.fieldBorder : control.fieldBg}` }}>
                    {s === 'promoted' && done ? <Check size={11} color={p.protest} /> : null}
                    {STEP_LABEL[s]}
                  </div>
                );
              })}
            </div>
          )}

          {/* current stage bar + encode process list (when transcode running) */}
          {filmId && !done && !failed && !rejected && !pendingReview && ingest.stage_label && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: alpha(TEXT, 0.55), marginBottom: 6 }}>{ingest.stage_label}</div>
              <Bar pct={Number(ingest.total_pct) || 0} />
              {ingest.status === 'encoding' && ingest.stages?.encode && (
                <div style={{ marginTop: 8 }}>
                  <EncodeProcessList encode={ingest.stages.encode} />
                </div>
              )}
            </div>
          )}

          {/* upload progress bar (client side) */}
          {uploading && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: alpha(TEXT, 0.55), marginBottom: 6 }}>Uploading source</div>
              <Bar pct={uploadPct} />
            </div>
          )}

          {(failed || rejected) && (
            <div style={{ padding: '14px 16px', background: alpha(control.danger, 0.07), border: `1px solid ${alpha(control.danger, 0.2)}`, borderRadius: radius.md, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: control.danger, marginBottom: 6 }}>
                <AlertTriangle size={14} /> {rejected ? 'Storage budget exceeded' : status === 'failed_promotion' ? 'Encoding succeeded, publishing failed' : status === 'failed_stage4' ? 'Packaging failed' : 'Transcode failed'}
              </div>
              <div style={{ fontSize: 12, color: alpha(TEXT, 0.6), lineHeight: 1.5, marginBottom: 10 }}>
                {rejected
                  ? 'Storage budget exceeded — free up space, then use Re-encode current source.'
                  : status === 'failed_promotion'
                    ? 'The film encoded successfully, but publishing to the live stream failed. Retry only the publish step.'
                    : status === 'failed_stage4'
                      ? (ingest.error || 'Packaging failed. Resume packaging to reuse the completed encodes — no re-encode is needed.')
                      : (ingest.error || 'Unknown error')}
              </div>
              {resumeValidation && (
                <pre style={{ margin: '0 0 10px', padding: 10, maxHeight: 180, overflow: 'auto', whiteSpace: 'pre-wrap', background: alpha(token.text, 0.04), border: `1px solid ${alpha(control.danger, 0.2)}`, borderRadius: radius.md, fontFamily: font.mono, fontSize: 10, color: alpha(TEXT, 0.65) }}>{resumeValidation}</pre>
              )}
              {!rejected && (
                <button onClick={retry} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: ACCENT, border: 'none', cursor: 'pointer', color: TEXT, fontFamily: font.body, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: radius.md }}>
                  <RefreshCw size={12} /> {retryLabel}
                </button>
              )}
            </div>
          )}
          {retryingPromotion && (
            <div style={{ padding: '14px 16px', background: alpha(p.protest, 0.07), border: `1px solid ${alpha(p.protest,0.25)}`, borderRadius: radius.md, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: p.protest, marginBottom: 6 }}>
                <RefreshCw size={14} /> {ingest.stage_label || 'Retrying publish'}
              </div>
              <div style={{ fontSize: 12, color: alpha(TEXT, 0.6), lineHeight: 1.5 }}>
                The encode finished, but the publish step hit a transient error and is retrying automatically. No re-encode is needed.
              </div>
            </div>
          )}
          {pendingReview && (
            <div style={{ padding: '14px 16px', background: alpha(p.matatu, 0.07), border: `1px solid ${alpha(p.matatu,0.2)}`, borderRadius: radius.md, marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: p.matatu, marginBottom: 6 }}>
                <AlertTriangle size={14} /> Manual review required
              </div>
              <div style={{ fontSize: 12, color: alpha(TEXT, 0.6), lineHeight: 1.5, marginBottom: 10 }}>
                {ingest.error || `The requested preset won't fit the remaining storage budget.`}
                {ingest.preset?.suggested ? ` Downgrade to ${ingest.preset.suggested} to continue.` : ''}
              </div>
              <button onClick={approveDowngrade} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: p.matatu, border: 'none', cursor: 'pointer', color: p.void, fontFamily: font.body, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: radius.md }}>
                <Check size={12} /> Approve Downgrade{ingest.preset?.suggested ? ` to ${ingest.preset.suggested}` : ''}
              </button>
            </div>
          )}

          {!videoReady && !uploading && !failed && !rejected && !pendingReview && (
            <div style={cardHint}>{error || 'Waiting for the video to reach the CDN before the transcoder picks it up.'}</div>
          )}
          {error && videoFile && (
            <div style={{ marginTop: 12, fontSize: 12, color: control.danger, background: alpha(control.danger, 0.08), border: `1px solid ${alpha(control.danger, 0.2)}`, padding: '10px 14px' }}>
              {error}
            </div>
          )}
        </div>
      )}

      <ProbeReadout source={ingest.source as Record<string, any> | null} />
      <TracksEditor w={w} source={ingest.source as unknown as Record<string, unknown> | null} />
    </div>
  );
}



