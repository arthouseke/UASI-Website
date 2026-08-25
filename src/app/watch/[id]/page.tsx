'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Info } from 'lucide-react';
import { getFilmBySlug } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import VideoPlayer from '@/components/VideoPlayer';
import type { PlayerFilmInfo } from '@/components/PausePanel';

const TEXT = '#EDE6D6';
const ACCENT = '#E8362F';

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

  const meta = [
    film.year,
    runtime,
    film.director,
    film.resolution,
    film.audio,
    ...(film.genres?.slice(0, 3) || []),
  ].filter(Boolean) as string[];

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
          style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(237,230,214,0.75)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif" }}
        >
          <ArrowLeft size={14} /> Back
        </button>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 12.5, fontWeight: 600, color: TEXT, letterSpacing: '0.02em', opacity: 0.9 }}>{film.title}</span>
        <div style={{ flex: 1 }} />
        <Link href={`/film/${film.id}`} style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 6, color: 'rgba(237,230,214,0.55)', textDecoration: 'none', fontSize: 11, letterSpacing: '0.05em' }}>
          <Info size={14} /> Details
        </Link>
      </div>

      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {videoSrc ? (
          <VideoPlayer src={videoSrc} poster={film.hero} fit="stage" info={playerInfo} subtitles={film.subtitles} />
        ) : (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
            <div style={{ fontSize: 14, color: 'rgba(237,230,214,0.4)', marginBottom: 12 }}>Video not available yet</div>
            <p style={{ fontSize: 12, color: 'rgba(237,230,214,0.25)', maxWidth: 400, margin: '0 auto', lineHeight: 1.6, textAlign: 'center' }}>
              This film hasn&apos;t been uploaded for streaming. Check back later.
            </p>
          </div>
        )}
      </div>

      <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', background: '#000', padding: '16px 26px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, fontFamily: "'Syne', sans-serif", textTransform: 'uppercase', letterSpacing: '-0.01em' }}>{film.title}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {meta.map((m, i) => (
              <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 10.5, letterSpacing: '0.08em', color: 'rgba(237,230,214,0.55)', textTransform: 'uppercase' }}>{m}</span>
                {i < meta.length - 1 && <span style={{ display: 'inline-block', width: 1, height: 9, background: 'rgba(237,230,214,0.25)' }} />}
              </span>
            ))}
          </div>
          <div style={{ flex: 1 }} />
          <Link href={`/film/${film.id}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: ACCENT, color: TEXT, textDecoration: 'none', fontSize: 10.5, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', padding: '8px 14px' }}>
            More Details <Info size={12} />
          </Link>
        </div>
        {film.synopsis && (
          <p style={{ margin: '8px 0 0', fontSize: 12.5, lineHeight: 1.6, color: 'rgba(237,230,214,0.55)', maxWidth: 720, fontWeight: 300,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {film.synopsis}
          </p>
        )}
      </div>
    </div>
  );
}