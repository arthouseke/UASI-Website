'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Info } from 'lucide-react';
import { getFilmBySlug } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import VideoPlayer from '@/components/VideoPlayer';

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
    return <div style={{ minHeight: '100vh', background: '#000', color: '#F4EFE7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading&hellip;</div>;
  }

  if (!film) {
    return <div style={{ minHeight: '100vh', background: '#000', color: '#F4EFE7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Film not found</div>;
  }

  const videoSrc = film.videoUrl || null;

  return (
    <div style={{ minHeight: '100vh', background: '#000', color: '#F4EFE7', fontFamily: "'Inter', sans-serif" }}>
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 20, display: 'flex', alignItems: 'center', padding: '12px 24px', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
        <Link href={`/film/${film.id}`} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(244,239,231,0.6)', textDecoration: 'none', fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          <ArrowLeft size={14} /> Back
        </Link>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: '#F4EFE7' }}>{film.title}</span>
        <div style={{ flex: 1 }} />
        <Link href={`/film/${film.id}`} style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'rgba(244,239,231,0.4)', textDecoration: 'none', fontSize: 11 }}>
          <Info size={14} /> Details
        </Link>
      </div>

      <div style={{ maxWidth: 960, margin: '0 auto', padding: '80px 24px 40px' }}>
        {videoSrc ? (
          <VideoPlayer src={videoSrc} poster={film.hero} title={film.title} />
        ) : (
          <div style={{ background: '#111', border: '1px solid rgba(255,255,255,0.06)', padding: '80px 40px', textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: 'rgba(244,239,231,0.4)', marginBottom: 12 }}>Video not available yet</div>
            <p style={{ fontSize: 12, color: 'rgba(244,239,231,0.25)', maxWidth: 400, margin: '0 auto', lineHeight: 1.6 }}>
              This film hasn&apos;t been uploaded for streaming. Check back later.
            </p>
          </div>
        )}

        <div style={{ marginTop: 32, display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px', fontFamily: "'Syne', sans-serif" }}>{film.title}</h2>
            <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.55)', lineHeight: 1.6 }}>{film.synopsis}</div>
          </div>
          <div style={{ width: 200 }}>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#555', textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Details</div>
            {[
              { label: 'Director', value: film.director },
              { label: 'Year', value: film.year },
              { label: 'Runtime', value: film.runtime ? `${Math.floor(film.runtime / 60)}h ${film.runtime % 60}m` : '—' },
            ].map(d => (
              <div key={d.label} style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 9, letterSpacing: '0.1em', color: '#6d001a', textTransform: 'uppercase' }}>{d.label}</div>
                <div style={{ fontSize: 12, color: '#C0C0C0' }}>{d.value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
