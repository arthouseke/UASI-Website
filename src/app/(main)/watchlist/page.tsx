'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useWindowWidth } from '@/lib/data';
import { getAllFilms } from '@/lib/films';
import { createClient } from '@/lib/supabase/client';
import type { Film } from '@/lib/allFilms';

interface Collection {
  title: string; subtitle: string; description: string;
  films: { portrait: string; title: string }[];
}

const SEED_TITLES = ['Parasite', 'The Lighthouse', 'Aftersun', 'La Haine', 'Interstellar', 'Pulp Fiction', 'The Godfather', 'Blade Runner 2049'];

const COLLECTIONS: Collection[] = [
  { title: 'French New Wave', subtitle: 'Cinema reborn', description: 'In the late 1950s and 60s, a generation of French filmmakers threw out the rulebook.', films: [{ portrait: '/assets/images/portraits/Breathless.webp', title: 'Breathless' }, { portrait: '/assets/images/portraits/The 400 Blows.webp', title: 'The 400 Blows' }, { portrait: '/assets/images/portraits/Cleo from 5 to 7.webp', title: 'Cleo from 5 to 7' }] },
  { title: 'Italian Neorealism', subtitle: 'The world after war', description: 'In the rubble of WWII, Italian filmmakers turned their cameras to the streets.', films: [{ portrait: '/assets/images/portraits/Bicycle Thieves.webp', title: 'Bicycle Thieves' }, { portrait: '/assets/images/portraits/Rome, Open City.webp', title: 'Rome, Open City' }, { portrait: '/assets/images/portraits/La Strada.webp', title: 'La Strada' }] },
  { title: 'Japanese New Wave', subtitle: 'Rebellion in every frame', description: 'Breaking from traditions, a new generation of Japanese directors exploded onto the scene.', films: [{ portrait: '/assets/images/portraits/Woman in the Dunes.webp', title: 'Woman in the Dunes' }, { portrait: '/assets/images/portraits/Hiroshima mon amour.webp', title: 'Hiroshima mon amour' }, { portrait: '/assets/images/portraits/Onibaba.webp', title: 'Onibaba' }] },
  { title: 'Sci-Fi Visions', subtitle: 'Futures that feel real', description: 'Science fiction at its finest — about what it means to be human when the world transforms.', films: [{ portrait: '/assets/images/portraits/Arrival.webp', title: 'Arrival' }, { portrait: '/assets/images/portraits/Blade Runner 2049.webp', title: 'Blade Runner 2049' }, { portrait: '/assets/images/portraits/Interstellar.webp', title: 'Interstellar' }] },
  { title: 'Crime & Punishment', subtitle: 'Justice is never clean', description: 'From detectives obsessing over clues to criminals haunted by their actions.', films: [{ portrait: '/assets/images/portraits/Se7en.webp', title: 'Se7en' }, { portrait: '/assets/images/portraits/Oldboy.webp', title: 'Oldboy' }, { portrait: '/assets/images/portraits/Heat.webp', title: 'Heat' }] },
  { title: 'Modern Masterpieces', subtitle: 'The best of recent years', description: 'Films that have redefined what cinema can do in the 21st century.', films: [{ portrait: '/assets/images/portraits/Parasite.webp', title: 'Parasite' }, { portrait: '/assets/images/portraits/Everything Everywhere All at Once.webp', title: 'Everything Everywhere All at Once' }, { portrait: '/assets/images/portraits/The Lighthouse.webp', title: 'The Lighthouse' }] },
  { title: 'Neon-Noir', subtitle: 'The city after dark', description: 'Neon-lit underworlds — cyberpunk, noir, and the shadows between.', films: [{ portrait: '/assets/images/portraits/Blade Runner 2049.webp', title: 'Blade Runner 2049' }, { portrait: '/assets/images/portraits/Drive.webp', title: 'Drive' }, { portrait: '/assets/images/portraits/The Batman.webp', title: 'The Batman' }] },
  { title: 'Psychological Horror', subtitle: 'Fear in the mind', description: 'Horror that lives in the mind — dread, paranoia, and psychological collapse.', films: [{ portrait: '/assets/images/portraits/The Shining.webp', title: 'The Shining' }, { portrait: '/assets/images/portraits/Black Swan.webp', title: 'Black Swan' }, { portrait: '/assets/images/portraits/Get Out.webp', title: 'Get Out' }] },
];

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

        if (ids.length === 0) {
          const seeded = SEED_TITLES.map(t => all.find(f => f.title.toLowerCase() === t.toLowerCase())).filter((f): f is Film => !!f);
          if (seeded.length > 0) {
            ids = seeded.map(f => f.id);
            try { localStorage.setItem('arthouse_watchlist', JSON.stringify(seeded)); } catch {}
          }
        }

        setWatchlistFilmIds(ids);
      } catch {}
      setLoading(false);
    })();
  }, [supabase]);

  const drillFilms = watchlistFilmIds.map(id => films.find(f => f.id === id)).filter((f): f is Film => !!f);
  const top3Hero = drillFilms.slice(0, 3);
  const watchlistCount = drillFilms.length;
  const gridCols = isMobile ? 'repeat(auto-fill, minmax(140px, 1fr))' : 'repeat(auto-fill, minmax(170px, 1fr))';

  const goToFilm = (film: Film) => router.push(`/film/${film.id}`);
  const goToCollection = (name: string) => router.push(`/browse?collection=${encodeURIComponent(name)}`);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'rgba(244,239,231,0.2)', fontFamily: "'Inter', sans-serif", fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </div>
    );
  }

  if (view === 'drill') {
    return (
      <div className="page-fade" style={{ minHeight: '100vh', background: '#111111', color: '#F4EFE7', padding: `${isMobile ? 28 : 48}px ${pad}px 80px` }}>
        <button onClick={() => setView('hero')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: "'Inter', sans-serif", fontSize: 11, color: 'rgba(244,239,231,0.4)', letterSpacing: '0.06em', marginBottom: 16 }}>
          <ArrowLeft size={14} /> Back
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <div style={{ width: 4, height: 24, background: '#6d001a', flexShrink: 0 }} />
          <span style={{ fontSize: 10, letterSpacing: '0.22em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Inter', sans-serif" }}>Watchlist</span>
        </div>
        <h1 style={{ margin: '0 0 4px', fontSize: isMobile ? 32 : 42, fontWeight: 800, letterSpacing: '-0.02em', color: '#F4EFE7', lineHeight: 1, fontFamily: "'Syne', sans-serif" }}>My Watchlist</h1>
        <p style={{ margin: '0 0 32px', fontSize: 13, color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif" }}>Your personal collection of films to watch</p>

        <section style={{ padding: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
            <div style={{ width: 4, height: 28, background: '#6d001a', flexShrink: 0 }} />
            <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>Films</span>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(109,0,26,0.3), transparent)' }} />
            <span style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", letterSpacing: '0.06em' }}>{drillFilms.length} film{drillFilms.length !== 1 ? 's' : ''}</span>
          </div>
          {drillFilms.length === 0 ? (
            <div style={{ padding: '80px 0', textAlign: 'center' }}>
              <div style={{ fontSize: 14, color: 'rgba(244,239,231,0.3)', fontFamily: "'Inter', sans-serif", letterSpacing: '0.04em' }}>Your watchlist is empty. Tap the + icon on any film to save it here.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: isMobile ? 12 : 16 }}>
              {drillFilms.map((f) => (
                <div key={f.id} onClick={() => goToFilm(f)} onMouseEnter={() => setHoveredId(f.id)} onMouseLeave={() => setHoveredId(null)}
                  style={{ cursor: 'pointer', transition: 'transform 0.2s', transform: hoveredId === f.id ? 'translateY(-4px)' : 'translateY(0)' }}>
                  <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredId === f.id ? '1.5px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)', boxShadow: hoveredId === f.id ? '0 8px 30px rgba(0,0,0,0.5)' : '0 2px 8px rgba(0,0,0,0.2)', transition: 'border 0.2s' }}>
                    <img src={f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s', transform: hoveredId === f.id ? 'scale(1.06)' : 'scale(1)' }} />
                  </div>
                  <div style={{ marginTop: 8, paddingLeft: 2 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: hoveredId === f.id ? '#6d001a' : '#C0C0C0', fontFamily: "'Inter', sans-serif", lineHeight: 1.3 }}>{f.title}</div>
                    <div style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>{f.year}</div>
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
    <div className="page-fade" style={{ minHeight: '100vh', background: '#111111', color: '#F4EFE7', fontFamily: "'Inter', sans-serif", padding: `${isMobile ? 28 : 48}px ${pad}px 80px` }}>
      <section style={{ marginBottom: 64 }}>
        <div onClick={() => setView('drill')} style={{ display: 'flex', gap: 20, padding: isMobile ? 16 : 24, background: '#161616', border: '1px solid rgba(109,0,26,0.1)', cursor: 'pointer', transition: 'border 0.25s, transform 0.25s' }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(109,0,26,0.3)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(109,0,26,0.1)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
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
            <div style={{ fontSize: isMobile ? 13 : 16, fontWeight: 700, color: '#E0E0E0', fontFamily: "'Syne', sans-serif", letterSpacing: '-0.01em', marginBottom: 2 }}>My Watchlist</div>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>{watchlistCount} film{watchlistCount !== 1 ? 's' : ''} saved</div>
            <div style={{ fontSize: isMobile ? 11 : 12, color: 'rgba(244,239,231,0.45)', lineHeight: 1.5, fontFamily: "'Inter', sans-serif", fontWeight: 300 }}>Your personal collection of films to watch — curated by you.</div>
            <div style={{ fontSize: 10, color: '#6d001a', marginTop: 8, fontWeight: 600 }}>{watchlistCount} film{watchlistCount !== 1 ? 's' : ''} →</div>
          </div>
        </div>
      </section>

      <section>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
          <div style={{ width: 4, height: 28, background: '#6d001a', flexShrink: 0 }} />
          <span style={{ fontSize: 11, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700 }}>Arthouse Collections</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: isMobile ? 16 : 24 }}>
          {COLLECTIONS.map((col, ci) => (
            <div key={ci} onClick={() => goToCollection(col.title)} onMouseEnter={() => setHoveredCol(ci)} onMouseLeave={() => setHoveredCol(null)}
              style={{ display: 'flex', gap: 20, padding: isMobile ? 16 : 24, background: '#161616', border: hoveredCol === ci ? '1px solid rgba(109,0,26,0.25)' : '1px solid rgba(109,0,26,0.06)', cursor: 'pointer', transition: 'border 0.25s, transform 0.25s', transform: hoveredCol === ci ? 'translateY(-3px)' : 'none' }}>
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
                <div style={{ fontSize: isMobile ? 13 : 16, fontWeight: 700, color: hoveredCol === ci ? '#6d001a' : '#E0E0E0', fontFamily: "'Syne', sans-serif", transition: 'color 0.2s', marginBottom: 2 }}>{col.title}</div>
                <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>{col.subtitle}</div>
                <div style={{ fontSize: isMobile ? 11 : 12, color: 'rgba(244,239,231,0.45)', lineHeight: 1.5, fontFamily: "'Inter', sans-serif", fontWeight: 300 }}>{col.description}</div>
                <div style={{ fontSize: 10, color: '#6d001a', marginTop: 8, fontWeight: 600 }}>→</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
