'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Play, ArrowRight } from 'lucide-react';
import { useBreakpoint } from '@/lib/data';
import { getAllFilms, getCollections, getEditorialSections } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import type { AppCollection, EditorialSection } from '@/lib/films';
import { createClient } from '@/lib/supabase/client';
import Wordmark from '@/components/Wordmark';
import { palette as p, token as t, alpha, font } from '@/lib/tokens';

function SectionHeader({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
      <div style={{ width: 4, height: 28, background: t.accent, flexShrink: 0 }} />
      <span style={{ fontSize: 13, letterSpacing: '0.18em', color: t.accent, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.3), transparent)' }} />
    </div>
  );
}

function fmtRemaining(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem ? `${h}h ${rem}m` : `${h}h`;
  }
  return `${m}m`;
}

function SealMark() {
  return (
    <span
      title="Met the standard"
      style={{ position: 'absolute', top: 8, right: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, borderRadius: '50%', border: '1px dashed rgba(237,230,214,0.65)', color: t.text, fontFamily: font.mono, fontSize: 8, fontWeight: 600, transform: 'rotate(-8deg)', background: 'rgba(5,5,5,0.6)' }}
    >
      OK
    </span>
  );
}

interface SourceItem { id: number; url: string; title: string; year: string; genre: string; tagline: string; runtime?: number; }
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
  runtime?: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const { isMobile, isTablet } = useBreakpoint();
  const pad = isMobile ? 24 : isTablet ? 44 : 64;

  const [films, setFilms] = useState<Film[]>([]);
  const [loading, setLoading] = useState(true);
  const [configSlides, setConfigSlides] = useState<HeroConfigRow[] | null>(null);
  const [dbCollections, setDbCollections] = useState<AppCollection[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [sections, setSections] = useState<EditorialSection[]>([]);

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
    getEditorialSections().then(setSections).catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data } = await (supabase.from('hero_config') as any).select('*').order('slide_index');
        setConfigSlides(data && data.length > 0 ? data : null);
      } catch {
        setConfigSlides(null);
      }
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
    films.map(f => ({ id: f.id, url: f.portrait, title: f.title, year: f.year, genre: f.genres[0] || '', tagline: f.tagline || '', runtime: f.runtime })),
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
    if (continueFilms.length === 0) return HERO_SLIDES;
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
      runtime: c.film.runtime,
    };
    const rest = HERO_SLIDES.filter(s => s.id !== c.film.id);
    return [continueSlide, ...rest];
  }, [HERO_SLIDES, continueFilms]);

  useEffect(() => {
    if (reducedMotion || heroPaused || heroSlides.length <= 1) return;
    const id = setInterval(() => setHeroIdx(i => (i + 1) % heroSlides.length), 10000);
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
      <main style={{ background: t.bg, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'rgba(237,230,214,0.2)', fontFamily: font.body, fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </main>
    );
  }

  const active = heroSlides[heroIdxClamped];

  return (
    <main style={{ background: t.bg, minHeight: '100vh' }}>
      {/* Auto-cycling hero — slide 1 = continue watching, then admin-curated picks.
          The single client-approved auto-motion surface: gated by prefers-reduced-motion + paused on hover/focus. */}
      {active && (
        <section style={{ position: 'relative', height: isMobile ? '100dvh' : '100vh', minHeight: 560, overflow: 'hidden', background: t.bg }}
          onMouseEnter={() => setHeroPaused(true)} onMouseLeave={() => setHeroPaused(false)}
          onFocusCapture={() => setHeroPaused(true)} onBlurCapture={() => setHeroPaused(false)}>
          {heroSlides.map((s) => (
            <div key={s.id} className="hero-fade" style={{ position: 'absolute', inset: 0, opacity: s.id === active.id ? 1 : 0 }}>
              <img src={s.image} alt={s.title}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.45) saturate(0.85)' }} />
            </div>
          ))}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(110deg, rgba(5,5,5,0.72) 0%, rgba(5,5,5,0.22) 50%, transparent 70%)' }} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '60%', background: 'linear-gradient(to top, #050505 0%, transparent 100%)' }} />

          {/* Progress rail for the continue-watching slide */}
          {active.isContinue && (
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 4, background: alpha(p.newsprint, 0.12), zIndex: 8 }}>
              <div style={{ height: '100%', background: t.apparatus, transform: `scaleX(${Math.min(active.progress || 0, 100) / 100})`, transformOrigin: 'left', transition: 'transform 0.5s ease' }} />
            </div>
          )}

          <div style={{ position: 'absolute', bottom: isMobile ? 84 : isTablet ? 96 : 104, left: pad, maxWidth: 560, zIndex: 5 }}>
            <div style={{ fontSize: 10, letterSpacing: '0.22em', color: t.accent, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body, marginBottom: 10 }}>
              {active.isContinue ? 'Continue Watching' : active.label}
            </div>
            <h1 style={{ fontFamily: font.display, fontWeight: 800, fontSize: isMobile ? 36 : isTablet ? 48 : 56, lineHeight: 0.92, letterSpacing: '-0.03em', color: t.text, margin: '0 0 12px' }}>{active.title}</h1>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 20 }}>
              <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', letterSpacing: '0.06em' }}>{active.year}</span>
              <div style={{ width: 16, height: 1, background: t.accent }} />
              <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', letterSpacing: '0.06em' }}>{active.genre}</span>
            </div>
            {active.isContinue ? (
              <div style={{ fontFamily: font.mono, fontSize: 12, letterSpacing: '0.1em', color: t.apparatus, marginBottom: 16 }}>
                {active.runtime ? `${fmtRemaining(active.runtime * (1 - (active.progress || 0) / 100))} left` : `CONTINUE FROM ${Math.round(active.progress || 0)}%`}
              </div>
            ) : active.note_mode === 'tagline' ? (
              active.tagline && (
                <p style={{ fontFamily: font.body, fontWeight: 300, fontSize: isMobile ? 13 : 15, lineHeight: 1.6, color: 'rgba(237,230,214,0.6)', margin: '0 0 16px', fontStyle: 'italic', maxWidth: 480 }}>&ldquo;{active.tagline}&rdquo;</p>
              )
            ) : (
              active.note && (
                <>
                  <p style={{ fontFamily: font.body, fontWeight: 300, fontSize: isMobile ? 13 : 15, lineHeight: 1.6, color: 'rgba(237,230,214,0.6)', margin: '0 0 8px', fontStyle: 'italic', maxWidth: 480 }}>&ldquo;{active.note}&rdquo;</p>
                  <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)', fontFamily: font.body, marginBottom: 16 }}>— {active.curator}</div>
                </>
              )
            )}
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button onClick={() => watch(active.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: t.accent, border: '1px solid #E8362F', padding: '10px 24px', fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: t.bg, textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                <Play size={11} fill="#050505" color="#050505" /> {active.isContinue ? 'Resume' : 'Watch Now'}
              </button>
              {!active.isContinue && active.note_mode === 'essay' && active.essay_article_id && (
                <button onClick={() => router.push(`/first-draft?article=${active.essay_article_id}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid rgba(237,230,214,0.5)', padding: '10px 24px', fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: t.text, textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                  Read Essay
                </button>
              )}
            </div>
          </div>

          {/* Mono counter + clickable segments (interaction only) */}
          <div style={{ position: 'absolute', bottom: 24, left: pad, zIndex: 10, fontFamily: font.mono, fontSize: 11, letterSpacing: '0.14em', color: 'rgba(237,230,214,0.5)' }}>
            {String(heroIdxClamped + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')}
          </div>
          <div style={{ position: 'absolute', bottom: 28, right: pad, zIndex: 10, display: 'flex', gap: 6 }}>
            {heroSlides.map((s, i) => (
              <button key={s.id} onClick={() => setHeroIdx(i)} aria-label={`Slide ${i + 1}: ${s.title}`}
                style={{ width: i === heroIdxClamped ? 28 : 14, height: 3, background: i === heroIdxClamped ? t.accent : 'rgba(237,230,214,0.2)', border: 'none', cursor: 'pointer', transition: 'all 0.3s ease' }} />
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
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: alpha(p.newsprint, 0.12) }}>
                    <div style={{ height: '100%', background: t.apparatus, width: `${Math.min(progress, 100)}%` }} />
                  </div>
                </div>
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: t.muted, fontFamily: font.body, lineHeight: 1.3 }}>{film.title}</div>
                  <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.08em', color: t.apparatus, marginTop: 3 }}>{film.runtime ? `${fmtRemaining(film.runtime * (1 - progress / 100))} left` : `${Math.round(progress)}%`}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Curated editorial rows (editorial_sections, sort_order) — Filmmaker Highlight (director) + curated/algorithm rows */}
      {sections.map((s) => {
        if (s.section_type === 'director') {
          const featuredFilms = (s.films || []).slice(0, 2);
          return (
            <section key={s.key} style={{ padding: isMobile ? '0 24px 64px' : isTablet ? '0 44px 72px' : '0 64px 80px' }}>
              <SectionHeader label={s.source === 'algorithm' ? `${s.eyebrow || s.title || 'Filmmaker Highlight'} · Algorithm` : (s.eyebrow || s.title || 'Filmmaker Highlight')} />
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? 24 : 48, alignItems: 'stretch' }}>
                {(s.person?.photo_url || s.meta.portrait_url) && (
                  <div style={{ position: 'relative', width: '100%', maxWidth: 420, aspectRatio: '3/4', background: t.bg, border: '1px solid rgba(255,255,255,0.08)' }}>
                    <img src={s.person?.photo_url || s.meta.portrait_url} alt={s.person?.name || s.meta.name || 'Filmmaker'} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.9) saturate(0.9)' }} />
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: isMobile ? 28 : isTablet ? 32 : 36, color: t.text, margin: '0 0 12px', lineHeight: 1.05, letterSpacing: '-0.02em' }}>{s.person?.name || s.meta.name || s.title}</h2>
                  {(s.meta.role || s.meta.location) && (
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 18, flexWrap: 'wrap' }}>
                      {s.meta.role && <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)', letterSpacing: '0.06em' }}>{s.meta.role}</span>}
                      {s.meta.role && s.meta.location && <span style={{ width: 1, height: 12, background: t.accent }} />}
                      {s.meta.location && <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)', letterSpacing: '0.06em' }}>{s.meta.location}</span>}
                    </div>
                  )}
                  {(s.person?.bio || s.meta.bio) && (
                    <p style={{ fontFamily: font.body, fontWeight: 300, fontSize: 13, lineHeight: 1.7, color: 'rgba(237,230,214,0.55)', margin: '0 0 22px', maxWidth: 520 }}>{s.person?.bio || s.meta.bio}</p>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: featuredFilms.length ? 28 : 0 }}>
                    <button onClick={() => router.push(`/search?q=${encodeURIComponent(s.meta.name || s.title)}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid rgba(155,160,172,0.4)', padding: '10px 22px', fontFamily: font.body, fontWeight: 600, fontSize: 10, letterSpacing: '0.08em', color: t.muted, textTransform: 'uppercase', cursor: 'pointer', transition: 'all 0.2s' }}
                      onMouseEnter={e => { e.currentTarget.style.borderColor = t.apparatus; e.currentTarget.style.color = t.text; }}
                      onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(155,160,172,0.4)'; e.currentTarget.style.color = t.muted; }}>
                      View full profile <ArrowRight size={11} />
                    </button>
                  </div>
                  {featuredFilms.length > 0 && (
                    <div style={{ display: 'flex', gap: 14 }}>
                      {featuredFilms.map(f => (
                        <div key={f.id} role="link" tabIndex={0} onClick={() => watch(f.id)} onKeyDown={(e) => e.key === 'Enter' && watch(f.id)} style={{ width: 120, cursor: 'pointer', flexShrink: 0 }}>
                          <div style={{ position: 'relative', width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <img src={f.portrait} alt={f.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            {f.arthouse && <SealMark />}
                          </div>
                          <div style={{ marginTop: 8, fontSize: 11, fontWeight: 600, color: t.muted, fontFamily: font.body, lineHeight: 1.3 }}>{f.title}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        }

        const rowFilms = s.section_type === 'themes'
          ? (s.meta.themes || []).flatMap(t => t.film_ids || []).map((id: number) => films.find(f => f.id === id)).filter(Boolean) as Film[]
          : (s.films || []);
        if (rowFilms.length === 0) return null;
        return (
          <section key={s.key} style={{ padding: isMobile ? '0 24px 60px' : isTablet ? '0 44px 68px' : '0 64px 72px' }}>
            <SectionHeader label={s.source === 'algorithm' ? `${s.eyebrow || s.title} · Algorithm` : (s.eyebrow || s.title)} />
            <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
              {rowFilms.map(f => (
                <div key={f.id} role="link" tabIndex={0} onClick={() => watch(f.id)} onKeyDown={(e) => e.key === 'Enter' && watch(f.id)} style={{ flexShrink: 0, width: isMobile ? 140 : 160, cursor: 'pointer' }}>
                  <div style={{ position: 'relative', width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <img src={f.portrait} alt={f.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    {f.arthouse && <SealMark />}
                  </div>
                  <div style={{ marginTop: 8, fontSize: 11, fontWeight: 600, color: t.muted, fontFamily: font.body, lineHeight: 1.3 }}>{f.title}</div>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      {/* From the Vault — static 300×400 collection poster cards (no hover, no seal) */}
      {vaultSlides.length > 0 && (
        <section style={{ padding: isMobile ? '0 24px 84px' : isTablet ? '0 44px 92px' : '0 64px 100px' }}>
          <SectionHeader label="From the Vault" />
          <div style={{ display: 'flex', gap: 18, overflowX: 'auto', paddingBottom: 24, scrollbarWidth: 'none' }}>
            {vaultSlides.map(col => (
              <div key={col.id} role="link" tabIndex={0} onClick={() => router.push(`/browse?collection=${encodeURIComponent(col.slug)}`)} onKeyDown={(e) => e.key === 'Enter' && router.push(`/browse?collection=${encodeURIComponent(col.slug)}`)} style={{ flexShrink: 0, width: isMobile ? 240 : 300, height: isMobile ? 340 : 400, position: 'relative', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.06)', cursor: 'pointer' }}>
                <img src={col.src} alt={col.alt} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.6) saturate(0.9)' }} />
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, transparent 50%, #050505 100%)' }} />
                <div style={{ position: 'absolute', bottom: 16, left: 16, right: 16 }}>
                  <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 16, color: t.text, lineHeight: 1.15 }}>{col.title}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 24 }}>
            <button onClick={() => router.push('/browse')} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: 'none', padding: '8px 0', fontFamily: font.body, fontWeight: 600, fontSize: 10, letterSpacing: '0.1em', color: t.muted, textTransform: 'uppercase', cursor: 'pointer' }}
              onMouseEnter={e => { e.currentTarget.style.color = t.apparatus; }}
              onMouseLeave={e => { e.currentTarget.style.color = t.muted; }}
              onFocus={(e) => { e.currentTarget.style.color = t.apparatus; }}
              onBlur={(e) => { e.currentTarget.style.color = t.muted; }}>
              Browse the full library <ArrowRight size={11} />
            </button>
          </div>
        </section>
      )}

      <footer style={{ borderTop: '1px solid rgba(255,255,255,0.06)', padding: isMobile ? '24px 24px' : isTablet ? '28px 44px' : '32px 64px', display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 0, justifyContent: 'space-between' }}>
        <Wordmark size={16} style={{ opacity: 0.4 }} />
        <div style={{ fontFamily: font.body, fontWeight: 300, fontSize: 11, color: 'rgba(237,230,214,0.15)', letterSpacing: '0.06em' }}>Inspire. Entertain. Provoke.</div>
        <div style={{ display: 'flex', gap: isMobile ? 16 : 24, flexWrap: 'wrap' }}>
          {['About', 'Press', 'Careers', 'Privacy', 'Terms'].map(item => (
            <a key={item} href="#" style={{ fontFamily: font.body, fontWeight: 400, fontSize: 10, letterSpacing: '0.06em', color: 'rgba(237,230,214,0.25)', textDecoration: 'none' }}>{item}</a>
          ))}
        </div>
      </footer>
    </main>
  );
}
