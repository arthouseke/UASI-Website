'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Play, ChevronRight, ArrowRight } from 'lucide-react';
import { useWindowWidth, useBreakpoint } from '@/lib/data';
import { getAllFilms, getCollections } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import type { AppCollection } from '@/lib/films';
import { createClient } from '@/lib/supabase/client';
import Wordmark from '@/components/Wordmark';
import CollectionCoverflow from '@/components/CollectionCoverflow';

function SectionHeader({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
      <div style={{ width: 4, height: 28, background: '#E8362F', flexShrink: 0 }} />
      <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.3), transparent)' }} />
    </div>
  );
}

interface SourceItem { id: number; url: string; title: string; year: string; genre: string; tagline: string; }
interface HistoryItem { film_id: number; progress: number; watched_at: string }
interface HeroConfigRow {
  active?: boolean;
  film_id?: number;
  label?: string;
  note_mode?: string;
  essay_article_id?: number | null;
  note_author?: string;
  curator_note?: string;
  subtitle?: string;
  tags?: string[];
  companion_film_ids?: number[];
}
interface HeroSlide {
  id: number;
  label: string;
  title: string;
  image: string;
  year: string;
  genre: string;
  tagline?: string;
  curator?: string;
  note_mode: 'curator' | 'tagline' | 'essay';
  essay_article_id?: number | null;
  note?: string;
  tags: string[];
  isContinue?: boolean;
  progress?: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const { isMobile, isTablet } = useBreakpoint();
  const pad = isMobile ? 24 : isTablet ? 44 : 64;

