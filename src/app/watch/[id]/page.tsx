'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Info } from 'lucide-react';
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

export default function WatchPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [film, setFilm] = useState<Film | null>(null);
  const [loading, setLoading] = useState(true);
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
    getFilmBySlug(id).then(f => {
      setFilm(f);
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
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 40,
        display: 'flex', alignItems: 'center', padding: '12px 22px',
        background: 'linear-gradient(to bottom, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.35) 70%, transparent 100%)',
        backdropFilter: 'blur(6px)', pointerEvents: 'none',
      }}>
        <button
          onClick={() => router.push(`/film/${film.id}`)}
          style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(237,230,214,0.75)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', minHeight: 24, fontFamily: "'Hanken Grotesk', sans-serif" }}
        >
          <ArrowLeft size={14} /> Back
        </button>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 12.5, fontWeight: 600, color: TEXT, letterSpacing: '0.02em', opacity: 0.9 }}>{film.title}</span>
        <div style={{ flex: 1 }} />
        <Link href={`/film/${film.id}`} style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 6, minHeight: 24, color: 'rgba(237,230,214,0.55)', textDecoration: 'none', fontSize: 11, letterSpacing: '0.05em' }}>
          <Info size={14} /> Details
        </Link>
      </div>

      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {videoSrc ? (
          <VideoPlayer src={videoSrc} poster={film.hero} fit="stage" info={playerInfo} subtitles={film.subtitles}
            chapters={film.chapters}
            audioLabels={film.audioTracks}
            subtitleLabels={film.subtitleLabels}
            sessionId={sessionId}
            onPlaybackProgress={reportPlayback}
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