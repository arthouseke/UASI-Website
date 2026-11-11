'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { getFilmBySlug } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import VideoPlayer from '@/components/VideoPlayer';
import type { PlayerFilmInfo } from '@/components/PausePanel';
import { uuid } from '@/lib/utils';
import { token } from '@/lib/tokens';
import { resolveResume } from '@/lib/resume';
import { fetchMediaEntry } from '@/lib/mediaEntryClient';

const TEXT = token.text;

function fmtRuntime(min: number | undefined): string | undefined {
  if (!min || min <= 0) return undefined;
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function WatchPage() {
  const params = useParams();
  const id = params?.id as string;
  const [film, setFilm] = useState<Film | null>(null);
  const [loading, setLoading] = useState(true);
  const [startAt, setStartAt] = useState(0);
  // The tokenised Worker URL. Resolved alongside the film so the player mounts
  // once, on the right source, instead of loading a legacy URL and swapping it.
  const [mediaSrc, setMediaSrc] = useState<string | null>(null);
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
    // Film + resume position + media entry in one go: the player mounts only once
    // the stored position and the delivery URL are both known, so resume never
    // races the first seek and playback never starts on a URL that is about to
    // be replaced.
    const resumeReq = Number.isFinite(filmId)
      ? fetch(`/api/watch-history?film_id=${filmId}`)
          .then((r) => r.json())
          .then((d) => d?.entry ?? null)
          .catch(() => null)
      : Promise.resolve(null);

    // No fallback here — the stored URL is only reachable after the film row
    // loads, so the bridge is applied below once it does.
    const mediaReq = Number.isFinite(filmId)
      ? fetchMediaEntry(filmId, null)
      : Promise.resolve(null);

    Promise.all([getFilmBySlug(id), resumeReq, mediaReq]).then(([f, entry, media]) => {
      setFilm(f);
      setStartAt(resolveResume(entry, f?.runtime).startAt);
      setMediaSrc(media ?? f?.videoUrl ?? null);
      setLoading(false);
    });
  }, [id]);

  if (loading) {
    return <div style={{ height: '100dvh', background: '#000', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading&hellip;</div>;
  }

  if (!film) {
    return <div style={{ height: '100dvh', background: '#000', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Film not found</div>;
  }

  const videoSrc = mediaSrc;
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