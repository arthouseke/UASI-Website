'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Play, ChevronLeft, ChevronRight, Plus, Check, X } from 'lucide-react';
import { useWindowWidth } from '@/lib/data';
import { getAllFilms, getCollections } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import type { AppCollection } from '@/lib/films';
import { createClient } from '@/lib/supabase/client';

function SectionHeader({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
      <div style={{ width: 4, height: 28, background: '#6d001a', flexShrink: 0 }} />
      <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(109,0,26,0.3), transparent)' }} />
    </div>
  );
}

function GhostText({ el }: { el: string }) {
  return (
    <div style={{ position: 'absolute', top: -30, right: 20, fontSize: 80, fontFamily: "'Syne', sans-serif", fontWeight: 900, letterSpacing: '0.15em', color: 'rgba(109,0,26,0.06)', pointerEvents: 'none', userSelect: 'none', lineHeight: 1 }}>
      {el}
    </div>
  );
}

function matchTitle(item: SourceItem, titles: string[]): boolean {
  const t = item.title.toLowerCase();
  return titles.some(title => t === title.toLowerCase() || t.startsWith(title.toLowerCase()) || title.toLowerCase().startsWith(t));
}

interface SourceItem { id: number; url: string; title: string; year: string; genre: string; tagline: string; runtime?: number; trailerUrl?: string; }

