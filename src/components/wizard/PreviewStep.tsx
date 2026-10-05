'use client';

import { Play } from 'lucide-react';
import VideoPlayer from '@/components/VideoPlayer';
import type { PlayerFilmInfo } from '@/components/PausePanel';
import type { FilmDraftApi } from './useFilmDraft';
import type { IngestState } from './useIngestStatus';
import { card, cardTitle, cardHint } from './wizardStyles';
import { palette as p, control, alpha } from '@/lib/tokens';
import { TEXT, ACCENT, MUTED } from './wizardStyles';

// End-of-chain preview: watch the encoded film in the real player, plus the
// trailer and extras, before publishing. Only meaningful once the pipeline has
// promoted (videoReady === true).

export default function PreviewStep({ w, ingest }: { w: FilmDraftApi; ingest: IngestState }) {
  const videoUrl = ingest.film?.video_url || null;
  const poster = w.posters.poster_url || w.frames[0] || undefined;

  const playerInfo: PlayerFilmInfo = {
    title: w.details.title || 'Untitled Film',
    year: w.details.year || undefined,
    runtime: w.details.runtime || undefined,
    director: '',
    genres: w.details.genres,
    synopsis: w.details.synopsis || undefined,
    detailHref: '#',
  };

  return (
    <div style={card}>
      <div style={cardTitle}>Preview · Watch the encode</div>
      <div style={cardHint}>The full streaming player with the encoded ladder. Once you publish, this is what viewers see.</div>

      {videoUrl ? (
        <div style={{ aspectRatio: '16 / 9', overflow: 'hidden', background: '#000', border: '1px solid rgba(255,255,255,0.08)' }}>
          <VideoPlayer src={videoUrl} poster={poster} fit="stage" info={playerInfo} />
        </div>
      ) : (
        <div style={{ padding: '56px 24px', textAlign: 'center', fontSize: 12, color: alpha(TEXT, 0.35), border: '1px dashed alpha(MUTED,0.3)' }}>
          The encode hasn't finished yet — the preview unlocks once the pipeline reaches “Ready to stream”.
        </div>
      )}

      {/* Trailer */}
      {w.trailerUrl && (
        <div style={{ marginTop: 28 }}>
          <div style={{ fontSize: 10, letterSpacing: '0.14em', color: alpha(TEXT, 0.5), textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>
            Trailer
          </div>
          <video
            src={w.trailerUrl}
            controls
            preload="metadata"
            poster={poster}
            style={{ width: '100%', maxWidth: 520, aspectRatio: '16 / 9', background: '#000', border: '1px solid rgba(255,255,255,0.08)' }}
          />
        </div>
      )}

      {/* Extras */}
      {w.extras.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <div style={{ fontSize: 10, letterSpacing: '0.14em', color: alpha(TEXT, 0.5), textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>
            Extras · {w.extras.length}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
            {w.extras.map(extra => (
              <div key={extra.id} style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)', overflow: 'hidden' }}>
                <video src={extra.url} controls preload="metadata" poster={extra.thumbnail || undefined}
                  style={{ width: '100%', aspectRatio: '16 / 9', background: '#000', display: 'block' }} />
                <div style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: TEXT, fontWeight: 600 }}>
                    <Play size={10} color={ACCENT} /> {extra.label || extra.kind}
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
