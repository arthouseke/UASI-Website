'use client';

import { useState, useEffect } from 'react';
import { Check, Lock, ChevronRight, Image as ImageIcon, Film, Users, Tags, Globe2, Play as PlayIcon, Save, X } from 'lucide-react';
import { useFilmDraft } from './useFilmDraft';
import { useIngestStatus } from './useIngestStatus';
import ProgressStrip from './ProgressStrip';
import SourceStep from './SourceStep';
import DetailsStep from './DetailsStep';
import MediaStep from './MediaStep';
import { CastEditor, CrewEditor } from './CastCrewStep';
import ClassifyStep from './ClassifyStep';
import DistributionStep from './DistributionStep';
import PreviewStep from './PreviewStep';
import type { WizardMode } from './useFilmDraft';
import { clearCache } from '@/lib/films';

type Step = 'source' | 'details' | 'media' | 'people' | 'distribution' | 'preview';

// The 6-step journey. Each step is a heavier, self-contained surface — the
// former 9 tabs collapsed: Genres → Details, Extras → Media, Cast+Crew → People.
// Icons are unique per step (the old rail doubled Tags and Clapperboard).
const STEPS: { key: Step; label: string; icon: React.ReactNode }[] = [
  { key: 'source', label: 'Source', icon: <Film size={13} /> },
  { key: 'details', label: 'Details', icon: <Tags size={13} /> },
  { key: 'media', label: 'Media', icon: <ImageIcon size={13} /> },
  { key: 'people', label: 'Cast & Crew', icon: <Users size={13} /> },
  { key: 'distribution', label: 'Distribution', icon: <Globe2 size={13} /> },
  { key: 'preview', label: 'Preview', icon: <PlayIcon size={13} /> },
];

// Next-step cue per step — the footer names what comes next ("a journey, not a
// menu"), so a creator always knows what the flow is asking of them.
const NEXT_CUE: Partial<Record<Step, string>> = {
  source: 'Details — title, synopsis, and how readers will find it',
  details: 'Media — posters, frames, trailer, and extras',
  media: 'Cast & Crew — talent in billing order, then the crew behind it',
  people: 'Distribution — how people access the film, and when',
  distribution: 'Preview — watch the encode before publishing',
};

const STEP_ORDER: Step[] = STEPS.map(s => s.key);