  const [films, setFilms] = useState<Film[]>([]);
  const [loading, setLoading] = useState(true);
  const [configSlides, setConfigSlides] = useState<HeroConfigRow[] | null>(null);
  const [spotlightArticle, setSpotlightArticle] = useState<any | null>(null);
  const [dbCollections, setDbCollections] = useState<AppCollection[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    getAllFilms().then(all => {
      setFilms(all);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    getCollections().then(cols => {
      setDbCollections(cols || []);
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data } = await (supabase.from('hero_config') as any).select('*').order('slide_index').limit(6);
        setConfigSlides(data && data.length > 0 ? data : null);
      } catch {
        setConfigSlides(null);
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data } = await (supabase.from('articles') as any)
          .select('id, title, body, author, issue, read_time')
          .eq('type', 'Filmmaker Spotlight')
          .eq('published', true)
          .eq('featured', true)
          .order('created_at', { ascending: false })
          .limit(1);
        if (data && data.length > 0) setSpotlightArticle(data[0]);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    fetch('/api/watch-history').then(r => r.json()).then(d => setHistory(d.history || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const h = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);

  const sourceItems = useMemo((): SourceItem[] =>
    films.map(f => ({ id: f.id, url: f.portrait, title: f.title, year: f.year, genre: f.genres[0] || '', tagline: f.tagline || '' })),
  [films]);

  const HERO_SLIDES = useMemo<HeroSlide[]>(() => {
    if (!configSlides || configSlides.length === 0) return [];
    return configSlides
      .filter((s: HeroConfigRow) => s.active !== false)
      .map((s: HeroConfigRow) => {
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
          note_mode: (['curator', 'tagline', 'essay'] as const).includes(s.note_mode as 'curator' | 'tagline' | 'essay') ? s.note_mode as 'curator' | 'tagline' | 'essay' : 'curator',
          essay_article_id: s.essay_article_id || null,
          note: s.curator_note || undefined,
          tags: s.tags || [],
        };
      })
      .filter(Boolean) as HeroSlide[];
  }, [configSlides, films]);

  const continueFilms = useMemo(() => {
    return history
      .filter(h => h.progress > 0 && h.progress < 100)
      .map(h => ({ film: sourceItems.find(f => f.id === h.film_id), progress: h.progress }))
      .filter((x): x is { film: SourceItem; progress: number } => !!x.film);
  }, [history, sourceItems]);

  const heroSlides = useMemo(() => {
    const curated = HERO_SLIDES.slice(0, 3);
    if (continueFilms.length === 0) return curated;
    const c = continueFilms[0];
    const continueSlide: HeroSlide = {
      id: c.film.id,
      label: 'Continue Watching',
      title: c.film.title,
      image: c.film.url,
      year: c.film.year,
      genre: c.film.genre,
      tagline: c.film.tagline || undefined,
      note_mode: 'curator',
      tags: [],
      isContinue: true,
      progress: c.progress,
    };
    const rest = curated.filter(s => s.id !== c.film.id);
    return [continueSlide, ...rest].slice(0, 4);
  }, [HERO_SLIDES, continueFilms]);

  useEffect(() => {
    if (reducedMotion || heroPaused || heroSlides.length <= 1) return;
    const id = setInterval(() => setHeroIdx(i => (i + 1) % heroSlides.length), 6500);
    return () => clearInterval(id);
  }, [reducedMotion, heroPaused, heroSlides.length]);

  const heroLen = heroSlides.length;
  const heroIdxClamped = Math.min(heroIdx, Math.max(0, heroLen - 1));

  const vaultSlides = useMemo(() => {
    const withFilms = dbCollections.filter(c => c.films.length > 0);
    const featured = withFilms.filter(c => c.isFeatured);
    const source = (featured.length > 0 ? featured : withFilms).slice(0, 12);
    return source.map(col => ({
      id: col.id,
      src: col.coverUrl || col.films[0]?.portrait || '',
      alt: col.name,
      title: col.name,
      slug: col.slug,
    }));
  }, [dbCollections]);

  const watch = (id: number) => router.push(`/watch/${id}`);

  if (loading) {
    return (
      <main style={{ background: '#050505', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'rgba(237,230,214,0.2)', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </main>
    );
  }

  const active = heroSlides[heroIdxClamped];

  return (
    <main style={{ background: '#050505', minHeight: '100vh' }}>
      {/* Auto-cycling hero — slide 1 = continue watching, then admin-curated picks.
          The single client-approved auto-motion surface: gated by prefers-reduced-motion + paused on hover/focus. */}
      {active && (
        <section style={{ position: 'relative', height: isMobile ? '100dvh' : '100vh', minHeight: 560, overflow: 'hidden', background: '#050505' }}
          onMouseEnter={() => setHeroPaused(true)} onMouseLeave={() => setHeroPaused(false)}
          onFocusCapture={() => setHeroPaused(true)} onBlurCapture={() => setHeroPaused(false)}>
          {heroSlides.map((s) => (
            <div key={s.id} className="hero-fade" style={{ position: 'absolute', inset: 0, opacity: s.id === active.id ? 1 : 0 }}>
              <img src={s.image} alt={s.title}
                className="hero-push"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.45) saturate(0.85)' }} />
            </div>
          ))}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(110deg, rgba(5,5,5,0.72) 0%, rgba(5,5,5,0.22) 50%, transparent 70%)' }} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '60%', background: 'linear-gradient(to top, #050505 0%, transparent 100%)' }} />

          {/* Progress rail for the continue-watching slide */}
          {active.isContinue && (
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 4, background: 'rgba(255,255,255,0.12)', zIndex: 8 }}>
              <div style={{ height: '100%', background: '#2D5FE8', width: `${Math.min(active.progress || 0, 100)}%`, transition: 'width 0.5s ease' }} />
            </div>
          )}

          <div key={heroIdxClamped} style={{ position: 'absolute', bottom: isMobile ? 84 : isTablet ? 96 : 104, left: pad, maxWidth: 560, zIndex: 5, animation: 'fade-up 0.6s ease' }}>
            <div style={{ fontSize: 10, letterSpacing: '0.22em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 10 }}>
              {active.isContinue ? 'Continue Watching' : active.label}
            </div>
            <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 36 : isTablet ? 48 : 56, lineHeight: 0.92, letterSpacing: '-0.03em', color: '#EDE6D6', margin: '0 0 12px' }}>{active.title}</h1>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 20 }}>
              <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', letterSpacing: '0.06em' }}>{active.year}</span>
              <div style={{ width: 16, height: 1, background: '#E8362F' }} />
              <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', letterSpacing: '0.06em' }}>{active.genre}</span>
            </div>
            {active.isContinue ? (
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, letterSpacing: '0.1em', color: '#2D5FE8', marginBottom: 16 }}>
                CONTINUE FROM {Math.round(active.progress || 0)}%
              </div>
            ) : active.note_mode === 'tagline' ? (
              active.tagline && (
                <p style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: isMobile ? 13 : 15, lineHeight: 1.6, color: 'rgba(237,230,214,0.6)', margin: '0 0 16px', fontStyle: 'italic', maxWidth: 480 }}>&ldquo;{active.tagline}&rdquo;</p>
              )
            ) : (
              active.note && (
                <>
                  <p style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: isMobile ? 13 : 15, lineHeight: 1.6, color: 'rgba(237,230,214,0.6)', margin: '0 0 8px', fontStyle: 'italic', maxWidth: 480 }}>&ldquo;{active.note}&rdquo;</p>
                  <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)', fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 16 }}>— {active.curator}</div>
                </>
              )
            )}
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button onClick={() => watch(active.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#E8362F', border: '1px solid #E8362F', padding: '10px 24px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: '#050505', textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                <Play size={11} fill="#050505" color="#050505" /> {active.isContinue ? 'Resume' : 'Watch Now'}
              </button>
              {!active.isContinue && active.note_mode === 'essay' && active.essay_article_id && (
                <button onClick={() => router.push(`/first-draft?article=${active.essay_article_id}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid rgba(237,230,214,0.5)', padding: '10px 24px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: '#EDE6D6', textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                  Read Essay
                </button>
              )}
            </div>
          </div>

          {/* Mono counter + clickable segments (interaction only) */}
          <div style={{ position: 'absolute', bottom: 24, left: pad, zIndex: 10, fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: '0.14em', color: 'rgba(237,230,214,0.5)' }}>
            {String(heroIdxClamped + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')}
          </div>
          <div style={{ position: 'absolute', bottom: 28, right: pad, zIndex: 10, display: 'flex', gap: 6 }}>
            {heroSlides.map((s, i) => (
              <button key={s.id} onClick={() => setHeroIdx(i)} aria-label={`Slide ${i + 1}: ${s.title}`}
                style={{ width: i === heroIdxClamped ? 28 : 14, height: 3, background: i === heroIdxClamped ? '#E8362F' : 'rgba(237,230,214,0.2)', border: 'none', cursor: 'pointer', transition: 'all 0.3s ease' }} />
            ))}
          </div>
        </section>
      )}

      {/* Continue Watching row */}
      {continueFilms.length > 0 && (
        <section style={{ padding: isMobile ? '48px 24px' : isTablet ? '60px 44px' : '72px 64px' }}>
          <SectionHeader label="Continue Watching" />
          <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
            {continueFilms.map(({ film, progress }) => (
              <div key={film.id} role="link" tabIndex={0} onClick={() => watch(film.id)} onKeyDown={(e) => e.key === 'Enter' && watch(film.id)} style={{ flexShrink: 0, width: isMobile ? 140 : 160, cursor: 'pointer' }}
                onMouseEnter={() => setHoveredIdx(film.id)} onMouseLeave={() => setHoveredIdx(null)}>
                <div style={{ position: 'relative', width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredIdx === film.id ? '1.5px solid rgba(45,95,232,0.6)' : '1px solid rgba(255,255,255,0.06)', transition: 'border 0.2s' }}>
                  <img src={film.url} alt={film.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: 'rgba(255,255,255,0.12)' }}>
                    <div style={{ height: '100%', background: '#2D5FE8', width: `${Math.min(progress, 100)}%` }} />
                  </div>
                </div>
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif", lineHeight: 1.3 }}>{film.title}</div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 9, letterSpacing: '0.08em', color: '#2D5FE8', marginTop: 3 }}>{Math.round(progress)}%</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filmmaker Highlight + interview player */}
      {spotlightArticle && (
        <section style={{ padding: isMobile ? '0 24px 64px' : isTablet ? '0 44px 72px' : '0 64px 80px' }}>
          <SectionHeader label="Filmmaker Highlight" />
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? 24 : 48, alignItems: 'stretch' }}>
            <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', background: '#050505', border: '1px solid #E8362F', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
              <Play size={44} color="rgba(232,54,47,0.35)" />
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.16em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase' }}>Interview coming soon</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ fontSize: 9, letterSpacing: '0.18em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 12 }}>
                {spotlightArticle.issue ? `Issue ${spotlightArticle.issue}` : 'Filmmaker Portrait'}
              </div>
              <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 28 : isTablet ? 32 : 36, color: '#EDE6D6', margin: '0 0 14px', lineHeight: 1.05, letterSpacing: '-0.02em', maxWidth: 560 }}>{spotlightArticle.title}</h2>
              <p style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: 13, lineHeight: 1.7, color: 'rgba(237,230,214,0.55)', margin: '0 0 22px', maxWidth: 520 }}>
                {(spotlightArticle.body || []).join(' ')?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()?.slice(0, 260) || ''}&hellip;
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <button onClick={() => router.push(`/first-draft?article=${spotlightArticle.id}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid rgba(155,160,172,0.4)', padding: '10px 22px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 600, fontSize: 10, letterSpacing: '0.08em', color: '#9BA0AC', textTransform: 'uppercase', cursor: 'pointer', transition: 'all 0.2s' }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = '#2D5FE8'; e.currentTarget.style.color = '#EDE6D6'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(155,160,172,0.4)'; e.currentTarget.style.color = '#9BA0AC'; }}>
                  Read the Portrait <ChevronRight size={11} />
                </button>
                <span style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, color: 'rgba(237,230,214,0.4)' }}>By {spotlightArticle.author}</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* From the Vault — inverted-perspective coverflow of the featured collections */}
      {vaultSlides.length > 0 && (
        <section style={{ padding: isMobile ? '0 24px 84px' : isTablet ? '0 44px 92px' : '0 64px 100px' }}>
          <SectionHeader label="From the Vault" />
          <CollectionCoverflow slides={vaultSlides} />
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 40 }}>
            <button onClick={() => router.push('/browse')} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: 'none', padding: '8px 0', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 600, fontSize: 10, letterSpacing: '0.1em', color: '#9BA0AC', textTransform: 'uppercase', cursor: 'pointer' }}
              onMouseEnter={e => { e.currentTarget.style.color = '#2D5FE8'; }}
              onMouseLeave={e => { e.currentTarget.style.color = '#9BA0AC'; }}>
              Browse the full library <ArrowRight size={11} />
            </button>
          </div>
        </section>
      )}

      <footer style={{ borderTop: '1px solid rgba(255,255,255,0.06)', padding: isMobile ? '24px 24px' : isTablet ? '28px 44px' : '32px 64px', display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 0, justifyContent: 'space-between' }}>
        <Wordmark size={16} style={{ opacity: 0.4 }} />
        <div style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300, fontSize: 11, color: 'rgba(237,230,214,0.15)', letterSpacing: '0.06em' }}>Inspire. Entertain. Provoke.</div>
        <div style={{ display: 'flex', gap: isMobile ? 16 : 24, flexWrap: 'wrap' }}>
          {['About', 'Press', 'Careers', 'Privacy', 'Terms'].map(item => (
            <a key={item} href="#" style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 400, fontSize: 10, letterSpacing: '0.06em', color: 'rgba(237,230,214,0.25)', textDecoration: 'none' }}>{item}</a>
          ))}
        </div>
      </footer>
    </main>
  );
}
