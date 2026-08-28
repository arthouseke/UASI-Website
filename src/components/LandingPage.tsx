'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { ChevronRight, Play } from 'lucide-react';
import { FEATURED, SOURCE_ITEMS, useWindowWidth } from '@/lib/data';
import Wordmark from '@/components/Wordmark';
import { getAllFilms } from '@/lib/films';

export default function LandingPage() {
  const w = useWindowWidth();
  const isMobile = w < 1024;
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setLoaded(true); }, []);

  const [configFeatured, setConfigFeatured] = useState<{ src: string; title: string; year: string; director: string; genre: string } | null>(null);

  const [marqueeItems, setMarqueeItems] = useState(SOURCE_ITEMS);
  const [originals, setOriginals] = useState<{ url: string; title: string; year: string; genre: string }[]>(() =>
    SOURCE_ITEMS.filter(item => ['Interstellar', 'Aftersun', 'The Lighthouse', 'Parasite', 'La Haine', 'City of God'].includes(item.title))
  );
  const [stats, setStats] = useState<{ label: string; count: number }[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const allFilms = await getAllFilms();
        if (allFilms && allFilms.length > 0) {
          const items = allFilms.map(f => ({
            id: f.id,
            url: f.portrait || f.hero || '',
            title: f.title,
            year: f.year,
            genre: (f.genres && f.genres[0]) || '',
            arthouse: !!f.arthouse,
          }));
          setMarqueeItems(items);
          const originalsItems = items.filter(i => i.arthouse);
          if (originalsItems.length > 0) setOriginals(originalsItems);
        }
      } catch {}
      try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data } = await (supabase.from('articles') as any).select('type');
        if (data && data.length > 0) {
          const count = (t: string) => data.filter((a: any) => a.type === t).length;
          const rows = [
            { label: 'Essays', count: count('Essay') },
            { label: 'Interviews', count: count('Interview') },
            { label: 'Reviews', count: count('Review') },
            { label: 'Filmmaker Spotlights', count: count('Filmmaker Spotlight') },
          ].filter(s => s.count > 0);
          if (rows.length > 0) setStats(rows);
        }
      } catch {}
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data: config } = await (supabase.from('landing_config') as any).select('featured_film_id').eq('id', 1).single();
        if (!config?.featured_film_id) return;
        const { data: film } = await (supabase.from('films') as any).select('id, title, year, genres, hero_url, poster_url').eq('id', config.featured_film_id).single();
        if (film) {
          setConfigFeatured({
            src: film.hero_url || film.poster_url || '',
            title: film.title,
            year: String(film.year || ''),
            director: film.director || '',
            genre: Array.isArray(film.genres) && film.genres.length > 0 ? String(film.genres[0]) : '',
          });
        }
      } catch {}
    })();
  }, []);

  const featured = configFeatured || FEATURED;

  // Hero backplate — a single auto-motion (Ken Burns push + cross-fade advance)
  // among the featured film and nearby curated stills. One authored moment,
  // gated by prefers-reduced-motion (globals `.hero-push`) and paused on
  // hover/focus. No blur, no rack-focus.
  const heroStills = useMemo(() => {
    const seen = new Set<string>();
    const out: { url: string; title: string }[] = [];
    const push = (url?: string, title = '') => {
      if (url && !seen.has(url)) { seen.add(url); out.push({ url, title }); }
    };
    push(featured.src, featured.title);
    for (const it of marqueeItems) {
      if (out.length >= 3) break;
      push(it.url, it.title);
    }
    return out;
  }, [featured.src, featured.title, marqueeItems]);
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  useEffect(() => {
    if (heroPaused || heroStills.length < 2) return;
    const id = setInterval(() => setHeroIdx(i => (i + 1) % heroStills.length), 6500);
    return () => clearInterval(id);
  }, [heroPaused, heroStills.length]);

  const labelText = "THE FIRST DRAFT";
  const [labelChars, setLabelChars] = useState(0);
  const [labelDone, setLabelDone] = useState(isMobile);
  useEffect(() => {
    if (isMobile) { setLabelChars(labelText.length); setLabelDone(true); return; }
    let step = 0;
    const id = setInterval(() => {
      step++;
      setLabelChars(step);
      if (step === labelText.length) { setLabelDone(true); clearInterval(id); }
    }, 55);
    return () => clearInterval(id);
  }, [isMobile]);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isHovering, setIsHovering] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || isHovering) return;
    const id = setInterval(() => {
      const half = el.scrollWidth / 2;
      if (el.scrollLeft >= half) el.scrollLeft -= half;
      el.scrollLeft += 1;
    }, 25);
    return () => clearInterval(id);
  }, [isHovering]);

  const [statementLoaded, setStatementLoaded] = useState(false);
  useEffect(() => { setStatementLoaded(true); }, []);

  const originalsRef = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const el = originalsRef.current;
    if (!el || isMobile) { setRevealed(true); return; }
    const obs = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setRevealed(true); obs.disconnect(); } }, { threshold: 0.15 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [isMobile]);
  const firstRow = originals.slice(0, 2);
  const secondRow = originals.slice(2);

  // Two-actor funnel (Watch / Create) — reveal on scroll, no blur.
  const actorsRef = useRef<HTMLElement>(null);
  const [actorsShown, setActorsShown] = useState(false);
  useEffect(() => {
    const el = actorsRef.current;
    if (!el || isMobile) { setActorsShown(true); return; }
    const obs = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setActorsShown(true); obs.disconnect(); } }, { threshold: 0.2 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [isMobile]);

  return (
    <div className="page-fade" style={{ minHeight: '100vh', background: '#050505', position: 'relative' }}>
      <div style={{ position: 'relative', zIndex: 1 }}>
        {/* HEADER */}
        <header className="fixed top-0 left-0 right-0 z-30 flex items-center" style={{
          height: 72, padding: isMobile ? '0 16px' : '0 24px',
          background: 'rgba(5,5,5,0.88)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)',
          borderBottom: '1px solid rgba(155,160,172,0.1)'
        }}>
          <div style={{ minWidth: isMobile ? 'auto' : 220 }}>
            <Wordmark size={18} />
          </div>
          {!isMobile && <div style={{ flex: 1 }} />}
          <div style={{ display: 'flex', gap: 12 }}>
            <Link href="/auth"
              style={{ padding: '10px 24px', background: 'transparent', border: '1px solid rgba(237,230,214,0.2)', borderRadius: 2, fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 500, fontSize: 12, letterSpacing: '0.08em', color: '#EDE6D6', textTransform: 'uppercase', textDecoration: 'none' }}>
              Sign In
            </Link>
            <Link href="/auth"
              style={{ padding: '10px 24px', background: '#E8362F', border: '1px solid #E8362F', borderRadius: 2, fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 12, letterSpacing: '0.08em', color: '#050505', textTransform: 'uppercase', textDecoration: 'none' }}>
              Get Started
            </Link>
          </div>
        </header>

        <main style={{ paddingTop: 72 }}>
          {/* OPENING STATEMENT */}
          <section style={{ height: '100vh', minHeight: 600, display: 'flex', alignItems: 'center', padding: isMobile ? '0 24px' : '0 64px', background: '#050505' }}>
            <div style={{ maxWidth: 900 }}>
              <div style={{ fontSize: 9, letterSpacing: '0.22em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 24 }}>Arthouse</div>
              <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 40 : 96, lineHeight: 0.92, color: '#EDE6D6', margin: '0 0 28px', letterSpacing: statementLoaded ? '-0.04em' : '-0.08em', transition: 'letter-spacing 1s ease-out' }}>
                MADE WITHOUT<br />PERMISSION.
              </h1>
              <div style={{ width: 80, height: 2, background: '#E8362F', marginBottom: 28 }} />
              <p style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: isMobile ? 15 : 18, lineHeight: 1.6, color: 'rgba(237,230,214,0.55)', maxWidth: 480, margin: '0 0 32px' }}>
                A streaming platform for independent film — curated by people, not algorithms.
              </p>
              <Link href="/auth" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, background: '#E8362F', border: '1px solid #E8362F', borderRadius: 2, padding: '14px 32px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 12, letterSpacing: '0.14em', color: '#050505', textTransform: 'uppercase', textDecoration: 'none' }}>
                Join Arthouse <ChevronRight size={14} />
              </Link>
            </div>
          </section>

          {/* HERO */}
          <section style={{ position: 'relative', height: '100vh', minHeight: isMobile ? 500 : 680, overflow: 'hidden' }}
            onMouseEnter={() => setHeroPaused(true)} onMouseLeave={() => setHeroPaused(false)}
            onFocusCapture={() => setHeroPaused(true)} onBlurCapture={() => setHeroPaused(false)}>
            {heroStills.map((st, i) => (
              <div key={i} className="hero-fade" style={{ position: 'absolute', inset: 0, opacity: i === heroIdx ? 1 : 0 }}>
                <img src={st.url} alt={st.title} className="hero-push"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%', filter: 'brightness(0.5) saturate(0.8)' }} />
              </div>
            ))}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(110deg, rgba(17,17,17,0.7) 0%, rgba(17,17,17,0.2) 50%, transparent 70%)' }} />
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '50%', background: 'linear-gradient(to top, #050505 0%, transparent 100%)' }} />
            <div style={{ position: 'absolute', left: isMobile ? 12 : 16, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 12, writingMode: 'vertical-lr', letterSpacing: '0.28em', opacity: loaded ? 1 : 0, transition: 'opacity 0.5s ease-out', transitionDelay: '0.6s' }}>
              <div style={{ width: 1, height: 40, background: '#E8362F' }} />
              <span style={{ fontSize: 9, color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif" }}>Featured Film</span>
              <div style={{ width: 1, height: 40, background: '#E8362F' }} />
            </div>
            <div style={{ position: 'absolute', bottom: isMobile ? 44 : 80, right: isMobile ? 24 : 72, maxWidth: 640, textAlign: 'right' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'flex-end', marginBottom: 16 }}>
                <span style={{ width: 18, height: 1, background: '#E8362F' }} />
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 500, fontSize: 10, letterSpacing: '0.22em', color: 'rgba(237,230,214,0.5)', textTransform: 'uppercase' }}>Now Playing · {featured.title}</span>
              </div>
              <h1 style={{ margin: '0 0 14px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 48 : 'clamp(64px, 7.5vw, 104px)', lineHeight: 0.88, letterSpacing: '-0.035em', color: '#EDE6D6', textTransform: 'uppercase', textShadow: '0 4px 60px rgba(0,0,0,0.7)' }}>CINEMA IS NOT DEAD.</h1>
              <p style={{ margin: '0 0 20px', maxWidth: 460, marginLeft: 'auto', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: isMobile ? 15 : 18, lineHeight: 1.55, color: 'rgba(237,230,214,0.7)' }}>
                A human-curated cinema. Discover the films, essays and filmmakers worth your time — watch free, then decide.
              </p>
              <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end' }}>
                <Link href="/auth" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#E8362F', border: '1px solid #E8362F', borderRadius: 2, padding: '14px 30px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.14em', color: '#050505', textTransform: 'uppercase', textDecoration: 'none' }}>
                  Get Started — Watch Free <Play size={14} fill="#EDE6D6" />
                </Link>
                <Link href="#library" style={{ display: 'inline-flex', alignItems: 'center', background: 'transparent', border: '1px solid rgba(237,230,214,0.3)', borderRadius: 2, padding: '14px 30px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 600, fontSize: 11, letterSpacing: '0.14em', color: '#EDE6D6', textTransform: 'uppercase', textDecoration: 'none' }}>
                  Explore the Library
                </Link>
              </div>
            </div>
          </section>

          {/* NEWSLETTER */}
          <section style={{ padding: isMobile ? '64px 24px 72px' : '96px 64px', background: '#050505', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', right: isMobile ? '-20%' : 0, top: -40, fontSize: isMobile ? 48 : 80, fontFamily: "'Syne', sans-serif", fontWeight: 900, letterSpacing: '0.15em', color: 'rgba(155,160,172,0.06)', pointerEvents: 'none', userSelect: 'none', lineHeight: 1 }}>THE FIRST DRAFT</div>
            <div style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '5fr 4fr', gap: isMobile ? 40 : 64, alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.22em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 20, minHeight: '1.2em' }}>
                  {labelText.slice(0, labelChars)}
                  {!labelDone && <span style={{ display: 'inline-block', width: 3, height: 12, background: '#E8362F', marginLeft: 2, verticalAlign: 'middle' }} />}
                </div>
                <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 38 : 64, lineHeight: 0.92, letterSpacing: '-0.03em', color: '#EDE6D6', margin: '0 0 24px' }}>
                  Read the cinema, not just the screen.
                </h2>
                <p style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: isMobile ? 14 : 16, lineHeight: 1.7, color: 'rgba(237,230,214,0.45)', maxWidth: 440, margin: '0 0 28px' }}>
                  Long reads, filmmaker interviews, and essential criticism — delivered every week.
                </p>
                <Link href="/auth" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid rgba(237,230,214,0.2)', borderRadius: 2, padding: '12px 28px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 600, fontSize: 11, letterSpacing: '0.14em', color: '#EDE6D6', textTransform: 'uppercase', textDecoration: 'none' }}>
                  Subscribe <ChevronRight size={14} />
                </Link>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                {stats.map(stat => (
                  <div key={stat.label} style={{ border: '1px solid rgba(155,160,172,0.25)', padding: isMobile ? 16 : 24, textAlign: 'center' }}>
                    <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 28 : 40, color: '#EDE6D6', marginBottom: 4 }}>{stat.count}</div>
                    <div style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 400, fontSize: 10, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase' }}>{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ORIGINALS */}
          <section ref={originalsRef} style={{ padding: isMobile ? '64px 24px' : '96px 64px', background: 'linear-gradient(to bottom, #050505 0%, #050505 100%)', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -60, right: isMobile ? -20 : 40, fontSize: isMobile ? 60 : 100, fontFamily: "'Syne', sans-serif", fontWeight: 900, letterSpacing: '0.15em', color: 'rgba(155,160,172,0.06)', pointerEvents: 'none', userSelect: 'none', lineHeight: 1 }}>ORIGINALS</div>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginBottom: 40 }}>
                <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 32 : 56, letterSpacing: '-0.03em', color: '#EDE6D6', margin: 0 }}>Originals</h2>
                <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, #E8362F, transparent)' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? 12 : 20, marginBottom: 20 }}>
                {firstRow.map((item, i) => (
                  <div key={i} style={{ cursor: 'pointer', position: 'relative', opacity: revealed ? 1 : 0, transform: revealed ? 'translateY(0)' : 'translateY(30px)', transition: 'opacity 0.6s ease, transform 0.6s ease', transitionDelay: revealed ? `${i * 0.15}s` : '0s' }}>
                    <div style={{ width: '100%', aspectRatio: '16/9', overflow: 'hidden' }}>
                      <img src={item.url} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.7) saturate(0.9)', transition: 'filter 0.4s ease, transform 0.4s ease' }}
                        onMouseEnter={e => { e.currentTarget.style.filter = 'brightness(1) saturate(1)'; e.currentTarget.style.transform = 'scale(1.03)'; }}
                        onMouseLeave={e => { e.currentTarget.style.filter = 'brightness(0.7) saturate(0.9)'; e.currentTarget.style.transform = 'scale(1)'; }} />
                    </div>
                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '20px 20px 16px', background: 'linear-gradient(transparent, rgba(0,0,0,0.8))' }}>
                      <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: isMobile ? 16 : 20, color: '#EDE6D6', marginBottom: 4 }}>{item.title}</div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 400, fontSize: 10, letterSpacing: '0.08em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase' }}>{item.year}</span>
                        <span style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 400, fontSize: 10, letterSpacing: '0.08em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase' }}>{item.genre}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: isMobile ? 8 : 16 }}>
                {secondRow.map((item, i) => (
                  <div key={i} style={{ cursor: 'pointer', position: 'relative', opacity: revealed ? 1 : 0, transform: revealed ? 'translateY(0)' : 'translateY(30px)', transition: 'opacity 0.6s ease, transform 0.6s ease', transitionDelay: revealed ? `${(i + 2) * 0.12}s` : '0s' }}>
                    <div style={{ width: '100%', aspectRatio: '16/9', overflow: 'hidden' }}>
                      <img src={item.url} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.7) saturate(0.9)', transition: 'filter 0.4s ease, transform 0.4s ease' }}
                        onMouseEnter={e => { e.currentTarget.style.filter = 'brightness(1) saturate(1)'; e.currentTarget.style.transform = 'scale(1.03)'; }}
                        onMouseLeave={e => { e.currentTarget.style.filter = 'brightness(0.7) saturate(0.9)'; e.currentTarget.style.transform = 'scale(1)'; }} />
                    </div>
                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '14px 14px 10px', background: 'linear-gradient(transparent, rgba(0,0,0,0.8))' }}>
                      <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 13, color: '#EDE6D6' }}>{item.title}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* CAROUSEL */}
          <section id="library" style={{ background: '#050505', padding: isMobile ? '64px 24px 96px' : '96px 64px 120px', position: 'relative', overflow: 'hidden', scrollMarginTop: 80 }}>
            <div style={{ position: 'absolute', top: isMobile ? -10 : -20, right: isMobile ? -30 : 0, fontSize: isMobile ? 64 : 120, fontFamily: "'Syne', sans-serif", fontWeight: 900, letterSpacing: '0.15em', color: 'rgba(237,230,214,0.025)', pointerEvents: 'none', userSelect: 'none', lineHeight: 1 }}>THE LIBRARY</div>
            <div style={{ position: 'absolute', top: '40%', left: '-10%', width: '120%', height: 1, background: 'linear-gradient(to right, transparent, rgba(155,160,172,0.15), transparent)', transform: 'rotate(-2deg)', pointerEvents: 'none' }} />
            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 32 }}>
                <div style={{ width: 4, height: 28, background: '#E8362F' }} />
                <span style={{ fontSize: 9, letterSpacing: '0.22em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif" }}>The Library</span>
                <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.3), transparent)' }} />
              </div>
              <div ref={scrollRef} onMouseEnter={() => setIsHovering(true)} onMouseLeave={() => setIsHovering(false)}
                style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 12, scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                {[...marqueeItems, ...marqueeItems].map((item, i) => (
                  <div key={i} style={{ flex: '0 0 auto', width: isMobile ? 140 : 180, cursor: 'pointer', transition: 'transform 0.2s ease', transform: hoveredIdx === i ? 'scale(1.06)' : 'scale(1)' }}
                    onMouseEnter={() => setHoveredIdx(i)} onMouseLeave={() => setHoveredIdx(null)}>
                    <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', marginBottom: 8, border: '1px solid rgba(155,160,172,0.08)' }}>
                      <img src={item.url} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'filter 0.3s ease', filter: hoveredIdx === i ? 'brightness(1.05)' : 'brightness(0.75)' }} />
                    </div>
                    <div style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 500, fontSize: 11, letterSpacing: '0.02em', color: '#EDE6D6', marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</div>
                    <div style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 400, fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{item.year} · {item.genre}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* WATCH / CREATE — the two-actor funnel */}
          <section ref={actorsRef} style={{ background: '#050505', padding: isMobile ? '72px 24px 96px' : '112px 64px 128px', borderTop: '1px solid rgba(155,160,172,0.12)' }}>
            <div style={{ maxWidth: 1080, margin: '0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 40 }}>
                <div style={{ width: 4, height: 28, background: '#E8362F' }} />
                <span style={{ fontSize: 9, letterSpacing: '0.22em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif" }}>Made for two kinds of people</span>
                <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.3), transparent)' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? 24 : 48 }}>
                <div style={{ opacity: actorsShown ? 1 : 0, transform: actorsShown ? 'translateY(0)' : 'translateY(28px)', transition: 'opacity 0.6s ease, transform 0.6s ease', transitionDelay: '0.05s' }}>
                  <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 30 : 44, color: '#EDE6D6', margin: '0 0 10px' }}>For the watcher</div>
                  <p style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: 15, lineHeight: 1.7, color: 'rgba(237,230,214,0.55)', margin: '0 0 20px', maxWidth: 420 }}>
                    A living, human-curated library — {marqueeItems.length} films and counting, chosen for the love of the medium, not the algorithm.
                  </p>
                  <Link href="/auth" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#E8362F', border: '1px solid #E8362F', borderRadius: 2, padding: '13px 28px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.14em', color: '#050505', textTransform: 'uppercase', textDecoration: 'none' }}>
                    Start Watching <ChevronRight size={14} />
                  </Link>
                </div>
                <div style={{ opacity: actorsShown ? 1 : 0, transform: actorsShown ? 'translateY(0)' : 'translateY(28px)', transition: 'opacity 0.6s ease, transform 0.6s ease', transitionDelay: '0.15s' }}>
                  <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 30 : 44, color: '#EDE6D6', margin: '0 0 10px' }}>For the maker</div>
                  <p style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: 15, lineHeight: 1.7, color: 'rgba(237,230,214,0.55)', margin: '0 0 20px', maxWidth: 420 }}>
                    Your work, shown properly — publish and release on your own terms, and keep control of every frame. No dark patterns, no algorithm.
                  </p>
                  <Link href="/auth" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid rgba(237,230,214,0.3)', borderRadius: 2, padding: '13px 28px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 600, fontSize: 11, letterSpacing: '0.14em', color: '#EDE6D6', textTransform: 'uppercase', textDecoration: 'none' }}>
                    Become a Creator <ChevronRight size={14} />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* FOOTER */}
        <footer style={{ background: '#050505', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ padding: isMobile ? '20px 24px' : '24px 48px', display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 0, justifyContent: 'space-between' }}>
            <Wordmark size={16} />
            <div style={{ display: 'flex', gap: isMobile ? 16 : 28, flexWrap: 'wrap' }}>
              {['About', 'Press', 'Careers', 'Privacy', 'Terms'].map(item => (
                <a key={item} href="#" style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 400, fontSize: 11, letterSpacing: '0.06em', color: 'rgba(237,230,214,0.3)', textDecoration: 'none' }}>{item}</a>
              ))}
            </div>
            <div style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: 11, color: 'rgba(237,230,214,0.2)', letterSpacing: '0.04em' }}>&copy; 2025 Arthouse. All rights reserved.</div>
          </div>
        </footer>
      </div>
    </div>
  );
}