// The shared, stage-based upload wizard. Used by both the admin and creator
// flows. Vertical left-hand rail, 6 steps: Source · Details · Media · Cast &
// Crew · Distribution · Preview (the former 9-tab taxonomy collapsed: Genres →
// Details, Extras → Media, Cast + Crew → People). Preview additionally
// requires the encode to have promoted before it unlocks.
export default function FilmWizard({ mode, filmId, onPublished, onExit }: { mode: WizardMode; filmId?: number; onPublished?: (filmId: number, title: string) => void; onExit?: () => void }) {
  const w = useFilmDraft(mode, filmId);
  const isEdit = w.isEdit;
  const [step, setStep] = useState<Step>('source');
  const [publishMsg, setPublishMsg] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const ingest = useIngestStatus(w.filmId);

  useEffect(() => {
    if (ingest.status === 'promoted') w.setVideoReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingest.status]);

  const locked = !w.filmId || (isEdit && w.loadingEdit);
  const isDone = w.published;
  const curIdx = STEP_ORDER.indexOf(step);
  const canNext = !locked && curIdx < STEP_ORDER.length - 1;
  const isLast = curIdx === STEP_ORDER.length - 1;

  // Per-step essential-field readiness (UX spec §4) — recomputed for the
  // merged 6-step flow. Details now gates on title AND genres (the folded
  // classify step); People gates on cast-or-noFormalCast AND director present.
  const readinessFor = (s: Step): boolean => {
    switch (s) {
      case 'source': return isEdit ? true : w.videoReady;
      case 'details': return !!w.details.title.trim() && w.details.genres.length > 0;
      case 'media': return !!w.posters.poster_url;
      case 'people': return (w.cast.length > 0 || w.noFormalCast) && w.directorPresent;
      case 'distribution': return true;
      case 'preview': return false;
    }
  };

  const allReady = (['source', 'details', 'media', 'people', 'distribution'] as Step[]).every(readinessFor);
  const readyToFinish = allReady && w.videoReady;

  const willSubmit = isEdit && w.mode === 'creator' && ['draft', 'rejected'].includes(w.seedStatus || '');

  const showProgress = Boolean(w.videoFile) || (isEdit && ingest.polling && ingest.status && !ingest.is_terminal);

  const encodeDone = w.videoReady || ingest.status === 'promoted';
  const cancelLabel = encodeDone ? 'Exit to Draft' : 'Cancel Upload';

  const goNext = () => { if (canNext) setStep(STEP_ORDER[curIdx + 1]); };

  const handleSave = async () => {
    setSaveMsg('');
    const res = await w.saveNow();
    setSaveMsg(res.ok ? 'Draft saved.' : (res.error || 'Save failed'));
  };

  const handleCancel = async () => {
    if (encodeDone) {
      if (onExit) onExit();
      else { w.reset(); setStep('source'); }
      return;
    }
    await w.cancelUpload();
    if (onExit) onExit();
    else setStep('source');
  };

  const handlePublish = async () => {
    setPublishMsg('');
    const res = await w.finalize();
    if (!res.ok) { setPublishMsg(res.error); return; }
    clearCache();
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
        {onExit && (
          <button onClick={onExit} style={{ background: 'none', border: 'none', color: '#E8362F', cursor: 'pointer', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0 }}>
            ← Back to Films
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {showProgress && step !== 'source' && (
        <ProgressStrip
          title={w.details.title.trim() || w.videoFile?.name || `Film ${w.filmId ?? ''}`}
          uploading={w.uploading}
          uploadPct={w.uploadPct}
          ingest={ingest}
          mode={mode}
        />
      )}

      {isDone ? (
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 8, padding: 32, textAlign: 'center' }}>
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
          {onExit ? (
            <button
              onClick={onExit}
              style={{ marginTop: 20, background: 'none', border: 'none', color: '#E8362F', cursor: 'pointer', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}
            >
              ← Back to Films
            </button>
          ) : null}
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 28, alignItems: 'flex-start' }}>
          <nav style={{ position: 'sticky', top: 76, flexShrink: 0, width: 200, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {STEPS.map((s) => {
              const active = s.key === step;
              const previewLocked = s.key === 'preview' && !w.videoReady && !isEdit;
              const isLocked = (locked && s.key !== 'source') || previewLocked;
              const canVisit = !isLocked;
              const done = readinessFor(s.key);
              return (
                <button
                  key={s.key}
                  onClick={() => canVisit && setStep(s.key)}
                  disabled={!canVisit}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
                    textAlign: 'left', borderRadius: 8,
                    fontSize: 11, letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 600,
                    fontFamily: "'Hanken Grotesk', sans-serif", cursor: canVisit ? 'pointer' : 'default',
                    background: active ? 'rgba(45,95,232,0.16)' : 'transparent',
                    border: 'none',
                    color: active ? '#EDE6D6' : done ? '#EDE6D6' : 'rgba(237,230,214,0.35)',
                    opacity: isLocked ? 0.45 : 1,
                  }}
                >
                  <span style={{ width: 16, display: 'inline-flex', justifyContent: 'center' }}>
                    {isLocked ? <Lock size={12} /> : done ? <Check size={13} color="#2D5FE8" /> : s.icon}
                  </span>
                  {s.label}
                </button>
              );
            })}
          </nav>

          <div style={{ flex: 1, minWidth: 0 }}>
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

            {step === 'source' && <SourceStep w={w} ingest={ingest} />}
            {step === 'details' && (
              <>
                <DetailsStep w={w} />
                <ClassifyStep w={w} />
              </>
            )}
            {step === 'media' && <MediaStep w={w} />}
            {step === 'people' && (
              <>
                <CastEditor w={w} />
                <CrewEditor w={w} />
              </>
            )}
            {step === 'distribution' && <DistributionStep w={w} />}
            {step === 'preview' && <PreviewStep w={w} ingest={ingest} />}

            {publishMsg && (
              <div style={{ margin: '0 0 12px', fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>
                {publishMsg}
              </div>
            )}

            {locked ? (
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.35)', padding: '8px 0' }}>
                Choose a video in the Source tab to unlock the rest of the flow.
              </div>
            ) : (
              <>
                {!isLast && (
                  <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.35)', marginTop: 16, fontFamily: "'Hanken Grotesk', sans-serif", letterSpacing: '0.02em' }}>
                    Next: <span style={{ color: 'rgba(237,230,214,0.6)' }}>{NEXT_CUE[step]}</span>
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 20, flexWrap: 'wrap' }}>
                {curIdx > 0 && (
                  <button onClick={() => setStep(STEP_ORDER[curIdx - 1])} style={{ padding: '12px 20px', background: 'transparent', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(237,230,214,0.6)', fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif" }}>
                    Back
                  </button>
                )}
                {w.filmId && (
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

                <button onClick={handleCancel} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '12px 18px', background: 'transparent', border: '1px solid rgba(155,160,172,0.35)', color: 'rgba(237,230,214,0.6)', fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif" }}>
                  <X size={13} /> {cancelLabel}
                </button>

                <div style={{ flex: 1 }} />

                {!isLast && (
                  <button onClick={goNext} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '12px 22px', background: 'rgba(232,54,47,0.4)', border: '1px solid #E8362F', color: '#EDE6D6', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: canNext ? 'pointer' : 'default', fontFamily: "'Hanken Grotesk', sans-serif" }}>
                    Next <ChevronRight size={13} />
                  </button>
                )}
                {isLast && (
                  <button
                    onClick={handlePublish}
                    disabled={!readyToFinish}
                    style={{ flex: 1, maxWidth: 360, padding: '12px 32px', background: readyToFinish ? '#E8362F' : 'rgba(255,255,255,0.06)', border: 'none', cursor: readyToFinish ? 'pointer' : 'not-allowed', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: readyToFinish ? '#EDE6D6' : 'rgba(237,230,214,0.2)', textTransform: 'uppercase' }}
                  >
                    {isEdit ? (willSubmit ? 'Submit for Review' : 'Save Changes') : mode === 'admin' ? 'Publish Film' : 'Submit for Review'}
                  </button>
                )}
              </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}