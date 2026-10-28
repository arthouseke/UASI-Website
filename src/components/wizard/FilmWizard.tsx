'use client';

import { useState, useEffect } from 'react';
import { Check, Lock, ChevronRight, ChevronLeft, Image as ImageIcon, Film, Users, Tags, Globe2, Play as PlayIcon, Save, X } from 'lucide-react';
import { useFilmDraft, draftReadiness } from './useFilmDraft';
import { useIngestStatus } from './useIngestStatus';
import ProgressStrip from './ProgressStrip';
import SourceStep from './SourceStep';
import DetailsStep from './DetailsStep';
import MediaStep from './MediaStep';
import CastCrewStep from './CastCrewStep';
import DistributionStep from './DistributionStep';
import PreviewStep from './PreviewStep';
import type { WizardMode } from './useFilmDraft';
import { clearCache } from '@/lib/films';
import { useBreakpoint } from '@/lib/data';
import { palette as p, control, alpha, token, font, radius } from '@/lib/tokens';
import { TEXT, ACCENT } from './wizardStyles';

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

const STEP_BLURB: Record<Step, string> = {
  source: 'Add the film file — it uploads and processes in the background while you fill in the rest.',
  details: 'Title, synopsis and the words people search for. Runtime fills in from the source file.',
  media: 'The poster, frames, trailer and extras that present the film.',
  people: 'Who made it: cast in billing order, plus the crew behind the camera.',
  distribution: 'How people watch it, where, and when it goes live.',
  preview: 'Watch the finished encode, then publish.',
};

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

// One width for the whole wizard. The former 1180 cap (and the 960 wrapper the
// studio page used to add) left the Details/Media two-pane layouts cramped, so
// the flow now runs to 1560 and lets each step use the extra room. The parent
// shells already own the page gutters, so this only caps the measure.
const WIZARD_MAX = 1560;

const secondaryBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 44, padding: '12px 18px',
  background: 'transparent', border: `1px solid ${alpha(token.text, 0.16)}`, borderRadius: radius.md,
  color: alpha(TEXT, 0.8), fontSize: 11, fontWeight: 600, letterSpacing: '0.1em',
  textTransform: 'uppercase', cursor: 'pointer', fontFamily: font.body,
};

