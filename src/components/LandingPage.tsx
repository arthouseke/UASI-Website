'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Play, ChevronRight } from 'lucide-react';
import { FEATURED, SOURCE_ITEMS, useBreakpoint } from '@/lib/data';
import Wordmark from '@/components/Wordmark';
import { getAllFilms } from '@/lib/films';
import { useScrollProgress, useInView, useParallax } from '@/lib/scroll-anim';
import { fluid } from '@/lib/tokens';

export default function LandingPage() {
  const { isMobile, isTablet } = useBreakpoint();
  const scrollP = useScrollProgress();

  const [marqueeItems, setMarqueeItems] = useState(SOURCE_ITEMS);
  const [originals, setOriginals] = useState(0);
  const [stats, setStats] = useState<{ label: string; count: number }[]>([]);
  const [configFeatured, setConfigFeatured] = useState<{ src: string; title: string; year: string; director: string; genre: string } | null>(null);

  // Load real film portraits, originals, and editorial stats.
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
          setOriginals(items.filter(i => i.arthouse).length);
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

  // Responsive helpers for the page
  const heroSize = isMobile ? 38 : isTablet ? 64 : 76;
  const sectionPad = isMobile ? '80px 22px' : isTablet ? '100px 40px' : '130px 60px';
  const ghostSize = isMobile ? 110 : isTablet ? 180 : 260;
  const ctaPad = isMobile ? '70px 22px 90px' : isTablet ? '90px 40px 110px' : '130px 60px 150px';

  // Letter-by-letter headline draw.
  const THESIS = 'CINEMA IS NOT DEAD.';
  const [drawN, setDrawN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setDrawN(n => {
        if (n >= THESIS.length) { clearInterval(id); return n; }
        return n + 1;
      });
    }, 55);
    return () => clearInterval(id);
  }, []);

  // Pinned proof sections + library reveal.
  const { ref: watchPinRef, shown: watchShown } = useInView<HTMLDivElement>(0.2);
  const { shown: createShown } = useInView<HTMLDivElement>(0.2);
  const { ref: libRef } = useInView<HTMLDivElement>(0.15);

  // Scroll-linked film-strip velocity on the marquee.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        const vh = window.innerHeight;
        const t = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)));
        el.style.transform = `translateX(${-t * 12}vw)`;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  const { ref: secDrift } = useParallax<HTMLDivElement>(0.12);

  const primaryBtn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 8, background: '#E8362F', color: '#050505',
    border: '1px solid #E8362F', borderRadius: 2, padding: '14px 30px', fontFamily: "'Hanken Grotesk', sans-serif",
    fontWeight: 700, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', textDecoration: 'none',
  };
  const ghostBtn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', color: '#EDE6D6',
    border: '1px solid rgba(155,160,172,0.4)', borderRadius: 2, padding: '14px 30px', fontFamily: "'Hanken Grotesk', sans-serif",
    fontWeight: 600, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', textDecoration: 'none',
  };

  return (
    <div style={{ background: '#050505', minHeight: '100vh', position: 'relative', overflow: 'hidden' }}>
      {/* Scroll progress rail */}
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 2, zIndex: 90, background: 'rgba(155,160,172,0.18)' }}>
        <div style={{ height: '100%', width: `${scrollP * 100}%`, background: '#E8362F', transition: 'width 0.1s linear' }} />
      </div>

      {/* Swiss masthead — the top bar that works */}
      <header style={{ position: 'relative', zIndex: 20, borderBottom: '1px solid rgba(155,160,172,0.16)', background: 'rgba(5,5,5,0.6)' }}>
        <div style={{ padding: isMobile ? '18px 22px' : '22px 48px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <Wordmark size={18} href="/" />
          <div style={{ display: isMobile ? 'none' : 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ width: 24, height: 1, background: 'rgba(232,54,47,0.7)' }} />
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 400, fontSize: 10, letterSpacing: '0.18em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase' }}>Curated Independent Cinema</span>
          </div>
          <Link href="/auth" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.16em', color: 'rgba(237,230,214,0.65)', textTransform: 'uppercase', textDecoration: 'none' }}>Sign in</Link>
        </div>
      </header>

      {/* Editorial cover — no cinematic hero (the dashboard owns that move) */}
      <section style={{ position: 'relative', padding: isMobile ? '64px 22px 72px' : isTablet ? '84px 40px 100px' : '96px 60px 120px', borderBottom: '1px solid rgba(155,160,172,0.12)', background: '#050505' }}>
        <div className="riso-grain" aria-hidden />
        {/* Ghost type — the brutalist voice */}
        <div aria-hidden style={{ position: 'absolute', top: isMobile ? 20 : 30, left: isMobile ? -30 : -10, fontFamily: "'Syne', sans-serif", fontWeight: 900, fontSize: isMobile ? 88 : 210, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.03)', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>ART HOUSE</div>

        {/* Kicker */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 22, position: 'relative' }}>
          <span style={{ width: 18, height: 1, background: '#E8362F' }} />
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 500, fontSize: 10, letterSpacing: '0.22em', color: 'rgba(237,230,214,0.55)', textTransform: 'uppercase' }}>Now Programming · {featured.title}</span>
        </div>

        {/* Headline — letter draw */}
        <h1 style={{ margin: '0 0 24px', maxWidth: 1000, position: 'relative', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 44 : 'clamp(58px, 8.5vw, 122px)', lineHeight: 0.9, letterSpacing: '-0.03em', color: '#EDE6D6', textTransform: 'uppercase' }}>
          {THESIS.split('').map((ch, i) => (
            <span key={i} className={`hero-draw-letter${i < drawN ? ' on' : ''}`}>{ch === ' ' ? '\u00A0' : ch}</span>
          ))}
        </h1>
        <p style={{ margin: '0 0 32px', maxWidth: 460, position: 'relative', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: isMobile ? 15 : 18, lineHeight: 1.55, color: 'rgba(237,230,214,0.72)' }}>
          A human-curated cinema. Watch films chosen by people, not an algorithm — and get your work shown the same way.
        </p>

        {/* Dual CTA lane — WATCH / DISTRIBUTE */}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', position: 'relative' }}>
          <Link href="/auth" style={primaryBtn}><Play size={14} fill="#050505" /> Watch</Link>
          <Link href="/auth" style={ghostBtn}>Distribute Your Film <ChevronRight size={14} /></Link>
        </div>

        {/* Hairline footer rules framing the cover */}
        <div style={{ display: 'flex', gap: 24, marginTop: isMobile ? 48 : 64, paddingTop: 20, borderTop: '1px solid rgba(155,160,172,0.12)', position: 'relative', flexWrap: 'wrap' }}>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.14em', color: 'rgba(155,160,172,0.5)', textTransform: 'uppercase' }}>Human curated · Always</div>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.14em', color: 'rgba(155,160,172,0.5)', textTransform: 'uppercase' }}>Independent film</div>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.14em', color: 'rgba(155,160,172,0.5)', textTransform: 'uppercase' }}>No algorithm</div>
          <div style={{ flex: 1 }} />
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.14em', color: 'rgba(155,160,172,0.5)', textTransform: 'uppercase' }}>{new Date().getFullYear()}</div>
        </div>
      </section>
      {/* FOR THE WATCHER — subscriber onboarding (bolder) */}
      <section ref={secDrift} style={{ position: 'relative', padding: isMobile ? '88px 22px 100px' : isTablet ? '110px 40px 120px' : '140px 60px 150px', borderTop: '1px solid rgba(155,160,172,0.12)' }}>
        <div className="riso-grain" aria-hidden />
        <div aria-hidden style={{ position: 'absolute', top: isMobile ? 12 : 24, right: isMobile ? -20 : 0, fontFamily: "'Syne', sans-serif", fontWeight: 900, fontSize: isMobile ? 96 : 240, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.03)', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>WATCH</div>
        <div style={{ maxWidth: 1080, margin: '0 auto', position: 'relative', opacity: watchShown ? 1 : 0, transform: watchShown ? 'translateY(0)' : 'translateY(30px)', transition: 'opacity 0.7s ease, transform 0.7s ease' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.24em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>For the watcher</span>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(232,54,47,0.4), transparent)' }} />
          </div>
          <h2 style={{ margin: '0 0 40px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 40 : 'clamp(52px, 6.5vw, 92px)', lineHeight: 0.92, letterSpacing: '-0.03em', color: '#EDE6D6', textTransform: 'uppercase' }}>
            Not more content.<br />Better cinema.
          </h2>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 48 }}>
            <Link href="/auth" style={primaryBtn}><Play size={14} fill="#050505" /> Start Watching</Link>
          </div>
          {stats && stats.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : isTablet ? 'repeat(3, 1fr)' : 'repeat(4, 1fr)', gap: 16, borderTop: '1px solid rgba(155,160,172,0.12)', paddingTop: 28 }}>
              {stats.map((s) => (
                <div key={s.label} style={{ borderRight: isMobile ? 'none' : '1px solid rgba(155,160,172,0.1)', padding: '0 20px 0 0' }}>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 500, fontSize: isMobile ? 30 : 44, color: '#EDE6D6' }}>{s.count}</div>
                  <div style={{ marginTop: 6, fontSize: 11, letterSpacing: '0.12em', color: 'rgba(155,160,172,0.7)', textTransform: 'uppercase' }}>{s.label}</div>
                </div>
              ))}
            </div>
          )}
          <p style={{ marginTop: 28, fontSize: 14, color: 'rgba(237,230,214,0.5)', maxWidth: 480, lineHeight: 1.6 }}>
            Hand-picked films + essays + interviews from editors and filmmakers who care, not engagement math.
          </p>
        </div>
      </section>

      {/* LIBRARY SHOWOFF — the proof */}
      <section ref={libRef} id="library" style={{ position: 'relative', background: '#050505', padding: '100px 0 120px', overflow: 'hidden', borderTop: '1px solid rgba(155,160,172,0.12)' }}>
        <div aria-hidden style={{ position: 'absolute', top: 8, left: isMobile ? -30 : 24, fontFamily: "'Syne', sans-serif", fontWeight: 900, fontSize: isMobile ? 80 : 200, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.03)', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>THE LIBRARY</div>
        <div style={{ maxWidth: 1200, margin: '0 auto 56px', padding: '0 24px', position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.24em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Proof, not promises</span>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(232,54,47,0.4), transparent)' }} />
          </div>
          <h2 style={{ margin: '0 0 16px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 38 : 'clamp(48px, 6vw, 84px)', lineHeight: 0.92, letterSpacing: '-0.03em', color: '#EDE6D6', textTransform: 'uppercase' }}>
            A living library of cinema.
          </h2>
          <p style={{ margin: '0', maxWidth: 460, fontSize: 14, lineHeight: 1.6, color: 'rgba(237,230,214,0.55)' }}>
            Hand-picked, ever-growing, never algorithmically yours. {marqueeItems.length} titles and counting.
          </p>
        </div>
        <div ref={strip} style={{ display: 'flex', gap: 18, width: 'max-content', paddingLeft: 24, paddingRight: 24, willChange: 'transform' }}>
          {[...marqueeItems, ...marqueeItems].map((item, i) => (
            <div key={i} className="ah-bracket-card" style={{ flex: '0 0 auto', width: isMobile ? 150 : 230, cursor: 'pointer', transition: 'transform 0.2s ease' }}
              onMouseEnter={(e) => (e.currentTarget.style.transform = 'translateY(-4px)')}
              onMouseLeave={(e) => (e.currentTarget.style.transform = 'translateY(0)')}>
              <img src={item.url} alt={item.title} style={{ width: '100%', aspectRatio: '2/3', objectFit: 'cover', border: '1px solid rgba(155,160,172,0.08)', marginBottom: 8 }} />
              <div style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 500, fontSize: 12, color: '#EDE6D6' }}>{item.title}</div>
              <div style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 400, fontSize: 11, color: 'rgba(155,160,172,0.5)' }}>{item.year}</div>
            </div>
          ))}
        </div>
        <div style={{ maxWidth: 1200, margin: '56px auto 0', padding: '0 24px', textAlign: 'right' }}>
          <Link href="/search" style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, letterSpacing: '0.14em', color: 'rgba(237,230,214,0.7)', textTransform: 'uppercase', textDecoration: 'none' }}>Browse the full library →</Link>
        </div>
      </section>
{/* FOR THE MAKER — creator onboarding (bolder) */}
      <section ref={watchPinRef} style={{ position: 'relative', padding: isMobile ? '88px 22px 100px' : isTablet ? '110px 40px 120px' : '140px 60px 150px', borderTop: '1px solid rgba(155,160,172,0.12)' }}>
        <div className="riso-grain" aria-hidden />
        <div aria-hidden style={{ position: 'absolute', top: isMobile ? 12 : 24, right: isMobile ? -40 : 0, fontFamily: "'Syne', sans-serif", fontWeight: 900, fontSize: isMobile ? 84 : 220, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.03)', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>DISTRIBUTION</div>
        <div style={{ maxWidth: 1080, margin: '0 auto', position: 'relative', opacity: createShown ? 1 : 0, transform: createShown ? 'translateY(0)' : 'translateY(30px)', transition: 'opacity 0.7s ease, transform 0.7s ease' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.24em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>For the maker</span>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(232,54,47,0.4), transparent)' }} />
          </div>
          <h2 style={{ margin: '0 0 32px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 38 : 'clamp(50px, 6.5vw, 88px)', lineHeight: 0.92, letterSpacing: '-0.03em', color: '#EDE6D6', textTransform: 'uppercase' }}>
            Get your film distributed.
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? 20 : isTablet ? 32 : 40, marginBottom: 40 }}>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: 'rgba(237,230,214,0.6)' }}>Publish, monetize, and control every release — premiere windows, scheduled dates, and a human curatorial pass. No algorithm to bribe, no dark patterns.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {['Own your catalog', 'Set your release window', 'Reach a curated audience'].map((t) => (
                <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 15, color: 'rgba(237,230,214,0.75)' }}>
                  <span style={{ width: 7, height: 7, background: '#E8362F', flexShrink: 0 }} /> {t}
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <Link href="/auth" style={primaryBtn}>Start Distributing <ChevronRight size={14} /></Link>
            {originals > 0 && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'rgba(237,230,214,0.55)', fontFamily: "'IBM Plex Mono', monospace" }}>
                {originals} originals up now
              </span>
            )}
          </div>
        </div>
      </section>

      {/* JOIN — the conversion close */}
      <section style={{ position: 'relative', padding: ctaPad, borderTop: '1px solid rgba(155,160,172,0.12)', textAlign: 'center' }}>
        <div className="riso-grain" aria-hidden />
        <div aria-hidden style={{ position: 'absolute', top: '20%', left: '50%', transform: 'translateX(-50%)', fontFamily: "'Syne', sans-serif", fontWeight: 900, fontSize: ghostSize, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.03)', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>JOIN</div>
        <h2 style={{ margin: '0 0 20px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: heroSize, lineHeight: 0.92, letterSpacing: '-0.03em', color: '#EDE6D6', textTransform: 'uppercase' }}>
          The curtain&rsquo;s up.
        </h2>
        <p style={{ margin: '0 auto 32px', maxWidth: 480, fontSize: 15, lineHeight: 1.6, color: 'rgba(237,230,214,0.6)' }}>
          Watch free. Distribute on your terms. Take your seat.
        </p>
        <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link href="/auth" style={primaryBtn}><Play size={14} fill="#050505" /> Get Started</Link>
          <Link href="/auth" style={ghostBtn}>Distribute <ChevronRight size={14} /></Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{ background: '#050505', borderTop: '1px solid rgba(155,160,172,0.12)' }}>
        <div style={{ padding: isMobile ? '20px 24px' : isTablet ? '24px 36px' : '24px 48px', display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 0, justifyContent: 'space-between' }}>
          <Wordmark size={16} href="/" />
          <div style={{ display: 'flex', gap: isMobile ? 16 : isTablet ? 22 : 28, flexWrap: 'wrap' }}>
            {['About', 'Press', 'Careers', 'Privacy', 'Terms'].map(item => (
              <a key={item} href="#" style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 400, fontSize: 11, letterSpacing: '0.06em', color: 'rgba(237,230,214,0.35)', textDecoration: 'none' }}>{item}</a>
            ))}
          </div>
          <div style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: 11, color: 'rgba(237,230,214,0.25)', letterSpacing: '0.04em' }}>&copy; {new Date().getFullYear()} Arthouse. All rights reserved.</div>
        </div>
      </footer>
      </div>
  );
}