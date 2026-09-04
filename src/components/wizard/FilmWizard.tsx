'use client';

import { useState, useEffect } from 'react';
import { Check, Lock, ChevronRight, Image as ImageIcon, Film, Users, Mic, Tags, Globe2, Clapperboard, Play as PlayIcon, Save } from 'lucide-react';
import { useFilmDraft } from './useFilmDraft';
import { useIngestStatus } from './useIngestStatus';
import ProgressStrip from './ProgressStrip';
import SourceStep from './SourceStep';
import DetailsStep from './DetailsStep';
import VisualsStep from './VisualsStep';
import MetadataStep from './MetadataStep';
import { CastEditor, CrewEditor } from './CastCrewStep';
import ClassifyStep from './ClassifyStep';
import DistributionStep from './DistributionStep';
import ExtrasStep from './ExtrasStep';
import PreviewStep from './PreviewStep';
import type { WizardMode } from './useFilmDraft';
import { clearCache } from '@/lib/films';

type Step = 'source' | 'details' | 'visuals' | 'metadata' | 'cast' | 'crew' | 'classify' | 'distribution' | 'extras' | 'preview';

const STEPS: { key: Step; label: string; icon: React.ReactNode }[] = [
  { key: 'source', label: 'Source & Processing', icon: <Film size={13} /> },
  { key: 'details', label: 'Details', icon: <Tags size={13} /> },
  { key: 'visuals', label: 'Visuals', icon: <ImageIcon size={13} /> },
  { key: 'metadata', label: 'Metadata', icon: <Mic size={13} /> },
  { key: 'cast', label: 'Cast', icon: <Users size={13} /> },
  { key: 'crew', label: 'Crew', icon: <Clapperboard size={13} /> },
  { key: 'classify', label: 'Genres & Keywords', icon: <Tags size={13} /> },
  { key: 'distribution', label: 'Distribution', icon: <Globe2 size={13} /> },
  { key: 'extras', label: 'Extras', icon: <Clapperboard size={13} /> },
  { key: 'preview', label: 'Preview', icon: <PlayIcon size={13} /> },
];

const STEP_ORDER: Step[] = STEPS.map(s => s.key);

