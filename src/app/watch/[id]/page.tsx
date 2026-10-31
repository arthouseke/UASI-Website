'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { getFilmBySlug } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import VideoPlayer from '@/components/VideoPlayer';
import type { PlayerFilmInfo } from '@/components/PausePanel';
import { uuid } from '@/lib/utils';
import { token } from '@/lib/tokens';

const TEXT = token.text;

function fmtRuntime(min: number | undefined): string | undefined {
  if (!min || min <= 0) return undefined;
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/** The shape `/api/watch-history?film_id=` returns for one film. */
interface ResumeEntry {
  progress?: number;
  position_seconds?: number;
}

const RESUME_MIN_SECONDS = 5;
const RESUME_FINISHED_PERCENT = 95;
const RESUME_TAIL_SECONDS = 10;

/**
 * Where playback should start.
 *
 * A film you finished starts over — resuming a member into the closing credits
 * is not a courtesy. Anything under five seconds is noise from a stray
 * timeupdate, and the last ten seconds are trimmed so a stored position at the
 * very end cannot fire `ended` the instant playback begins.
 */
function resumeStart(entry: ResumeEntry | null, runtimeMinutes: number | undefined): number {
  const position = Math.round(Number(entry?.position_seconds) || 0);
  const progress = Number(entry?.progress) || 0;
  if (!entry || position < RESUME_MIN_SECONDS) return 0;
  if (progress >= RESUME_FINISHED_PERCENT) return 0;
  const total = (runtimeMinutes || 0) * 60;
  if (total > 0) return Math.min(position, Math.max(0, total - RESUME_TAIL_SECONDS));
  return position;
}

export default function WatchPage() {
  const params = useParams();
  const id = params?.id as string;
  const [film, setFilm] = useState<Film | null>(null);
  const [loading, setLoading] = useState(true);
  const [startAt, setStartAt] = useState(0);
  // Secure-context-safe UUID (crypto.randomUUID() is undefined over plain HTTP
  // to a LAN IP). Lazy useState initializer: runs once per mount, safe in render.
  const [sessionId] = useState(function uuidOnce() { return uuid(); });

  // Report monotonic watched-seconds to the Studio measurement endpoint.
  // The server derives completion % server-side (never trust a client percent).
  const reportPlayback = useCallback((watchedSeconds: number, duration: { known: boolean; seconds?: number }) => {
    const sid = sessionId;
    const filmId = id;
    if (!sid || !filmId) return;
    try {
      const body = {
        film_id: Number(filmId),
        session_id: sid,
        watched_seconds: Math.round(watchedSeconds),
        duration: duration.known && duration.seconds ? Math.round(duration.seconds) : null,
      };
      // Fire-and-forget; periodic + throttled by the player.
      void fetch('/api/studio/playback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(() => { /* best-effort observation */ });
    } catch { /* ignore */ }
  }, [id, sessionId]);

  useEffect(() => {
    if (!id) return;
    const filmId = Number(id);
    // Film + resume position in one go: the player mounts only once the stored
    // position is known, so resume never races the first seek.
    const resumeReq = Number.isFinite(filmId)
      ? fetch(`/api/watch-history?film_id=${filmId}`)
          .then((r) => r.json())
          .then((d) => d?.entry ?? null)
          .catch(() => null)
      : Promise.resolve(null);

    Promise.all([getFilmBySlug(id), resumeReq]).then(([f, entry]) => {
      setFilm(f);
      setStartAt(resumeStart(entry, f?.runtime));
      setLoading(false);
    });
  }, [id]);

  if (loading) {
    return <div style={{ height: '100dvh', background: '#000', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading&hellip;</div>;
  }

  if (!film) {
    return <div style={{ height: '100dvh', background: '#000', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Film not found</div>;
  }

  const videoSrc = film.videoUrl || null;
  const runtime = fmtRuntime(film.runtime);

  const playerInfo: PlayerFilmInfo = {
    title: film.title,
    year: film.year,
    runtime,
    director: film.director || undefined,
    genres: film.genres?.length ? film.genres : undefined,
    synopsis: film.synopsis || undefined,
    detailHref: `/film/${film.id}`,
  };

  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: '#000', color: TEXT, fontFamily: "'Hanken Grotesk', sans-serif" }}>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {videoSrc ? (
          <VideoPlayer src={videoSrc} poster={film.hero} fit="stage" info={playerInfo} subtitles={film.subtitles}
            chapters={film.chapters}
            audioLabels={film.audioTracks}
            subtitleLabels={film.subtitleLabels}
            sessionId={sessionId}
            onPlaybackProgress={reportPlayback}
            startAt={startAt}
          />
        ) : (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
            <div style={{ fontSize: 14, color: token.muted, marginBottom: 12 }}>Video not available yet</div>
            <p style={{ fontSize: 12, color: token.muted, maxWidth: 400, margin: '0 auto', lineHeight: 1.6, textAlign: 'center' }}>
              This film hasn&apos;t been uploaded for streaming. Check back later.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}