export default function DashboardPage() {
  const router = useRouter();
  const w = useWindowWidth();
  const isMobile = w < 768;

  const [films, setFilms] = useState<Film[]>([]);
  const [loading, setLoading] = useState(true);
  const [configSlides, setConfigSlides] = useState<any[] | null>(null);
  const [featuredArticle, setFeaturedArticle] = useState<any | null>(null);
  const [dbCollections, setDbCollections] = useState<AppCollection[]>([]);
  const [collectionsLoaded, setCollectionsLoaded] = useState(false);

  useEffect(() => {
    getAllFilms().then(all => {
      setFilms(all);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    getCollections().then(cols => {
      setDbCollections(cols || []);
      setCollectionsLoaded(true);
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data } = await (supabase.from('articles') as any)
          .select('title, body, author, issue, read_time, featured')
          .eq('published', true)
          .order('featured', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(1);
        if (data && data.length > 0) setFeaturedArticle(data[0]);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data } = await (supabase.from('hero_config') as any).select('*').order('slide_index').limit(3);
        setConfigSlides(data && data.length > 0 ? data : null);
      } catch {
        setConfigSlides(null);
      }
    })();
  }, []);

  const sourceItems = useMemo((): SourceItem[] =>
    films.map(f => ({ id: f.id, url: f.portrait, title: f.title, year: f.year, genre: f.genres[0] || '', tagline: f.tagline || '', runtime: f.runtime, trailerUrl: f.trailerUrl })),
  [films]);

  const originals = useMemo(() => sourceItems.filter(item =>
    matchTitle(item, ['Interstellar', 'Aftersun', 'The Lighthouse', 'Parasite', 'La Haine', 'City of God'])
  ), [sourceItems]);

  const PARASITE_FILMS = useMemo(() => sourceItems.filter(f =>
    matchTitle(f, ['Snowpiercer', 'The Departed', 'No Country for Old Men', 'Pulp Fiction', 'The Godfather'])
  ), [sourceItems]);

  const PARASITE_THEMES = useMemo(() => [
    { title: 'Class Satire', description: 'Dark humor, social commentary, and the politics of inequality', films: sourceItems.filter(f => matchTitle(f, ['Snowpiercer', 'The Godfather'])) },
    { title: 'Twisted Families', description: 'Dysfunctional dynamics, secrets, and domestic tension', films: sourceItems.filter(f => matchTitle(f, ['The Departed', 'No Country for Old Men'])) },
    { title: 'Dark Comedy', description: 'Crime, violence, and laughter in the same breath', films: sourceItems.filter(f => matchTitle(f, ['Pulp Fiction'])) },
  ], [sourceItems]);

  const NEXT_WATCH = useMemo(() => sourceItems.filter(f =>
    matchTitle(f, ['Parasite', 'The Lighthouse', 'Aftersun', 'La Haine', 'Interstellar',
     'There Will Be Blood', 'Pulp Fiction', 'Goodfellas', 'Blade Runner',
     'The Godfather', 'Taxi Driver', 'The Shining'])
  ), [sourceItems]);

  const JUST_ARRIVED = useMemo(() => sourceItems.slice(-12).reverse(), [sourceItems]);

  const DIRECTOR = useMemo(() => ({
    name: 'Christopher Nolan',
    bio: 'British-American filmmaker known for structurally complex, emotionally resonant cinema that balances commercial ambition with artistic integrity. His films have grossed over $5 billion worldwide, earning 11 Academy Awards.',
    films: sourceItems.filter(f =>
      matchTitle(f, ['Following', 'Memento', 'Insomnia', 'Batman Begins', 'The Prestige',
       'The Dark Knight', 'Inception', 'The Dark Knight Rises', 'Interstellar',
       'Dunkirk', 'Tenet', 'Oppenheimer'])
    ),
  }), [sourceItems]);

  const SCREENING_ROOM = useMemo(() => {
    const film = sourceItems.find(f => f.title === 'Aftersun') || sourceItems[0] || { id: 0, url: '', title: '', year: '', genre: '' };
    return {
      film,
      curatorNote: 'A film that stays with you long after the credits roll. A quiet meditation on memory, grief, and the spaces between what we say and what we feel. Charlotte Wells arrives fully formed with one of the most assured debuts in recent memory.',
      curator: 'Arthouse Editorial',
      companions: sourceItems.filter(f => matchTitle(f, ['Past Lives', 'Roma', 'The Holdovers'])),
    };
  }, [sourceItems]);

  const FIRST_DRAFT_TEASER = useMemo(() => {
    if (!featuredArticle) return null;
    return {
      title: featuredArticle.title,
      excerpt: (featuredArticle.body || []).join(' ')?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()?.slice(0, 220) || '',
      date: featuredArticle.issue ? `Issue ${featuredArticle.issue}` : 'Latest',
      author: featuredArticle.author || 'Arthouse Editorial',
    };
  }, [featuredArticle]);

  const TONIGHT_PICK = useMemo(() => sourceItems.find(f => f.title === 'La Haine') || sourceItems[0] || { id: 0, url: '', title: '', year: '', genre: '' }, [sourceItems]);

  const HERO_SLIDES = useMemo(() => {
    if (configSlides && configSlides.length > 0) {
      return configSlides.filter((s: any) => s.active !== false).map((s: any) => {
        const f = films.find(x => x.id === s.film_id);
        if (!f) return null;
        return {
          id: f.id,
          label: s.label || 'Featured Film',
          title: f.title,
          image: f.hero || f.portrait || '',
          year: f.year,
          genre: f.genres?.[0] || '',
          tagline: f.tagline || undefined,
          curator: s.note_author || 'Arthouse Editorial',
          note_mode: (['curator', 'tagline', 'essay'] as const).includes(s.note_mode) ? s.note_mode : 'curator',
          essay_article_id: s.essay_article_id || null,
          note: s.curator_note || undefined,
          subtitle: s.subtitle || undefined,
          tags: s.tags || [],
          companions: (s.companion_film_ids || []).map((id: number) => sourceItems.find(x => x.id === id)).filter(Boolean) as SourceItem[],
        };
      }).filter(Boolean) as any[];
    }
    return [
      { id: SCREENING_ROOM.film.id, label: "This Week's Selection", title: SCREENING_ROOM.film.title, image: '/assets/images/hero/Aftersun.webp', year: SCREENING_ROOM.film.year, genre: SCREENING_ROOM.film.genre, curator: SCREENING_ROOM.curator, note: SCREENING_ROOM.curatorNote, companions: SCREENING_ROOM.companions },
      { id: sourceItems.find(f => f.title === 'Spider-Man: Into the Spider-Verse')?.id, label: 'Featured Film', title: 'Spider-Man: Into the Spider-Verse', image: '/assets/images/hero/Spider-Man Into The Spiderverse.webp', year: '2018', genre: 'Animation' },
      { id: TONIGHT_PICK.id, label: 'Chosen for You', title: TONIGHT_PICK.title, image: '/assets/images/hero/La Haine.webp', year: TONIGHT_PICK.year, genre: TONIGHT_PICK.genre, tags: ['Cult Classic', 'Black & White', 'César Award'] },
    ];
  }, [configSlides, films, SCREENING_ROOM, TONIGHT_PICK, sourceItems]);

  const [watchlist, setWatchlist] = useState<any[]>(() => {
    try { return JSON.parse(localStorage.getItem('arthouse_watchlist') || '[]'); } catch { return []; }
  });
  const toggleWatchlist = async (film: any) => {
    const inList = watchlist.some(f => f.id === film.id);
    if (inList) {
      setWatchlist((prev: any[]) => { const n = prev.filter(f => f.id !== film.id); localStorage.setItem('arthouse_watchlist', JSON.stringify(n)); return n; });
    } else {
      setWatchlist((prev: any[]) => { const n = [...prev, film]; localStorage.setItem('arthouse_watchlist', JSON.stringify(n)); return n; });
    }
    try {
      const { data: { user } } = await createClient().auth.getUser();
      if (user) {
        await fetch('/api/watchlist', {
          method: inList ? 'DELETE' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ film_id: film.id }),
        });
      }
    } catch {}
  };

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredOriginalsId, setHoveredOriginalsId] = useState<number | null>(null);
  const [trailerModalUrl, setTrailerModalUrl] = useState<string | null>(null);
  const [heroSlide, setHeroSlide] = useState(0);
  const [heroHovering, setHeroHovering] = useState(false);

  useEffect(() => {
    if (heroHovering) return;
    const id = setInterval(() => setHeroSlide(prev => (prev + 1) % Math.max(1, HERO_SLIDES.length)), 7000);
    return () => clearInterval(id);
  }, [heroHovering, HERO_SLIDES.length]);

  const continueRef = useRef<HTMLDivElement>(null);
  const justArrivedRef = useRef<HTMLDivElement>(null);
  const [activeParasiteTheme, setActiveParasiteTheme] = useState('');
  const collectionsRef = useRef<HTMLDivElement>(null);
  const [collectionsHover, setCollectionsHover] = useState(false);

  useEffect(() => {
    const el = collectionsRef.current;
    if (!el || collectionsHover) return;
    const id = setInterval(() => {
      const half = el.scrollWidth / 2;
      if (el.scrollLeft >= half) el.scrollLeft -= half;
      el.scrollLeft += 1;
    }, 25);
    return () => clearInterval(id);
  }, [collectionsHover]);

  const [revealedSections, setRevealedSections] = useState<Record<string, boolean>>({});
  const revealRef = useRef<Record<string, HTMLElement | null>>({});
  useEffect(() => {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const key = entry.target.getAttribute('data-section');
          if (key) { setRevealedSections(prev => ({ ...prev, [key]: true })); obs.unobserve(entry.target); }
        }
      });
    }, { threshold: 0.12 });
    Object.entries(revealRef.current).forEach(([, el]) => { if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setRevealedSections(prev => {
        const all = ['originals', 'collections', 'director', 'firstdraft'];
        return all.reduce((acc, k) => ({ ...acc, [k]: prev[k] || true }), prev);
      });
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  const sectionStyle = (key: string, delay = 0) => ({
    opacity: revealedSections[key] || isMobile ? 1 : 0,
    transform: revealedSections[key] || isMobile ? 'translateY(0)' : 'translateY(30px)',
    transition: `opacity 0.7s ease, transform 0.7s ease`,
    transitionDelay: revealedSections[key] ? `${delay}s` : '0s',
  });

  const goToFilm = (film: any) => { const id = film.id; if (id) router.push(`/film/${id}`); };
  const watchHeroSlide = (slide: number) => {
    const cur = HERO_SLIDES[slide];
    if (cur?.id) router.push(`/watch/${cur.id}`);
  };

  if (loading) {
    return (
      <main style={{ background: '#111111', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'rgba(244,239,231,0.2)', fontFamily: "'Inter', sans-serif", fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </main>
    );
  }

  return (
    <main style={{ background: '#111111', minHeight: '100vh' }}>
      {/* Hero */}
      <section style={{ position: 'relative', height: '100vh', minHeight: 680, overflow: 'hidden', background: '#111111' }}
        onMouseEnter={() => setHeroHovering(true)} onMouseLeave={() => setHeroHovering(false)}>
        <img src={HERO_SLIDES[heroSlide].image} alt={HERO_SLIDES[heroSlide].title}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.45) saturate(0.85)', transition: 'opacity 0.6s ease' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(110deg, rgba(17,17,17,0.7) 0%, rgba(17,17,17,0.2) 50%, transparent 70%)' }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '60%', background: 'linear-gradient(to top, #111111 0%, transparent 100%)' }} />
        <button onClick={() => setHeroSlide(p => (p - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
          style={{ position: 'absolute', left: isMobile ? 8 : 16, top: '50%', transform: 'translateY(-50%)', zIndex: 10, cursor: 'pointer', background: 'none', border: 'none', padding: 0 }}>
          <ChevronLeft size={18} color="#F4EFE7" />
        </button>
        <button onClick={() => setHeroSlide(p => (p + 1) % HERO_SLIDES.length)}
          style={{ position: 'absolute', right: isMobile ? 8 : 16, top: '50%', transform: 'translateY(-50%)', zIndex: 10, cursor: 'pointer', background: 'none', border: 'none', padding: 0 }}>
          <ChevronRight size={18} color="#F4EFE7" />
        </button>
        <div style={{ position: 'absolute', bottom: isMobile ? 72 : 96, left: isMobile ? 24 : 64, maxWidth: 560, zIndex: 5 }}>
          <div style={{ fontSize: 10, letterSpacing: '0.22em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif", marginBottom: 10 }}>{HERO_SLIDES[heroSlide].label}</div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 36 : 56, lineHeight: 0.92, letterSpacing: '-0.03em', color: '#F4EFE7', margin: '0 0 12px' }}>{HERO_SLIDES[heroSlide].title}</h2>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 20 }}>
            <span style={{ fontSize: 11, color: 'rgba(244,239,231,0.45)', letterSpacing: '0.06em' }}>{HERO_SLIDES[heroSlide].year}</span>
            <div style={{ width: 16, height: 1, background: '#6d001a' }} />
            <span style={{ fontSize: 11, color: 'rgba(244,239,231,0.45)', letterSpacing: '0.06em' }}>{HERO_SLIDES[heroSlide].genre}</span>
          </div>
          {HERO_SLIDES[heroSlide]?.note_mode === 'tagline' ? (
            HERO_SLIDES[heroSlide]?.tagline && (
              <p style={{ fontFamily: "'Inter', sans-serif", fontWeight: 300, fontSize: isMobile ? 13 : 15, lineHeight: 1.6, color: 'rgba(244,239,231,0.6)', margin: '0 0 16px', fontStyle: 'italic', maxWidth: 480 }}>"{HERO_SLIDES[heroSlide].tagline}"</p>
            )
          ) : (
            HERO_SLIDES[heroSlide]?.note && (
              <>
                <p style={{ fontFamily: "'Inter', sans-serif", fontWeight: 300, fontSize: isMobile ? 13 : 15, lineHeight: 1.6, color: 'rgba(244,239,231,0.6)', margin: '0 0 8px', fontStyle: 'italic', maxWidth: 480 }}>"{HERO_SLIDES[heroSlide].note}"</p>
                <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.3)', fontFamily: "'Inter', sans-serif", marginBottom: 16 }}>— {HERO_SLIDES[heroSlide].curator}</div>
              </>
            )
          )}
          {HERO_SLIDES[heroSlide]?.tags?.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {HERO_SLIDES[heroSlide].tags.map((t: string, i: number) => (
                <span key={i} style={{ padding: '4px 12px', background: 'rgba(109,0,26,0.12)', fontSize: 10, color: '#6d001a', fontFamily: "'Inter', sans-serif", letterSpacing: '0.06em' }}>{t}</span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button onClick={() => watchHeroSlide(heroSlide)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#6d001a', border: '1px solid #6d001a', padding: '10px 24px', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: '#F4EFE7', textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
              <Play size={11} fill="#F4EFE7" color="#F4EFE7" /> Watch Now
            </button>
            {HERO_SLIDES[heroSlide]?.note_mode === 'essay' && HERO_SLIDES[heroSlide]?.essay_article_id && (
              <button onClick={() => router.push(`/first-draft?article=${HERO_SLIDES[heroSlide].essay_article_id}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid rgba(244,239,231,0.5)', padding: '10px 24px', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: '#F4EFE7', textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                Read Essay
              </button>
            )}
            {HERO_SLIDES[heroSlide]?.companions?.length > 0 && (
              <div style={{ display: 'flex', gap: 8, marginLeft: 8 }}>
                {HERO_SLIDES[heroSlide].companions.map((f: any, i: number) => (
                  <div key={i} onClick={() => goToFilm(f)} style={{ flexShrink: 0, width: 48, cursor: 'pointer' }}>
                    <div style={{ width: 48, height: 72, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)' }}>
                      <img src={f.url} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div style={{ position: 'absolute', bottom: 28, left: '50%', transform: 'translateX(-50%)', zIndex: 10, display: 'flex', gap: 12 }}>
          {HERO_SLIDES.map((_, i) => (
            <button key={i} onClick={() => setHeroSlide(i)}
              style={{ width: i === heroSlide ? 36 : 10, height: 10, background: i === heroSlide ? '#6d001a' : 'rgba(244,239,231,0.2)', border: 'none', cursor: 'pointer', transition: 'all 0.3s ease', borderRadius: 0 }} />
          ))}
        </div>
      </section>

      {/* Continue the Story */}
      <section style={{ padding: isMobile ? '56px 24px' : '80px 64px' }}>
        <SectionHeader label="Continue the Story" />
        <div style={{ position: 'relative' }}>
          {!isMobile && (
            <button onClick={() => continueRef.current?.scrollBy({ left: -194, behavior: 'smooth' })}
              style={{ position: 'absolute', left: 4, top: 'calc(50% - 30px)', zIndex: 5, width: 36, height: 36, background: 'rgba(17,17,17,0.65)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#F4EFE7' }}>
              <ChevronLeft size={18} />
            </button>
          )}
          <div ref={continueRef} style={{ display: 'flex', gap: 24, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
            {NEXT_WATCH.map((film) => (
              <div key={film.id} onClick={() => goToFilm(film)} style={{ flexShrink: 0, width: isMobile ? 140 : 170, cursor: 'pointer', transition: 'transform 0.25s ease' }}
                onMouseEnter={() => setHoveredIdx(film.id)} onMouseLeave={() => setHoveredIdx(null)}>
                <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredIdx === film.id ? '1.5px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)', transition: 'border 0.25s', boxShadow: hoveredIdx === film.id ? '0 8px 30px rgba(0,0,0,0.5)' : '0 2px 8px rgba(0,0,0,0.2)' }}>
                  <img src={film.url} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: hoveredIdx === film.id ? 'scale(1.06)' : 'scale(1)' }} />
                </div>
                <div style={{ marginTop: 8, paddingLeft: 2 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: hoveredIdx === film.id ? '#6d001a' : '#C0C0C0', fontFamily: "'Inter', sans-serif", transition: 'color 0.2s' }}>{film.title}</div>
                  <div style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>{film.year} · {film.genre}</div>
                </div>
              </div>
            ))}
          </div>
          {!isMobile && (
            <button onClick={() => continueRef.current?.scrollBy({ left: 194, behavior: 'smooth' })}
              style={{ position: 'absolute', right: 4, top: 'calc(50% - 30px)', zIndex: 5, width: 36, height: 36, background: 'rgba(17,17,17,0.65)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#F4EFE7' }}>
              <ChevronRight size={18} />
            </button>
          )}
        </div>
      </section>

      {PARASITE_FILMS.length > 0 && (
      <>
      {/* Because You Connected With Parasite */}
      <section style={{ padding: isMobile ? '0 24px 56px' : '0 64px 64px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
          <div style={{ width: 4, height: 28, background: '#6d001a', flexShrink: 0 }} />
          <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>Because You Connected With Parasite...</span>
          <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(109,0,26,0.3), transparent)' }} />
        </div>
        {isMobile ? (
          <>
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none', marginBottom: 24 }}>
              {PARASITE_THEMES.map((theme) => {
                const isActive = activeParasiteTheme === theme.title;
                return (
                  <button key={theme.title} onClick={() => setActiveParasiteTheme(theme.title)} style={{
                    flexShrink: 0, padding: '12px 20px', background: isActive ? '#6d001a' : 'rgba(255,255,255,0.04)', border: isActive ? '1px solid #6d001a' : '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s'
                  }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: isActive ? '#F4EFE7' : '#C0C0C0', fontFamily: "'Inter', sans-serif", marginBottom: 2 }}>{theme.title}</div>
                    <div style={{ fontSize: 10, color: isActive ? 'rgba(244,239,231,0.7)' : '#777', fontFamily: "'Inter', sans-serif" }}>{theme.description}</div>
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 24, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
              {PARASITE_THEMES.find(t => t.title === activeParasiteTheme)?.films.map((film) => (
                <div key={film.id} onClick={() => goToFilm(film)} style={{ flexShrink: 0, width: 140, cursor: 'pointer', transition: 'transform 0.25s ease' }}
                  onMouseEnter={() => setHoveredIdx(film.id)} onMouseLeave={() => setHoveredIdx(null)}>
                  <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', position: 'relative', border: hoveredIdx === film.id ? '1.5px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)', transition: 'border 0.25s' }}>
                    <img src={film.url} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: hoveredIdx === film.id ? 'scale(1.06)' : 'scale(1)' }} />
                    <button onClick={(e) => { e.stopPropagation(); toggleWatchlist(film); }}
                      style={{ position: 'absolute', top: 6, right: 6, width: 28, height: 28, background: watchlist.some(f => f.id === film.id) ? '#6d001a' : 'rgba(0,0,0,0.6)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {watchlist.some(f => f.id === film.id) ? <Check size={13} color="#F4EFE7" /> : <Plus size={13} color="#F4EFE7" />}
                    </button>
                  </div>
                  <div style={{ marginTop: 8, paddingLeft: 2 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: hoveredIdx === film.id ? '#6d001a' : '#C0C0C0', fontFamily: "'Inter', sans-serif" }}>{film.title}</div>
                    <div style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>{film.year} · {film.genre}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 48, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 220 }}>
              {PARASITE_THEMES.map((theme) => {
                const isActive = activeParasiteTheme === theme.title;
                return (
                  <button key={theme.title} onClick={() => setActiveParasiteTheme(theme.title)} style={{
                    display: 'flex', flexDirection: 'column', gap: 4, padding: '16px 20px', background: 'transparent', border: 'none', borderLeft: isActive ? '3px solid #6d001a' : '3px solid transparent', cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s'
                  }}>
                    <div style={{ fontSize: 14, fontWeight: isActive ? 700 : 400, color: isActive ? '#F4EFE7' : 'rgba(244,239,231,0.5)', fontFamily: "'Inter', sans-serif" }}>{theme.title}</div>
                    <div style={{ fontSize: 11, color: isActive ? 'rgba(244,239,231,0.5)' : 'rgba(244,239,231,0.25)', fontFamily: "'Inter', sans-serif" }}>{theme.description}</div>
                  </button>
                );
              })}
            </div>
            <div>
              <div style={{ fontSize: 9, letterSpacing: '0.18em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Inter', sans-serif", marginBottom: 16 }}>{activeParasiteTheme}</div>
              <div style={{ display: 'flex', gap: 24, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
                {PARASITE_THEMES.find(t => t.title === activeParasiteTheme)?.films.map((film) => (
                  <div key={film.id} onClick={() => goToFilm(film)} style={{ flexShrink: 0, width: 170, cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredIdx(film.id)} onMouseLeave={() => setHoveredIdx(null)}>
                    <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', position: 'relative', border: hoveredIdx === film.id ? '1.5px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)' }}>
                      <img src={film.url} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: hoveredIdx === film.id ? 'scale(1.06)' : 'scale(1)' }} />
                      <button onClick={(e) => { e.stopPropagation(); toggleWatchlist(film); }}
                        style={{ position: 'absolute', top: 6, right: 6, width: 28, height: 28, background: watchlist.some(f => f.id === film.id) ? '#6d001a' : 'rgba(0,0,0,0.6)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {watchlist.some(f => f.id === film.id) ? <Check size={13} color="#F4EFE7" /> : <Plus size={13} color="#F4EFE7" />}
                      </button>
                    </div>
                    <div style={{ marginTop: 8, paddingLeft: 2 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: hoveredIdx === film.id ? '#6d001a' : '#C0C0C0', fontFamily: "'Inter', sans-serif" }}>{film.title}</div>
                      <div style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>{film.year} · {film.genre}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
      </>
      )}

      {/* Just Arrived */}
      <section style={{ padding: isMobile ? '0 24px 56px' : '0 64px 64px' }}>
        <SectionHeader label="Just Arrived" />
        <div style={{ position: 'relative' }}>
          {!isMobile && (
            <button onClick={() => justArrivedRef.current?.scrollBy({ left: -194, behavior: 'smooth' })}
              style={{ position: 'absolute', left: 4, top: 'calc(50% - 30px)', zIndex: 5, width: 36, height: 36, background: 'rgba(17,17,17,0.65)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#F4EFE7' }}>
              <ChevronLeft size={18} />
            </button>
          )}
          <div ref={justArrivedRef} style={{ display: 'flex', gap: 24, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
            {JUST_ARRIVED.map((film, i) => (
              <div key={film.id} onClick={() => goToFilm(film)} style={{ flexShrink: 0, width: isMobile ? 140 : 170, cursor: 'pointer', position: 'relative' }}
                onMouseEnter={() => setHoveredIdx(film.id)} onMouseLeave={() => setHoveredIdx(null)}>
                <div style={{ position: 'absolute', top: 4, left: 4, zIndex: 2, padding: '2px 8px', background: '#6d001a', fontSize: 8, fontWeight: 700, letterSpacing: '0.1em', color: '#F4EFE7', fontFamily: "'Inter', sans-serif", animation: i < 3 ? 'pulse-glow 2.5s ease-in-out infinite' : 'none' }}>NEW</div>
                <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredIdx === film.id ? '1.5px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)', transition: 'border 0.25s' }}>
                  <img src={film.url} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: hoveredIdx === film.id ? 'scale(1.06)' : 'scale(1)' }} />
                </div>
                <div style={{ marginTop: 8, paddingLeft: 2 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: hoveredIdx === film.id ? '#6d001a' : '#C0C0C0', fontFamily: "'Inter', sans-serif" }}>{film.title}</div>
                  <div style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>{film.year} · {film.genre}</div>
                </div>
              </div>
            ))}
          </div>
          {!isMobile && (
            <button onClick={() => justArrivedRef.current?.scrollBy({ left: 194, behavior: 'smooth' })}
              style={{ position: 'absolute', right: 4, top: 'calc(50% - 30px)', zIndex: 5, width: 36, height: 36, background: 'rgba(17,17,17,0.65)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#F4EFE7' }}>
              <ChevronRight size={18} />
            </button>
          )}
        </div>
      </section>



      {/* Arthouse Originals */}
      <section ref={(el) => { revealRef.current['originals'] = el; }} data-section="originals" style={{ padding: isMobile ? '40px 24px' : '56px 48px', background: 'linear-gradient(to bottom, #111111 0%, #0d0d0d 100%)', position: 'relative', overflow: 'hidden' }}>
        <GhostText el="ORIGINALS" />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <SectionHeader label="Arthouse Originals" />
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)', gap: isMobile ? 12 : 14, ...sectionStyle('originals', 0.1) }}>
            {originals.map((item) => {
              const isHovered = hoveredOriginalsId === item.id;
              return (
              <div key={item.id}
                onMouseEnter={() => setHoveredOriginalsId(item.id)}
                onMouseLeave={() => setHoveredOriginalsId(null)}
                onClick={() => goToFilm(item)}
                style={{
                  cursor: 'pointer',
                  transition: 'all 0.35s ease',
                  opacity: hoveredOriginalsId !== null && !isHovered ? 0.35 : 1,
                  transform: isHovered ? 'translateY(-4px)' : 'translateY(0)',
                  border: isHovered ? '1px solid rgba(109,0,26,0.4)' : '1px solid rgba(255,255,255,0.06)',
                  overflow: 'hidden',
                }}>
                <div style={{ width: '100%', aspectRatio: '3/4', overflow: 'hidden', position: 'relative' }}>
                  <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, rgba(109,0,26,0.15) 0%, transparent 60%)', zIndex: 1 }} />
                  <img src={item.url} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: isHovered ? 'scale(1.06)' : 'scale(1)' }} />
                </div>
                <div style={{
                  transition: 'max-height 0.35s ease, padding 0.35s ease',
                  maxHeight: isHovered ? 180 : 42,
                  overflow: 'hidden',
                  padding: isHovered ? '10px 12px 14px' : '8px 10px 10px',
                  background: isHovered ? '#111111' : 'transparent',
                }}>
                  <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 13, color: '#F4EFE7', lineHeight: 1.2 }}>{item.title}</div>
                  {isHovered && (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 9, color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif" }}>{item.year}</span>
                        {item.runtime && <><span style={{ fontSize: 8, color: 'rgba(109,0,26,0.4)' }}>|</span><span style={{ fontSize: 9, color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif" }}>{item.runtime} min</span></>}
                        <span style={{ fontSize: 8, color: 'rgba(109,0,26,0.4)' }}>|</span>
                        <span style={{ fontSize: 9, color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif" }}>{item.genre}</span>
                      </div>
                      {item.tagline && (
                        <p style={{ fontFamily: "'Inter', sans-serif", fontStyle: 'italic', fontSize: 10, lineHeight: 1.4, color: 'rgba(244,239,231,0.5)', margin: 0 }}>"{item.tagline}"</p>
                      )}
                      <button onClick={(e) => { e.stopPropagation(); if (item.trailerUrl) { setTrailerModalUrl(item.trailerUrl); } }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: item.trailerUrl ? '#6d001a' : 'rgba(255,255,255,0.04)', border: item.trailerUrl ? '1px solid #6d001a' : '1px solid rgba(255,255,255,0.08)', padding: '6px 12px', fontFamily: "'Inter', sans-serif", fontWeight: 600, fontSize: 9, letterSpacing: '0.08em', color: item.trailerUrl ? '#F4EFE7' : 'rgba(244,239,231,0.3)', textTransform: 'uppercase', cursor: item.trailerUrl ? 'pointer' : 'default', alignSelf: 'flex-start' }}>
                        <Play size={8} /> {item.trailerUrl ? 'Watch Trailer' : 'No Trailer'}
                      </button>
                    </div>
                  )}
                  {!isHovered && (
                    <div style={{ fontSize: 9, color: 'rgba(244,239,231,0.5)', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>{item.year} · {item.genre}</div>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </section>

      {trailerModalUrl && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button onClick={() => setTrailerModalUrl(null)} style={{ position: 'absolute', top: 20, right: 20, background: 'none', border: 'none', cursor: 'pointer', color: '#F4EFE7', zIndex: 1001 }}>
            <X size={24} />
          </button>
          {trailerModalUrl.includes('youtube') || trailerModalUrl.includes('youtu.be') ? (
            <iframe src={trailerModalUrl.replace('watch?v=', 'embed/').replace('youtu.be/', 'youtube.com/embed/')} style={{ width: '80%', maxWidth: 960, aspectRatio: '16/9', border: 'none' }} allowFullScreen />
          ) : (
            <div style={{ width: '80%', maxWidth: 960, aspectRatio: '16/9', background: '#111', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <Play size={40} color="rgba(244,239,231,0.15)" />
              <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 11, color: '#555', letterSpacing: '0.06em' }}>No trailer available</span>
            </div>
          )}
        </div>
      )}

      {/* Collections */}
      <section ref={(el) => { revealRef.current['collections'] = el; }} data-section="collections" style={{ padding: isMobile ? '56px 24px' : '80px 64px' }}>
        <SectionHeader label="Collections" />
        {collectionsLoaded && dbCollections.length === 0 ? (
          <div style={{ padding: '40px 0', textAlign: 'center', fontFamily: "'Inter', sans-serif", fontSize: 13, letterSpacing: '0.06em', color: 'rgba(244,239,231,0.3)' }}>Collections coming soon.</div>
        ) : (
        <div ref={collectionsRef} onMouseEnter={() => setCollectionsHover(true)} onMouseLeave={() => setCollectionsHover(false)}
          style={{ display: 'flex', gap: isMobile ? 12 : 20, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none', ...sectionStyle('collections', 0.1) }}>
          {[...dbCollections, ...dbCollections].filter(col => col.films.length > 0).map((col, ci) => (
            <div key={`${col.id}-${ci}`} onClick={() => router.push(`/browse?collection=${encodeURIComponent(col.slug)}`)}
              style={{ flexShrink: 0, width: isMobile ? 220 : 280, cursor: 'pointer', transition: 'transform 0.3s ease, border 0.3s', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden', position: 'relative' }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.borderColor = 'rgba(109,0,26,0.3)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; }}>
              <div style={{ aspectRatio: '3/4', overflow: 'hidden', position: 'relative' }}>
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(109,0,26,0.15) 0%, transparent 25%, rgba(17,17,17,0.75) 70%, #111111 100%)', zIndex: 1 }} />
                <img src={col.coverUrl || col.films[0]?.portrait || '/assets/images/hero/Parasite.webp'} alt={col.name} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.5) saturate(0.85)' }} />
                <div style={{ position: 'absolute', top: isMobile ? 12 : 16, left: isMobile ? 12 : 16, zIndex: 2, right: isMobile ? 12 : 16 }}>
                  <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: isMobile ? 14 : 16, color: '#F4EFE7' }}>{col.name}</div>
                </div>
                <div style={{ position: 'absolute', bottom: 0, left: 10, right: 10, zIndex: 2, display: 'flex', alignItems: 'flex-end' }}>
                  {col.films.slice(0, 5).map((f, fi) => (
                    <div key={fi} onClick={(e) => { e.stopPropagation(); goToFilm(f); }}
                      style={{ flexShrink: 0, width: isMobile ? 32 : 40, marginLeft: fi > 0 ? (isMobile ? -8 : -10) : 0, position: 'relative', zIndex: 5 - fi, transition: 'transform 0.2s' }}
                      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-6px) scale(1.04)'; }}
                      onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0) scale(1)'; }}>
                      <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.12)' }}>
                        <img src={f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: isMobile ? 2 : 3, background: 'linear-gradient(to right, rgba(109,0,26,0.5), rgba(109,0,26,0.15))', zIndex: 3 }} />
              </div>
            </div>
          ))}
        </div>
        )}
      </section>

      {/* Director Spotlight */}
      <section ref={(el) => { revealRef.current['director'] = el; }} data-section="director" style={{ padding: isMobile ? '56px 24px' : '80px 64px', background: 'linear-gradient(to bottom, #0d0d0d, #111111)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'auto 1fr', gap: isMobile ? 28 : 48, ...sectionStyle('director', 0.1) }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ width: 3, flexShrink: 0, background: '#6d001a' }} />
            <div style={{ width: isMobile ? 160 : 260, aspectRatio: '2/3', overflow: 'hidden', flexShrink: 0 }}>
              <img src="/assets/images/directors/Christopher Nolan.webp" alt="Christopher Nolan" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 9, letterSpacing: '0.18em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Director Spotlight</div>
            <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 28 : 36, color: '#F4EFE7', margin: '0 0 12px' }}>{DIRECTOR.name}</h3>
            <p style={{ fontFamily: "'Inter', sans-serif", fontWeight: 300, fontSize: 13, lineHeight: 1.7, color: 'rgba(244,239,231,0.55)', margin: '0 0 16px', maxWidth: 520 }}>{DIRECTOR.bio}</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
              <div style={{ padding: '6px 14px', border: '1px solid rgba(109,0,26,0.25)', fontSize: 10, color: '#6d001a', fontFamily: "'Inter', sans-serif", fontWeight: 600 }}>11 Academy Awards</div>
              <div style={{ padding: '6px 14px', border: '1px solid rgba(109,0,26,0.25)', fontSize: 10, color: '#6d001a', fontFamily: "'Inter', sans-serif", fontWeight: 600 }}>12 Films</div>
              <div style={{ padding: '6px 14px', border: '1px solid rgba(109,0,26,0.25)', fontSize: 10, color: '#6d001a', fontFamily: "'Inter', sans-serif", fontWeight: 600 }}>25-Year Career</div>
            </div>
            <div style={{ fontSize: 9, letterSpacing: '0.18em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 12 }}>Filmography</div>
            <div style={{ position: 'relative', paddingLeft: 24 }}>
              <div style={{ position: 'absolute', left: 7, top: 4, bottom: 4, width: 1, background: 'rgba(109,0,26,0.25)' }} />
              {[...DIRECTOR.films].sort((a, b) => parseInt(a.year) - parseInt(b.year)).map((f, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8, position: 'relative' }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#6d001a', flexShrink: 0, position: 'relative', zIndex: 1 }} />
                  <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif", minWidth: 32 }}>{f.year}</span>
                  <span style={{ fontSize: 12, fontWeight: 500, color: '#C0C0C0', fontFamily: "'Inter', sans-serif" }}>{f.title}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* The First Draft */}
      {FIRST_DRAFT_TEASER && (
      <section ref={(el) => { revealRef.current['firstdraft'] = el; }} data-section="firstdraft" style={{ padding: isMobile ? '56px 24px' : '80px 64px', position: 'relative', overflow: 'hidden' }}>
        <SectionHeader label="The First Draft" />
        <div style={{ ...sectionStyle('firstdraft', 0.1), maxWidth: 800, margin: '0 auto', background: '#FFFFFF', border: '1px solid rgba(17,17,17,0.08)', padding: isMobile ? 24 : 36 }}>
          <div style={{ textAlign: 'right', fontFamily: 'monospace', fontSize: 9, letterSpacing: '0.1em', color: '#999', marginBottom: 20 }}>{FIRST_DRAFT_TEASER.date}</div>
          <div style={{ fontSize: 9, letterSpacing: '0.18em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Latest Essay</div>
          <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 28 : 34, color: '#111111', margin: '0 0 12px', lineHeight: 1.1, letterSpacing: '-0.02em' }}>{FIRST_DRAFT_TEASER.title}</h3>
          <div style={{ width: 40, height: 4, background: '#6d001a', marginBottom: 20 }} />
          <p style={{ fontFamily: "'Inter', sans-serif", fontStyle: 'italic', fontSize: isMobile ? 14 : 15, lineHeight: 1.7, color: '#555555', margin: '0 0 20px', fontWeight: 300 }}>"{FIRST_DRAFT_TEASER.excerpt}"</p>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingTop: 16, borderTop: '1px solid rgba(17,17,17,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: "'Inter', sans-serif", fontSize: 11, color: '#555555' }}>
              <span>By {FIRST_DRAFT_TEASER.author}</span>
              <span style={{ color: '#ccc' }}>·</span>
              <span>{featuredArticle?.read_time || '8 min read'}</span>
            </div>
            <button onClick={() => router.push('/first-draft')} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid rgba(109,0,26,0.4)', padding: '10px 22px', fontFamily: "'Inter', sans-serif", fontWeight: 600, fontSize: 10, letterSpacing: '0.08em', color: '#6d001a', textTransform: 'uppercase', cursor: 'pointer', transition: 'all 0.2s' }}
              onMouseEnter={e => { e.currentTarget.style.background = '#6d001a'; e.currentTarget.style.color = '#F4EFE7'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#6d001a'; }}>
              Read Essay <ChevronRight size={11} />
            </button>
          </div>
        </div>
      </section>
      )}
      <footer style={{ borderTop: '1px solid rgba(255,255,255,0.06)', padding: isMobile ? '24px 24px' : '32px 64px', display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 0, justifyContent: 'space-between' }}>
        <img src="/assets/icons/WORDMARK.png" alt="Arthouse" className="footer-logo" style={{ height: 72, objectFit: 'contain', opacity: 0.4 }} />
        <div style={{ fontFamily: "'Inter', sans-serif", fontWeight: 300, fontSize: 11, color: 'rgba(244,239,231,0.15)', letterSpacing: '0.06em' }}>Inspire. Entertain. Provoke.</div>
        <div style={{ display: 'flex', gap: isMobile ? 16 : 24, flexWrap: 'wrap' }}>
          {['About', 'Press', 'Careers', 'Privacy', 'Terms'].map(item => (
            <a key={item} href="#" style={{ fontFamily: "'Inter', sans-serif", fontWeight: 400, fontSize: 10, letterSpacing: '0.06em', color: 'rgba(244,239,231,0.25)', textDecoration: 'none' }}>{item}</a>
          ))}
        </div>
      </footer>
    </main>
  );
}
