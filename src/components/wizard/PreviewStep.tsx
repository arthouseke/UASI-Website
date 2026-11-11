'use client';

import { Check, Clock, Minus, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import VideoPlayer from '@/components/VideoPlayer';
import type { PlayerFilmInfo } from '@/components/PausePanel';
import type { FilmDraftApi } from './useFilmDraft';
import { draftReadiness, formatRuntime, goLiveSummary } from './useFilmDraft';
import type { IngestState } from './useIngestStatus';
import { card, cardTitle, cardHint } from './wizardStyles';
import { alpha, token, font, radius } from '@/lib/tokens';
import { TEXT, ACCENT, MUTED } from './wizardStyles';
import { fetchMediaEntry } from '@/lib/mediaEntryClient';

// End-of-chain preview: watch the encoded film in the real player, plus the
// trailer and extras, before publishing. Only meaningful once the pipeline has
// promoted (videoReady === true). The checklist mirrors the wizard's own gates
// (one shared `draftReadiness`), so "everything I need is done" is provable here
// rather than only implied by a button turning red.

function SubHead({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.14em', color: MUTED, textTransform: 'uppercase', fontWeight: 500, marginBottom: 10 }}>
      {children}
    </div>
  );
}

export default function PreviewStep({ w, ingest }: { w: FilmDraftApi; ingest: IngestState }) {
  const videoUrl = ingest.film?.video_url || null;
  const poster = w.posters.poster_url || w.frames[0] || undefined;
  const readiness = draftReadiness(w, w.isEdit);
  const remaining = readiness.filter(r => !r.ok);
  const goLive = goLiveSummary(w);

  // The preview plays a *draft*, so its URL has to be minted for the owner —
  // `/api/media/token` resolves that scope from the session. `resolved` carries
  // the inputs it was minted for, so switching films or re-encoding can never
  // leave a stale source mounted under a new title.
  const filmId = w.filmId ?? null;
  const wantKey = filmId && videoUrl ? `${filmId}:${videoUrl}` : null;
  const [resolved, setResolved] = useState<{ key: string; src: string | null } | null>(null);

  useEffect(() => {
    if (!wantKey || !filmId || !videoUrl) return;
    let cancelled = false;
    fetchMediaEntry(filmId, videoUrl).then((src) => {
      if (!cancelled) setResolved({ key: wantKey, src });
    });
    return () => { cancelled = true; };
  }, [wantKey, filmId, videoUrl]);

  const previewSrc = resolved && resolved.key === wantKey ? resolved.src : null;

  const playerInfo: PlayerFilmInfo = {
    title: w.details.title || 'Untitled Film',
    year: w.details.year || undefined,
    runtime: formatRuntime(w.runtimeSeconds) || undefined,
    director: '',
    genres: w.details.genres,
    synopsis: w.details.synopsis || undefined,
    detailHref: '#',
  };

  return (
    <div style={card}>
      <div style={cardTitle}>Preview</div>
      <div style={cardHint}>This is the exact player and encode viewers will get. Check it, then publish.</div>

      {/* Go-live answer, first thing. "Direct to streaming" does not mean live on
          save for a creator — it means live once review passes — so say which of
          those is about to happen, using the shared `goLiveSummary`. */}
      <div
        style={{
          display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 20, padding: '14px 16px',
          background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.1)}`,
          borderLeft: `2px solid ${token.apparatus}`, borderRadius: radius.md,
        }}
      >
        <span aria-hidden="true" style={{ marginTop: 1, color: token.apparatus, display: 'inline-flex' }}>
          <Clock size={14} aria-hidden="true" />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted, marginBottom: 6 }}>
            When it goes live
          </div>
          <div aria-live="polite" style={{ fontSize: 15, fontWeight: 700, color: TEXT, lineHeight: 1.3, marginBottom: 4 }}>
            {goLive.headline}
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.6, color: alpha(TEXT, 0.75) }}>
            {goLive.detail}
          </div>
          <div style={{ marginTop: 8, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.muted }}>
            Button: {goLive.action}
          </div>
        </div>
      </div>

      {videoUrl ? (
        <div style={{ aspectRatio: '16 / 9', overflow: 'hidden', background: '#000', border: `1px solid ${token.hairline}`, borderRadius: radius.md }}>
          {previewSrc ? (
            <VideoPlayer src={previewSrc} poster={poster} fit="stage" info={playerInfo} />
          ) : (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: font.mono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted }}>
              Preparing preview…
            </div>
          )}
        </div>
      ) : (
        <div style={{ padding: '56px 24px', textAlign: 'center', fontSize: 12, lineHeight: 1.6, color: token.muted, border: `1px dashed ${alpha(token.muted, 0.3)}`, borderRadius: radius.md }}>
          The encode hasn’t finished yet — the preview unlocks once processing reaches “Ready to stream”.
        </div>
      )}

      {/* Readiness checklist — the same gates that enable the publish button. */}
      <div style={{ marginTop: 26 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <SubHead>Before you publish</SubHead>
          <span style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em', color: token.muted }}>
            {remaining.length === 0 ? 'All set' : `${remaining.length} left`}
          </span>
        </div>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6 }}>
          {readiness.map(item => (
            <li
              key={item.key}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '9px 11px', background: alpha(token.text, item.ok ? 0.02 : 0.04), border: `1px solid ${alpha(token.text, 0.07)}`, borderRadius: radius.md }}
            >
              <span aria-hidden="true" style={{ display: 'inline-flex', marginTop: 1, color: item.ok ? token.apparatus : alpha(token.text, 0.35) }}>
                {item.ok ? <Check size={13} /> : <Minus size={13} />}
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 12, fontWeight: 600, color: item.ok ? TEXT : alpha(TEXT, 0.8) }}>{item.label}</span>
                <span style={{ display: 'block', fontSize: 11, lineHeight: 1.4, color: token.muted }}>
                  {item.hint}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {w.trailerUrl && (
        <div style={{ marginTop: 28 }}>
          <SubHead>Trailer</SubHead>
          <video
            src={w.trailerUrl}
            controls
            preload="metadata"
            poster={poster}
            style={{ width: '100%', maxWidth: 520, aspectRatio: '16 / 9', background: '#000', border: `1px solid ${token.hairline}`, borderRadius: radius.md }}
          />
        </div>
      )}

      {w.extras.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <SubHead>Extras · {w.extras.length}</SubHead>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
            {w.extras.map(extra => (
              <div key={extra.id} style={{ border: `1px solid ${token.hairline}`, background: alpha(token.text, 0.02), overflow: 'hidden', borderRadius: radius.md }}>
                <video src={extra.url} controls preload="metadata" poster={extra.thumbnail || undefined}
                  style={{ width: '100%', aspectRatio: '16 / 9', background: '#000', display: 'block' }} />
                <div style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: TEXT, fontWeight: 600 }}>
                    <Play size={10} color={ACCENT} aria-hidden="true" /> {extra.label || extra.kind}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