// The shared, stage-based upload wizard. Used by both the admin and creator
// flows. Desktop: a sticky rail + content column capped at `WIZARD_MAX`. Mobile:
// a horizontal step strip and a stacked action bar. Six steps: Source · Details
// · Media · Cast & Crew · Distribution · Preview.
export default function FilmWizard({ mode, filmId, onPublished, onExit }: { mode: WizardMode; filmId?: number; onPublished?: (filmId: number, title: string) => void; onExit?: () => void }) {
  const w = useFilmDraft(mode, filmId);
  const { isMobile } = useBreakpoint();
  const isEdit = w.isEdit;
  const [step, setStep] = useState<Step>('source');
  const [publishMsg, setPublishMsg] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [saveError, setSaveError] = useState(false);
  const ingest = useIngestStatus(w.filmId);

  const setProbeRuntime = w.setProbeRuntime;
  useEffect(() => {
    if (ingest.status === 'promoted') w.setVideoReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingest.status]);

  // Runtime is derived from the Stage-0 probe, not typed. Feed the readout in
  // Details as soon as the source has been analysed.
  const sourceRuntime = (ingest.source as unknown as { runtime_seconds?: number | null } | null | undefined)?.runtime_seconds ?? null;
  useEffect(() => {
    setProbeRuntime(sourceRuntime);
  }, [sourceRuntime, setProbeRuntime]);

  const locked = !w.filmId || (isEdit && w.loadingEdit);
  const isDone = w.published;
  const curIdx = STEP_ORDER.indexOf(step);
  const canNext = !locked && curIdx < STEP_ORDER.length - 1;
  const isLast = curIdx === STEP_ORDER.length - 1;

  // Per-step essential-field readiness (UX spec §4) — one shared definition in
  // `draftReadiness` so the rail and the Preview checklist always agree.
  const readiness = draftReadiness(w, isEdit);
  const readinessFor = (s: Step): boolean => s === 'preview' ? false : readiness.find(r => r.key === s)?.ok ?? true;

  const allReady = readiness.every(r => r.ok);
  const readyToFinish = allReady && w.videoReady;

  const willSubmit = isEdit && w.mode === 'creator' && ['draft', 'rejected'].includes(w.seedStatus || '');

  const showProgress = Boolean(w.videoFile) || (isEdit && ingest.polling && ingest.status && !ingest.is_terminal);

  const encodeDone = w.videoReady || ingest.status === 'promoted';
  const cancelLabel = encodeDone ? 'Exit to Draft' : 'Cancel Upload';

  const goNext = () => { if (canNext) setStep(STEP_ORDER[curIdx + 1]); };

  const handleSave = async () => {
    setSaveMsg('');
    setSaveError(false);
    const res = await w.saveNow();
    setSaveError(!res.ok);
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
      <div style={{ maxWidth: WIZARD_MAX, margin: '0 auto' }}>
        <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 20 }}>Edit Film</h2>
        <div style={{ fontSize: 13, color: token.muted }}>Loading film…</div>
      </div>
    );
  }

  if (isEdit && w.editError) {
    return (
      <div style={{ maxWidth: WIZARD_MAX, margin: '0 auto' }}>
        <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 20 }}>Edit Film</h2>
        <div style={{ fontSize: 12, color: control.danger, background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, borderRadius: radius.md, padding: '10px 14px', marginBottom: 16 }}>
          {w.editError}
        </div>
        {onExit && (
          <button onClick={onExit} style={{ ...secondaryBtn, border: 'none', padding: 0, minHeight: 24 }}>
            <ChevronLeft size={13} /> Back to Films
          </button>
        )}
      </div>
    );
  }

  // Footer state line: one honest answer to "did that save?".
  const saveState = w.castCrewStatus === 'error'
    ? { text: w.castCrewError || 'Some changes did not save', danger: true }
    : (w.saving || w.castCrewStatus === 'saving')
      ? { text: 'Saving…', danger: false }
      : saveMsg
        ? { text: saveMsg, danger: saveError }
        : w.savedAt
          ? { text: 'All changes saved', danger: false }
          : null;

  const primaryLabel = isLast
    ? (isEdit ? (willSubmit ? 'Submit for Review' : 'Save Changes') : mode === 'admin' ? 'Publish Film' : 'Submit for Review')
    : 'Continue';
  const primaryDisabled = isLast ? !readyToFinish : !canNext;

  return (
    <div style={{ width: '100%', maxWidth: WIZARD_MAX, margin: '0 auto' }}>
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
        <div style={{ background: token.surface, border: `1px solid ${alpha(token.text, 0.08)}`, borderRadius: radius.lg, padding: 32, textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: alpha(p.protest, 0.15), display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Check size={24} color={p.protest} />
          </div>
          <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 22, margin: '0 0 6px' }}>
            {willSubmit ? 'Submitted for Review' : isEdit ? 'Changes saved' : mode === 'admin' ? 'Film Published' : 'Submitted for Review'}
          </h2>
          <p style={{ fontSize: 13, color: alpha(TEXT, 0.7), margin: '0 0 4px' }}>
            {isEdit
              ? willSubmit
                ? `${w.details.title.trim()} was sent for review.`
                : `${w.details.title.trim()} was updated live.`
              : mode === 'admin'
                ? `${w.details.title.trim()} is now live on Arthouse and visible to all members.`
                : 'Arthouse will review your film and respond shortly.'}
          </p>
          <div style={{ marginTop: 20, color: token.muted, fontSize: 12, fontStyle: 'italic' }}>
            {ingest.status === 'promoted' ? 'Everything is on the CDN.' : 'Transcoding continues in the background — see the Source tab.'}
          </div>
          {onExit ? (
            <button onClick={onExit} style={{ ...secondaryBtn, marginTop: 20, borderColor: alpha(token.text, 0.2) }}>
              <ChevronLeft size={13} /> Back to Films
            </button>
          ) : null}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 40, alignItems: 'flex-start' }}>
          {isMobile ? (
            <nav aria-label="Upload steps" style={{ width: '100%', display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
              {STEPS.map((s, i) => {
                const active = s.key === step;
                const previewLocked = s.key === 'preview' && !w.videoReady && !isEdit;
                const isLocked = (locked && s.key !== 'source') || previewLocked;
                const done = readinessFor(s.key);
                return (
                  <button
                    key={s.key}
                    onClick={() => !isLocked && setStep(s.key)}
                    disabled={isLocked}
                    aria-current={active ? 'step' : undefined}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, minHeight: 40,
                      padding: '9px 13px', borderRadius: radius.pill, fontSize: 11, fontWeight: 600,
                      letterSpacing: '0.06em', textTransform: 'uppercase', whiteSpace: 'nowrap',
                      fontFamily: font.body, cursor: isLocked ? 'default' : 'pointer',
                      background: active ? alpha(p.protest, 0.16) : 'transparent',
                      border: `1px solid ${active ? alpha(p.protest, 0.5) : alpha(token.text, 0.12)}`,
                      color: isLocked ? alpha(TEXT, 0.4) : active ? TEXT : alpha(TEXT, 0.75),
                      opacity: isLocked ? 0.6 : 1,
                    }}
                  >
                    <span aria-hidden="true" style={{ fontFamily: font.mono, fontSize: 10, color: active ? TEXT : token.muted }}>{String(i + 1).padStart(2, '0')}</span>
                    {isLocked ? <Lock size={11} /> : done ? <Check size={12} color={p.protest} /> : null}
                    {s.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <nav aria-label="Upload steps" style={{ position: 'sticky', top: 76, flexShrink: 0, width: 240, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {STEPS.map((s, i) => {
                const active = s.key === step;
                const previewLocked = s.key === 'preview' && !w.videoReady && !isEdit;
                const isLocked = (locked && s.key !== 'source') || previewLocked;
                const done = readinessFor(s.key);
                return (
                  <button
                    key={s.key}
                    onClick={() => !isLocked && setStep(s.key)}
                    disabled={isLocked}
                    aria-current={active ? 'step' : undefined}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, padding: '10px 14px',
                      textAlign: 'left', borderRadius: radius.md,
                      fontSize: 11, letterSpacing: '0.05em', textTransform: 'uppercase', fontWeight: 600,
                      fontFamily: font.body, cursor: isLocked ? 'default' : 'pointer',
                      background: active ? alpha(p.protest, 0.16) : 'transparent',
                      border: 'none',
                      color: isLocked ? alpha(TEXT, 0.4) : active ? TEXT : done ? alpha(TEXT, 0.85) : alpha(TEXT, 0.62),
                    }}
                  >
                    <span aria-hidden="true" style={{ width: 18, fontFamily: font.mono, fontSize: 10, color: active ? TEXT : token.muted }}>{String(i + 1).padStart(2, '0')}</span>
                    <span style={{ width: 14, display: 'inline-flex', justifyContent: 'center' }}>
                      {isLocked ? <Lock size={12} /> : done ? <Check size={13} color={p.protest} /> : s.icon}
                    </span>
                    {s.label}
                  </button>
                );
              })}
            </nav>
          )}

          <div style={{ flex: 1, minWidth: 0, width: '100%' }}>
            <header style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted }}>
                  {isEdit ? 'Edit film' : mode === 'admin' ? 'New film' : 'Your film'}
                </span>
                <span aria-hidden="true" style={{ color: alpha(token.text, 0.6) }}>·</span>
                <span style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted }}>
                  Step {curIdx + 1} of {STEPS.length}
                </span>
              </div>
              <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: isMobile ? 24 : 28, margin: '0 0 6px', lineHeight: 1.15 }}>
                {STEPS[curIdx].label}
              </h2>
              <p style={{ fontSize: 13, lineHeight: 1.5, color: alpha(TEXT, 0.62), margin: 0 }}>
                {STEP_BLURB[step]}
              </p>
            </header>

            {step === 'source' && <SourceStep w={w} ingest={ingest} />}
            {step === 'details' && <DetailsStep w={w} onGoToMedia={() => setStep('media')} />}
            {step === 'media' && <MediaStep w={w} />}
            {step === 'people' && <CastCrewStep w={w} />}
            {step === 'distribution' && <DistributionStep w={w} />}
            {step === 'preview' && <PreviewStep w={w} ingest={ingest} />}

            {publishMsg && (
              <div role="alert" style={{ margin: '0 0 12px', fontSize: 12, color: control.danger, background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, borderRadius: radius.md, padding: '10px 14px' }}>
                {publishMsg}
              </div>
            )}

            {locked ? (
              <div style={{ fontSize: 12, color: token.muted, padding: '8px 0' }}>
                Choose a video in the Source tab to unlock the rest of the flow.
              </div>
            ) : (
              <div style={{ marginTop: 26 }}>
                {!isLast && (
                  <div style={{ fontSize: 12, color: token.muted, marginBottom: 14 }}>
                    Next: <span style={{ color: alpha(TEXT, 0.8) }}>{NEXT_CUE[step]}</span>
                  </div>
                )}
                {isLast && !readyToFinish && (
                  <div style={{ fontSize: 12, color: token.muted, marginBottom: 14 }}>
                    Finish the earlier steps — source, title and genre, poster, cast, and a director — to enable this action.
                  </div>
                )}
                <div
                  style={{
                    display: 'flex', flexWrap: 'wrap', gap: 10,
                    alignItems: 'center', justifyContent: 'space-between',
                    borderTop: `1px solid ${alpha(token.text, 0.08)}`, paddingTop: 16,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    {curIdx > 0 && (
                      <button onClick={() => setStep(STEP_ORDER[curIdx - 1])} style={secondaryBtn}>
                        <ChevronLeft size={13} /> Back
                      </button>
                    )}
                    {w.filmId && (
                      <button
                        onClick={handleSave}
                        disabled={w.saving}
                        style={{ ...secondaryBtn, borderColor: alpha(p.protest, 0.5), color: alpha(TEXT, 0.8), cursor: w.saving ? 'default' : 'pointer' }}
                        onMouseEnter={e => { e.currentTarget.style.borderColor = p.protest; e.currentTarget.style.color = TEXT; }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = alpha(p.protest, 0.5); e.currentTarget.style.color = alpha(TEXT, 0.8); }}
                        onFocus={e => { e.currentTarget.style.borderColor = p.protest; e.currentTarget.style.color = TEXT; }}
                        onBlur={e => { e.currentTarget.style.borderColor = alpha(p.protest, 0.5); e.currentTarget.style.color = alpha(TEXT, 0.8); }}
                      >
                        <Save size={13} /> {w.saving ? 'Saving…' : 'Save'}
                      </button>
                    )}
                    <span aria-live="polite" style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em', color: saveState?.danger ? control.danger : token.muted, textTransform: 'uppercase' }}>
                      {saveState?.text || ''}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginLeft: 'auto' }}>
                    <button onClick={handleCancel} style={{ ...secondaryBtn, border: 'none', color: alpha(TEXT, 0.55), padding: '12px 8px' }}>
                      <X size={13} /> {cancelLabel}
                    </button>
                    <button
                      onClick={isLast ? handlePublish : goNext}
                      disabled={primaryDisabled}
                      style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                        minHeight: 44, padding: '12px 26px', borderRadius: radius.md, border: 'none',
                        background: primaryDisabled ? alpha(token.text, 0.08) : ACCENT,
                        color: primaryDisabled ? alpha(TEXT, 0.4) : p.void,
                        fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.12em',
                        textTransform: 'uppercase', cursor: primaryDisabled ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {primaryLabel} {isLast ? null : <ChevronRight size={13} aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