// The shared, stage-based upload wizard. Used by both the admin and creator
// flows. Tabs unlock as soon as a film draft exists (i.e. once upload starts);
// the Preview tab additionally requires the encode to have promoted.
export default function FilmWizard({ mode, filmId, onPublished }: { mode: WizardMode; filmId?: number; onPublished?: (filmId: number, title: string) => void }) {
  const w = useFilmDraft(mode, filmId);
  const isEdit = w.isEdit;
  const [step, setStep] = useState<Step>('source');
  const [publishMsg, setPublishMsg] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const ingest = useIngestStatus(w.filmId);

  // New-upload gate (Phase 2 §5): videoReady flips exactly when the status API
  // reports promoted — never earlier. This is what keeps readyToFinish honest.
  useEffect(() => {
    if (ingest.status === 'promoted') w.setVideoReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingest.status]);

  const locked = !w.filmId || (isEdit && w.loadingEdit);
  const isDone = w.published;
  const curIdx = STEP_ORDER.indexOf(step);
  const canNext = !locked && curIdx < STEP_ORDER.length - 1;
  const isLast = curIdx === STEP_ORDER.length - 1;

  const readyToFinish = isEdit
    ? !!(w.filmId && w.details.title.trim())
    : !!(w.videoReady && w.filmId && w.details.title.trim() && w.posters.poster_url);

  // Creators editing a draft or rejected film are re-submitting it for review.
  const willSubmit = isEdit && w.mode === 'creator' && ['draft', 'rejected'].includes(w.seedStatus || '');

  const showProgress = Boolean(w.videoFile) || (isEdit && ingest.polling && ingest.status && !ingest.is_terminal);

  const goNext = () => { if (canNext) setStep(STEP_ORDER[curIdx + 1]); };

  const handleSave = async () => {
    setSaveMsg('');
    const res = await w.saveNow();
    setSaveMsg(res.ok ? 'Draft saved.' : (res.error || 'Save failed'));
  };

  const handlePublish = async () => {
    setPublishMsg('');
    const res = await w.finalize();
    if (!res.ok) { setPublishMsg(res.error); return; }
    clearCache();
    // Edit mode stays on the "Changes saved" screen — the Back to Films button
    // closes the wizard; new uploads hand straight back to the parent.
    if (!isEdit) onPublished?.(w.filmId as number, w.details.title.trim());
  };

  if (isEdit && w.loadingEdit) {
    return (
      <div>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 20 }}>Edit Film</h2>
        <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading film…</div>
      </div>
    );
  }

  if (isEdit && w.editError) {
    return (
      <div>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 20 }}>Edit Film</h2>
        <div style={{ fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px', marginBottom: 16 }}>
          {w.editError}
        </div>
        {onPublished && (
          <button onClick={() => onPublished(0, '')} style={{ background: 'none', border: 'none', color: '#E8362F', cursor: 'pointer', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0 }}>
            ← Back to Films
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {showProgress && (
        <ProgressStrip
          title={w.details.title.trim() || w.videoFile?.name || `Film ${w.filmId ?? ''}`}
          uploading={w.uploading}
          uploadPct={w.uploadPct}
          ingest={ingest}
        />
      )}

      {isDone ? (
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, padding: 32, textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(45,95,232,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Check size={24} color="#2D5FE8" />
          </div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 22, margin: '0 0 6px' }}>
            {willSubmit ? 'Submitted for Review' : isEdit ? 'Changes saved' : mode === 'admin' ? 'Film Published' : 'Submitted for Review'}
          </h2>
          <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.45)', margin: '0 0 4px' }}>
            {isEdit
              ? willSubmit
                ? `${w.details.title.trim()} was sent for review.`
                : `${w.details.title.trim()} was updated live.`
              : mode === 'admin'
                ? `${w.details.title.trim()} is now live on Arthouse and visible to all members.`
                : 'Arthouse will review your film and respond shortly.'}
          </p>
          <div style={{ marginTop: 20, color: 'rgba(237,230,214,0.5)', fontSize: 12, fontStyle: 'italic' }}>
            {ingest.status === 'promoted' ? 'Everything is on the CDN.' : 'Transcoding continues in the background — see the Source tab.'}
          </div>
          {isEdit ? (
            <button
              onClick={() => onPublished?.(w.filmId as number, w.details.title.trim())}
              style={{ marginTop: 20, background: '#E8362F', border: 'none', color: '#050505', cursor: 'pointer', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif", padding: '10px 24px', borderRadius: 2 }}
            >
              Back to Films
            </button>
          ) : mode !== 'admin' ? (
            <button
              onClick={() => {
                w.reset();
                setStep('source');
                setPublishMsg('');
                onPublished?.(0, '');
              }}
              style={{ marginTop: 20, background: 'none', border: 'none', color: '#E8362F', cursor: 'pointer', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}
            >
              Start another upload
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* section heading (mode-specific copy) */}
          <div style={{ marginBottom: 20 }}>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, margin: '0 0 6px' }}>
              {isEdit ? 'Edit Film' : mode === 'admin' ? 'Upload Film' : 'Upload Your Film'}
            </h2>
            <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', margin: 0 }}>
              {isEdit
                ? 'Edit any part of this film — source, metadata or media. Changes save as you go; use Source to upgrade or re-encode the video without taking the film offline.'
                : mode === 'admin'
                  ? 'Publish a film to the platform immediately — no review queue. Upload first; edit everything else while it processes.'
                  : 'Drop your film first — it uploads and processes in the background while you fill in the details.'}
            </p>
          </div>

          {/* step rail */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
            {STEPS.map((s, i) => {
              const active = s.key === step;
              const previewLocked = s.key === 'preview' && !w.videoReady && !isEdit;
              const isLocked = (locked && s.key !== 'source') || previewLocked;
              const canVisit = !isLocked;
              const visited = w.filmId && i < curIdx;
              return (
                <button
                  key={s.key}
                  onClick={() => canVisit && setStep(s.key)}
                  disabled={!canVisit}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 999,
                    fontSize: 10, letterSpacing: '0.05em', textTransform: 'uppercase', fontWeight: 600,
                    fontFamily: "'Hanken Grotesk', sans-serif", cursor: canVisit ? 'pointer' : 'default',
                    color: active ? '#EDE6D6' : visited ? '#EDE6D6' : 'rgba(237,230,214,0.3)',
                    background: active ? 'rgba(45,95,232,0.18)' : visited ? 'rgba(45,95,232,0.12)' : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${active ? 'rgba(45,95,232,0.4)' : visited ? 'rgba(45,95,232,0.2)' : 'rgba(255,255,255,0.06)'}`,
                    opacity: isLocked ? 0.45 : 1,
                  }}
                >
                  {isLocked ? <Lock size={11} /> : visited || (s.key === 'source' && w.videoReady) ? <Check size={11} color="#2D5FE8" /> : s.icon}
                  {s.label}
                </button>
              );
            })}
          </div>

          {/* active step */}
          {step === 'source' && <SourceStep w={w} ingest={ingest} />}
          {step === 'details' && <DetailsStep w={w} />}
          {step === 'visuals' && <VisualsStep w={w} />}
          {step === 'metadata' && <MetadataStep w={w} ingest={ingest} />}
          {step === 'cast' && <CastEditor w={w} />}
          {step === 'crew' && <CrewEditor w={w} />}
          {step === 'classify' && <ClassifyStep w={w} />}
          {step === 'distribution' && <DistributionStep w={w} />}
          {step === 'extras' && <ExtrasStep w={w} />}
          {step === 'preview' && <PreviewStep w={w} ingest={ingest} />}

          {publishMsg && (
            <div style={{ margin: '0 0 12px', fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>
              {publishMsg}
            </div>
          )}

          {/* footer nav + finalise */}
          {locked ? (
            <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.35)', padding: '8px 0' }}>
              Choose a video in the Source tab to unlock the rest of the flow.
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 20 }}>
              {curIdx > 0 && (
                <button onClick={() => setStep(STEP_ORDER[curIdx - 1])} style={{ padding: '12px 20px', background: 'transparent', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(237,230,214,0.6)', fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif" }}>
                  Back
                </button>
              )}
              {!isLast && w.filmId && (
                <button
                  onClick={handleSave}
                  disabled={w.saving}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '12px 18px', background: 'transparent', border: '1px solid rgba(45,95,232,0.5)', color: '#9BA0AC', fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: w.saving ? 'default' : 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", transition: 'all 0.15s' }}
                  onMouseEnter={e => { e.currentTarget.style.color = '#EDE6D6'; e.currentTarget.style.borderColor = '#2D5FE8'; }}
                  onMouseLeave={e => { e.currentTarget.style.color = '#9BA0AC'; e.currentTarget.style.borderColor = 'rgba(45,95,232,0.5)'; }}
                >
                  <Save size={13} /> {w.saving ? 'Saving…' : 'Save'}
                </button>
              )}
              {saveMsg && <div style={{ fontSize: 11, color: 'rgba(45,95,232,0.9)', fontFamily: "'IBM Plex Mono', monospace" }}>{saveMsg}</div>}
              {!isLast && (
                <button onClick={goNext} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '12px 22px', background: 'rgba(232,54,47,0.4)', border: '1px solid #E8362F', color: '#EDE6D6', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: canNext ? 'pointer' : 'default', fontFamily: "'Hanken Grotesk', sans-serif" }}>
                  Next <ChevronRight size={13} />
                </button>
              )}
              {isLast && (
                <button
                  onClick={handlePublish}
                  disabled={!readyToFinish}
                  style={{ flex: 1, padding: '12px 32px', background: readyToFinish ? '#E8362F' : 'rgba(255,255,255,0.06)', border: 'none', cursor: readyToFinish ? 'pointer' : 'not-allowed', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: readyToFinish ? '#EDE6D6' : 'rgba(237,230,214,0.2)', textTransform: 'uppercase' }}
                >
                  {isEdit ? (willSubmit ? 'Submit for Review' : 'Save Changes') : mode === 'admin' ? 'Publish Film' : 'Submit for Review'}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}