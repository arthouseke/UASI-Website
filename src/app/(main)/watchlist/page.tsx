'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useWindowWidth } from '@/lib/data';
import { getAllFilms, getCollections } from '@/lib/films';
import { createClient } from '@/lib/supabase/client';
import type { Film } from '@/lib/allFilms';
import type { AppCollection } from '@/lib/films';

export default function WatchlistPage() {
  const router = useRouter();
  const w = useWindowWidth();
  const isMobile = w < 768;
  const pad = isMobile ? 24 : 64;
  const [films, setFilms] = useState<Film[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'hero' | 'drill'>('hero');
  const [watchlistFilmIds, setWatchlistFilmIds] = useState<number[]>([]);
  const [supabase] = useState(() => createClient());
  const [hoveredWL, setHoveredWL] = useState<number | null>(null);
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [dbCollections, setDbCollections] = useState<AppCollection[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const all = await getAllFilms();
        setFilms(all);

        let ids: number[] = [];
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            try {
              const res = await fetch('/api/watchlist');
              const json = await res.json();
              if (json.watchlist && json.watchlist.length > 0) {
                ids = json.watchlist.map((w: any) => w.film_id);
              }
            } catch {}
          }
        } catch {}

        if (ids.length === 0) {
          try {
            const stored = JSON.parse(localStorage.getItem('arthouse_watchlist') || '[]');
            if (stored.length > 0) {
              ids = stored.map((f: any) => f.id).filter(Boolean);
            }
          } catch {}
        }

        setWatchlistFilmIds(ids);
      } catch {}
      setLoading(false);
    })();
  }, [supabase]);

  useEffect(() => {
    getCollections().then(cols => { if (cols) setDbCollections(cols); });
  }, []);

  const drillFilms = watchlistFilmIds.map(id => films.find(f => f.id === id)).filter((f): f is Film => !!f);
  const top3Hero = drillFilms.slice(0, 3);
  const watchlistCount = drillFilms.length;
  const gridCols = isMobile ? 'repeat(auto-fill, minmax(140px, 1fr))' : 'repeat(auto-fill, minmax(170px, 1fr))';

  const goToFilm = (film: Film) => router.push(`/film/${film.id}`);
  const goToCollection = (slug: string) => router.push(`/browse?collection=${encodeURIComponent(slug)}`);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#050505', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'rgba(237,230,214,0.2)', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </div>
    );
  }

  if (view === 'drill') {
    return (
      <div className="page-fade" style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', padding: `${isMobile ? 28 : 48}px ${pad}px 80px` }}>
        <button onClick={() => setView('hero')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, color: 'rgba(237,230,214,0.4)', letterSpacing: '0.06em', marginBottom: 16 }}>
          <ArrowLeft size={14} /> Back
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <div style={{ width: 4, height: 24, background: '#E8362F', flexShrink: 0 }} />
          <span style={{ fontSize: 10, letterSpacing: '0.22em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif" }}>Watchlist</span>
        </div>
        <h1 style={{ margin: '0 0 4px', fontSize: isMobile ? 32 : 42, fontWeight: 800, letterSpacing: '-0.02em', color: '#EDE6D6', lineHeight: 1, fontFamily: "'Syne', sans-serif" }}>My Watchlist</h1>
        <p style={{ margin: '0 0 32px', fontSize: 13, color: 'rgba(237,230,214,0.4)', fontFamily: "'Hanken Grotesk', sans-serif" }}>Your personal collection of films to watch</p>

        <section style={{ padding: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
            <div style={{ width: 4, height: 28, background: '#E8362F', flexShrink: 0 }} />
            <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>Films</span>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.3), transparent)' }} />
            <span style={{ fontSize: 10, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif", letterSpacing: '0.06em' }}>{drillFilms.length} film{drillFilms.length !== 1 ? 's' : ''}</span>
          </div>
          {drillFilms.length === 0 ? (
            <div style={{ padding: '80px 0', textAlign: 'center' }}>
              <div style={{ fontSize: 14, color: 'rgba(237,230,214,0.3)', fontFamily: "'Hanken Grotesk', sans-serif", letterSpacing: '0.04em' }}>Your watchlist is empty. Tap the + icon on any film to save it here.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: isMobile ? 12 : 16 }}>
              {drillFilms.map((f) => (
                <div key={f.id} role="link" tabIndex={0} onClick={() => goToFilm(f)} onKeyDown={(e) => e.key === 'Enter' && goToFilm(f)} onMouseEnter={() => setHoveredId(f.id)} onMouseLeave={() => setHoveredId(null)}
                  style={{ cursor: 'pointer', transition: 'transform 0.2s', transform: hoveredId === f.id ? 'translateY(-4px)' : 'translateY(0)' }}>
                  <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredId === f.id ? '1.5px solid rgba(45,95,232,0.6)' : '1px solid rgba(255,255,255,0.06)', boxShadow: hoveredId === f.id ? '0 8px 30px rgba(0,0,0,0.5)' : '0 2px 8px rgba(0,0,0,0.2)', transition: 'border 0.2s' }}>
                    <img src={f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s', transform: hoveredId === f.id ? 'scale(1.06)' : 'scale(1)' }} />
                  </div>
                  <div style={{ marginTop: 8, paddingLeft: 2 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: hoveredId === f.id ? '#E8362F' : '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif", lineHeight: 1.3 }}>{f.title}</div>
                    <div style={{ fontSize: 10, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif", marginTop: 2 }}>{f.year}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="page-fade" style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", padding: `${isMobile ? 28 : 48}px ${pad}px 80px` }}>
      <section style={{ marginBottom: 64 }}>
        <div role="button" tabIndex={0} onClick={() => setView('drill')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setView('drill'); }} style={{ display: 'flex', gap: 20, padding: isMobile ? 16 : 24, background: '#161616', border: '1px solid rgba(155,160,172,0.15)', cursor: 'pointer', transition: 'border 0.25s, transform 0.25s' }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(45,95,232,0.35)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(45,95,232,0.15)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
          <div onMouseEnter={() => setHoveredWL(0)} onMouseLeave={() => setHoveredWL(null)}
            style={{ flexShrink: 0, position: 'relative', width: isMobile ? 80 : 110, height: isMobile ? 120 : 165 }}>
            {(top3Hero.length > 0 ? top3Hero : drillFilms.slice(0, 3)).map((film, fi) => (
              <div key={fi} style={{
                position: 'absolute', bottom: hoveredWL !== null ? 6 + fi * 8 : 0,
                left: hoveredWL !== null ? (fi === 0 ? -8 : fi === 2 ? 24 : 6) : fi * 6,
                width: '100%', height: '100%',
                transform: hoveredWL !== null ? (fi === 0 ? 'rotate(-8deg)' : fi === 2 ? 'rotate(8deg)' : 'none') : (fi === 1 ? 'rotate(-4deg)' : fi === 2 ? 'rotate(3deg)' : 'none'),
                zIndex: 3 - fi, overflow: 'hidden', borderRadius: 1, border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 2px 8px rgba(0,0,0,0.3)', transition: 'transform 0.3s, left 0.3s, bottom 0.3s',
              }}>
                <img src={film.portrait} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </div>
            ))}
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: isMobile ? 13 : 16, fontWeight: 700, color: '#EDE6D6', fontFamily: "'Syne', sans-serif", letterSpacing: '-0.01em', marginBottom: 2 }}>My Watchlist</div>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.25)', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 8 }}>{watchlistCount} film{watchlistCount !== 1 ? 's' : ''} saved</div>
            <div style={{ fontSize: isMobile ? 11 : 12, color: 'rgba(237,230,214,0.45)', lineHeight: 1.5, fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300 }}>Your personal collection of films to watch — curated by you.</div>
            <div style={{ fontSize: 10, color: '#E8362F', marginTop: 8, fontWeight: 600 }}>{watchlistCount} film{watchlistCount !== 1 ? 's' : ''} →</div>
          </div>
        </div>
      </section>

      <section>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
          <div style={{ width: 4, height: 28, background: '#E8362F', flexShrink: 0 }} />
          <span style={{ fontSize: 11, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700 }}>Arthouse Collections</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: isMobile ? 16 : 24 }}>
          {dbCollections.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: '48px 0', textAlign: 'center' }}>
              <div style={{ fontSize: 14, color: 'rgba(237,230,214,0.3)', fontFamily: "'Hanken Grotesk', sans-serif", letterSpacing: '0.04em' }}>Collections coming soon.</div>
            </div>
          ) : dbCollections.map((col, ci) => (
            <div key={col.id} role="link" tabIndex={0} onClick={() => goToCollection(col.slug)} onKeyDown={(e) => e.key === 'Enter' && goToCollection(col.slug)} onMouseEnter={() => setHoveredCol(ci)} onMouseLeave={() => setHoveredCol(null)}
              style={{ display: 'flex', gap: 20, padding: isMobile ? 16 : 24, background: '#161616', border: hoveredCol === ci ? '1px solid rgba(45,95,232,0.3)' : '1px solid rgba(155,160,172,0.12)', cursor: 'pointer', transition: 'border 0.25s, transform 0.25s', transform: hoveredCol === ci ? 'translateY(-3px)' : 'none' }}>
              <div style={{ flexShrink: 0, position: 'relative', width: isMobile ? 80 : 110, height: isMobile ? 120 : 165 }}>
                {col.films.slice(0, 3).map((f, fi) => (
                  <div key={fi} style={{
                    position: 'absolute', bottom: hoveredCol === ci ? 6 + fi * 8 : 0,
                    left: hoveredCol === ci ? (fi === 0 ? -8 : fi === 2 ? 24 : 6) : fi * 6,
                    width: '100%', height: '100%',
                    transform: hoveredCol === ci ? (fi === 0 ? 'rotate(-8deg)' : fi === 2 ? 'rotate(8deg)' : 'none') : (fi === 1 ? 'rotate(-4deg)' : fi === 2 ? 'rotate(3deg)' : 'none'),
                    zIndex: 3 - fi, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 2px 8px rgba(0,0,0,0.3)', transition: 'transform 0.3s, left 0.3s, bottom 0.3s',
                  }}>
                    <img src={f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ))}
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontSize: isMobile ? 13 : 16, fontWeight: 700, color: hoveredCol === ci ? '#E8362F' : '#EDE6D6', fontFamily: "'Syne', sans-serif", transition: 'color 0.2s', marginBottom: 2 }}>{col.name}</div>
                <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.25)', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 8 }}>{col.sort_mode === 'ranked' ? 'Ranked' : 'Curated'}</div>
                <div style={{ fontSize: isMobile ? 11 : 12, color: 'rgba(237,230,214,0.45)', lineHeight: 1.5, fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300 }}>{col.description}</div>
                <div style={{ fontSize: 10, color: '#E8362F', marginTop: 8, fontWeight: 600 }}>→</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
