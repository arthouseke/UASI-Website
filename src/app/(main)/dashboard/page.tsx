'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Play, ArrowRight } from 'lucide-react';
import { getAllFilms, getCollections, getEditorialSections } from '@/lib/films';
import type { Film } from '@/lib/allFilms';
import type { AppCollection, EditorialSection } from '@/lib/films';
import type { CollectionRef, ScoredFilm, WatchedFilm } from '@/lib/taste';
import { recommendFromTaste } from '@/lib/taste';
import { createClient } from '@/lib/supabase/client';
import SectionHeader from '@/components/ui/SectionHeader';
import PosterCard from '@/components/film/PosterCard';
import { remainingLabel } from '@/lib/resume';
import { palette as p, token as t, alpha, font } from '@/lib/tokens';

function SealMark() {
  return (
    <span
      title="Met the standard"
      style={{ position: 'absolute', top: 8, right: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, borderRadius: '50%', border: `1px dashed ${alpha(t.text, 0.65)}`, color: t.text, fontFamily: font.mono, fontSize: 8, fontWeight: 600, transform: 'rotate(-8deg)', background: alpha(t.bg, 0.6) }}
    >
      OK
    </span>
  );
}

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
  synopsis?: string;
}

const DASH_CSS = `
  .ah-dash-hero { height: 100dvh; }
  .ah-dash-hero-copy { left: 24px; bottom: 84px; }
  .ah-dash-hero-title { font-size: 36px; }
  .ah-dash-hero-body { font-size: 13px; }
  .ah-dash-hero-counter { left: 24px; }
  .ah-dash-hero-dots { right: 24px; }
  .ah-dash-continue { padding: 48px 24px; }
  .ah-dash-taste { padding: 0 24px 56px; }
  .ah-dash-director { padding: 0 24px 64px; }
  .ah-dash-editorial { padding: 0 24px 60px; }
  .ah-dash-vault { padding: 0 24px 84px; }
  .ah-dash-poster { flex-shrink: 0; width: 140px; }
  .ah-dash-film { flex-shrink: 0; width: 140px; }
  .ah-dash-director-grid { display: grid; grid-template-columns: 1fr; gap: 24px; align-items: stretch; }
  .ah-dash-director-title { font-size: 28px; }
  .ah-dash-vault-card { flex-shrink: 0; width: 240px; height: 340px; }
  @media (min-width: 768px) {
    .ah-dash-hero { height: 100vh; }
    .ah-dash-hero-copy { left: 44px; bottom: 96px; }
    .ah-dash-hero-title { font-size: 48px; }
    .ah-dash-hero-body { font-size: 15px; }
    .ah-dash-hero-counter { left: 44px; }
    .ah-dash-hero-dots { right: 44px; }
    .ah-dash-continue { padding: 60px 44px; }
    .ah-dash-taste { padding: 0 44px 64px; }
    .ah-dash-director { padding: 0 44px 72px; }
    .ah-dash-editorial { padding: 0 44px 68px; }
    .ah-dash-vault { padding: 0 44px 92px; }
    .ah-dash-poster { width: 160px; }
    .ah-dash-film { width: 160px; }
    .ah-dash-director-grid { grid-template-columns: 1fr 1fr; gap: 48px; }
    .ah-dash-director-title { font-size: 32px; }
    .ah-dash-vault-card { width: 300px; height: 400px; }
  }
  @media (min-width: 1024px) {
    .ah-dash-hero-copy { left: 64px; bottom: 104px; }
    .ah-dash-hero-title { font-size: 56px; }
    .ah-dash-hero-counter { left: 64px; }
    .ah-dash-hero-dots { right: 64px; }
    .ah-dash-continue { padding: 72px 64px; }
    .ah-dash-taste { padding: 0 64px 68px; }
    .ah-dash-director { padding: 0 64px 80px; }
    .ah-dash-editorial { padding: 0 64px 72px; }
    .ah-dash-vault { padding: 0 64px 100px; }
    .ah-dash-director-title { font-size: 36px; }
  }
`;

export default function DashboardPage() {
  const router = useRouter();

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
    // 30 entries: 10 is plenty for the Continue Watching rail, but the taste
    // row reads the same history to work out what the member actually returns
    // to. One request, one source of truth.
    fetch('/api/watch-history?limit=30').then(r => r.json()).then(d => setHistory(d.history || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const h = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);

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
    // Full Film objects, not a trimmed poster shape: the hero needs the
    // landscape still and the synopsis, and the row needs the portrait.
    return history
      .filter(h => h.progress > 0 && h.progress < 100)
      .map(h => ({ film: films.find(f => f.id === h.film_id), progress: h.progress }))
      .filter((x): x is { film: Film; progress: number } => !!x.film);
  }, [history, films]);

  // "Based on your taste" — the same editorial engine the film page uses, fed
  // by what this member actually watched. No engagement metrics, no popularity,
  // no per-film boost: shared credits, curated collections and genres only.
  const tasteRow = useMemo<ScoredFilm[]>(() => {
    if (films.length === 0 || history.length === 0) return [];
    const byId = new Map(films.map(f => [f.id, f]));
    const watched: WatchedFilm[] = history
      .map(h => ({ film: byId.get(h.film_id) as Film, progress: h.progress }))
      .filter((x): x is WatchedFilm => !!x.film);
    if (watched.length === 0) return [];
    const refs: CollectionRef[] = dbCollections.map(c => ({
      name: c.name,
      slug: c.slug,
      filmIds: c.films.map(f => f.id),
    }));
    return recommendFromTaste(watched, films, refs, { limit: 12 });
  }, [films, history, dbCollections]);

  const heroSlides = useMemo(() => {
    if (continueFilms.length === 0) return HERO_SLIDES;
    const c = continueFilms[0];
    const continueSlide: HeroSlide = {
      id: c.film.id,
      label: 'Continue Watching',
      title: c.film.title,
      // A hero is a landscape frame. The poster belongs in the rail below it, so
      // the continue slide follows the same chain the curated slides use and only
      // falls back to the portrait when the film has no still at all.
      image: c.film.landscapePromo || c.film.landscapeArtwork || c.film.hero || c.film.portrait || '',
      year: c.film.year,
      genre: c.film.genres[0] || '',
      tagline: c.film.tagline || undefined,
      synopsis: c.film.synopsis || undefined,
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
      <div style={{ background: t.bg, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: alpha(t.text, 0.2), fontFamily: font.body, fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </div>
    );
  }

  const active = heroSlides[heroIdxClamped];

  return (
    <div style={{ background: t.bg, minHeight: '100vh' }}>
      <style>{DASH_CSS}</style>
      {/* Auto-cycling hero — slide 1 = continue watching, then admin-curated picks.
          The single client-approved auto-motion surface: gated by prefers-reduced-motion + paused on hover/focus. */}
      {active && (
        <section className="ah-dash-hero" style={{ position: 'relative', minHeight: 560, overflow: 'hidden', background: t.bg }}
          onMouseEnter={() => setHeroPaused(true)} onMouseLeave={() => setHeroPaused(false)}
          onFocusCapture={() => setHeroPaused(true)} onBlurCapture={() => setHeroPaused(false)}>
          {heroSlides.map((s) => (
            <div key={s.id} className="hero-fade" style={{ position: 'absolute', inset: 0, opacity: s.id === active.id ? 1 : 0 }}>
              <img src={s.image} alt={s.title}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.45) saturate(0.85)' }} />
            </div>
          ))}
          <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(110deg, ${alpha(t.bg, 0.72)} 0%, ${alpha(t.bg, 0.22)} 50%, transparent 70%)` }} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '60%', background: `linear-gradient(to top, ${t.bg} 0%, transparent 100%)` }} />

          {/* Progress rail for the continue-watching slide */}
          {active.isContinue && (
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 4, background: alpha(p.newsprint, 0.12), zIndex: 8 }}>
              <div style={{ height: '100%', background: t.apparatus, transform: `scaleX(${Math.min(active.progress || 0, 100) / 100})`, transformOrigin: 'left', transition: 'transform 0.5s ease' }} />
            </div>
          )}

          <div className="ah-dash-hero-copy" style={{ position: 'absolute', maxWidth: 560, zIndex: 5 }}>
            <div style={{ fontSize: 10, letterSpacing: '0.22em', color: t.accent, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body, marginBottom: 10 }}>
              {active.isContinue ? 'Continue Watching' : active.label}
            </div>
            <h1 className="ah-dash-hero-title" style={{ fontFamily: font.display, fontWeight: 800, lineHeight: 0.92, letterSpacing: '-0.03em', color: t.text, margin: '0 0 12px' }}>{active.title}</h1>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 20 }}>
              <span style={{ fontSize: 11, color: alpha(t.text, 0.7), letterSpacing: '0.06em' }}>{active.year}</span>
              <div style={{ width: 16, height: 1, background: t.accent }} />
              <span style={{ fontSize: 11, color: alpha(t.text, 0.7), letterSpacing: '0.06em' }}>{active.genre}</span>
            </div>
            {active.isContinue ? (
              <>
                {/* The remaining time is apparatus, so it is Blue — but Blue at
                    12px on Void is 3.8:1 and fails § 8. At 19px/600 it is WCAG
                    large text (threshold 3:1), so it clears the bar and reads as
                    the status line it is. The progress rail at the foot carries
                    the same state as the second, non-textual cue. */}
                <div style={{ fontFamily: font.mono, fontSize: 19, fontWeight: 600, letterSpacing: '0.08em', color: t.apparatus, textTransform: 'uppercase', marginBottom: 10 }}>
                  {remainingLabel(active.runtime, active.progress) ?? `CONTINUE FROM ${Math.round(active.progress || 0)}%`}
                </div>
                {active.synopsis && (
                  <p
                    className="ah-dash-hero-body"
                    style={{
                      fontFamily: font.body,
                      fontWeight: 300,
                      lineHeight: 1.6,
                      color: alpha(t.text, 0.6),
                      margin: '0 0 18px',
                      maxWidth: 480,
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {active.synopsis}
                  </p>
                )}
              </>
            ) : active.note_mode === 'tagline' ? (
              active.tagline && (
                <p className="ah-dash-hero-body" style={{ fontFamily: font.body, fontWeight: 300, lineHeight: 1.6, color: alpha(t.text, 0.6), margin: '0 0 16px', fontStyle: 'italic', maxWidth: 480 }}>&ldquo;{active.tagline}&rdquo;</p>
              )
            ) : (
              active.note && (
                <>
                  <p className="ah-dash-hero-body" style={{ fontFamily: font.body, fontWeight: 300, lineHeight: 1.6, color: alpha(t.text, 0.6), margin: '0 0 8px', fontStyle: 'italic', maxWidth: 480 }}>&ldquo;{active.note}&rdquo;</p>
                  <div style={{ fontSize: 11, color: alpha(t.text, 0.3), fontFamily: font.body, marginBottom: 16 }}>Curated by {active.curator}</div>
                </>
              )
            )}
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button onClick={() => watch(active.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: t.accent, border: `1px solid ${t.accent}`, padding: '10px 24px', fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: t.bg, textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                <Play size={11} fill={t.bg} color={t.bg} /> {active.isContinue ? 'Resume' : 'Watch now'}
              </button>
              {!active.isContinue && active.note_mode === 'essay' && active.essay_article_id && (
                <button onClick={() => router.push(`/first-draft?article=${active.essay_article_id}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: `1px solid ${alpha(t.text, 0.5)}`, padding: '10px 24px', fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: t.text, textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                  Read Essay
                </button>
              )}
            </div>
          </div>

          {/* Mono counter + clickable segments (interaction only) */}
          <div className="ah-dash-hero-counter" style={{ position: 'absolute', bottom: 24, zIndex: 10, fontFamily: font.mono, fontSize: 11, letterSpacing: '0.14em', color: alpha(t.text, 0.7) }}>
            {String(heroIdxClamped + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')}
          </div>
          <div className="ah-dash-hero-dots" style={{ position: 'absolute', bottom: 28, zIndex: 10, display: 'flex', gap: 6 }}>
            {heroSlides.map((s, i) => (
              <button key={s.id} onClick={() => setHeroIdx(i)} aria-label={`Slide ${i + 1}: ${s.title}`}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 24, height: 24, padding: 0, background: 'none', border: 'none', cursor: 'pointer' }}>
                <span style={{ display: 'block', width: i === heroIdxClamped ? 28 : 14, height: 3, background: i === heroIdxClamped ? t.accent : alpha(t.text, 0.2), transition: 'all 0.3s ease' }} />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Continue Watching row */}
      {continueFilms.length > 0 && (
        <section className="ah-dash-continue">
          <SectionHeader label="Continue Watching" />
          <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
            {continueFilms.slice(0, 10).map(({ film, progress }) => (
              <div key={film.id} className="ah-dash-poster">
                <PosterCard
                  film={{ id: film.id, title: film.title, year: film.year, portrait: film.portrait }}
                  href={`/watch/${film.id}`}
                  width="100%"
                  progress={progress}
                  caption={
                    remainingLabel(film.runtime, progress) ?? `${Math.round(progress)}%`
                  }
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Based on your taste — the same editorial engine as the film page's
          Suggested rail, seeded by what this member actually finished. */}
      {tasteRow.length > 0 && (
        <section className="ah-dash-taste">
          <SectionHeader label="Based on Your Taste" />
          <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
            {tasteRow.map(({ film }) => (
              <div key={film.id} className="ah-dash-poster">
                <PosterCard
                  film={film}
                  href={`/film/${film.id}`}
                  width="100%"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Curated editorial rows (editorial_sections, sort_order) — Filmmaker Highlight (director) + curated/algorithm rows */}
      {sections.map((s) => {
        if (s.section_type === 'director') {
          const featuredFilms = (s.films?.length ? s.films : s.person?.known_for || []).slice(0, 2);
          const personRole = s.person?.role || s.meta.role;
          const personLocation = s.person?.location || s.meta.location;
          return (
            <section key={s.key} className="ah-dash-director">
              <SectionHeader label={s.source === 'algorithm' ? `${s.eyebrow || s.title || 'Filmmaker Highlight'} · Algorithm` : (s.eyebrow || s.title || 'Filmmaker Highlight')} />
              <div className="ah-dash-director-grid">
                {(s.person?.photo_url || s.meta.portrait_url) && (
                  <div style={{ position: 'relative', width: '100%', maxWidth: 420, aspectRatio: '3/4', background: t.bg, border: `1px solid ${t.hairline}` }}>
                    <img src={s.person?.photo_url || s.meta.portrait_url} alt={s.person?.name || s.meta.name || 'Filmmaker'} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.9) saturate(0.9)' }} />
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <h2 className="ah-dash-director-title" style={{ fontFamily: font.display, fontWeight: 800, color: t.text, margin: '0 0 12px', lineHeight: 1.05, letterSpacing: '-0.02em' }}>{s.person?.name || s.meta.name || s.title}</h2>
                  {(personRole || personLocation) && (
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 18, flexWrap: 'wrap' }}>
                      {personRole && <span style={{ fontSize: 11, color: alpha(t.text, 0.7), letterSpacing: '0.06em' }}>{personRole}</span>}
                      {personRole && personLocation && <span style={{ width: 1, height: 12, background: t.accent }} />}
                      {personLocation && <span style={{ fontSize: 11, color: alpha(t.text, 0.7), letterSpacing: '0.06em' }}>{personLocation}</span>}
                    </div>
                  )}
                  {(s.person?.bio || s.meta.bio) && (
                    <p style={{ fontFamily: font.body, fontWeight: 300, fontSize: 13, lineHeight: 1.7, color: alpha(t.text, 0.55), margin: '0 0 22px', maxWidth: 520 }}>{s.person?.bio || s.meta.bio}</p>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: featuredFilms.length ? 28 : 0 }}>
                    <button onClick={() => {
                      const target = s.person?.id || (Number(s.meta.person_id) > 0 ? Number(s.meta.person_id) : null);
                      router.push(target ? `/people/${target}` : `/search?q=${encodeURIComponent(s.person?.name || s.meta.name || s.title)}`);
                    }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: `1px solid ${alpha(t.muted, 0.4)}`, padding: '10px 22px', fontFamily: font.body, fontWeight: 600, fontSize: 10, letterSpacing: '0.08em', color: t.muted, textTransform: 'uppercase', cursor: 'pointer', transition: 'all 0.2s' }}
                      onMouseEnter={e => { e.currentTarget.style.borderColor = t.apparatus; e.currentTarget.style.color = t.text; }}
                      onMouseLeave={e => { e.currentTarget.style.borderColor = alpha(t.muted, 0.4); e.currentTarget.style.color = t.muted; }}>
                      View full profile <ArrowRight size={11} />
                    </button>
                  </div>
                  {featuredFilms.length > 0 && (
                    <div style={{ display: 'flex', gap: 14 }}>
                      {featuredFilms.map(f => (
                        <div key={f.id} role="link" tabIndex={0} onClick={() => watch(f.id)} onKeyDown={(e) => e.key === 'Enter' && watch(f.id)} style={{ width: 120, cursor: 'pointer', flexShrink: 0 }}>
                          <div style={{ position: 'relative', width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: `1px solid ${t.hairline}` }}>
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
          <section key={s.key} className="ah-dash-editorial">
            <SectionHeader label={s.source === 'algorithm' ? `${s.eyebrow || s.title} · Algorithm` : (s.eyebrow || s.title)} />
            <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
              {rowFilms.map(f => (
                <div key={f.id} role="link" tabIndex={0} onClick={() => watch(f.id)} onKeyDown={(e) => e.key === 'Enter' && watch(f.id)} className="ah-dash-film" style={{ cursor: 'pointer' }}>
                  <div style={{ position: 'relative', width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: `1px solid ${alpha(t.text, 0.06)}` }}>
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
        <section className="ah-dash-vault">
          <SectionHeader label="From the Vault" />
          <div style={{ display: 'flex', gap: 18, overflowX: 'auto', paddingBottom: 24, scrollbarWidth: 'none' }}>
            {vaultSlides.map(col => (
              <div key={col.id} role="link" tabIndex={0} onClick={() => router.push(`/browse?collection=${encodeURIComponent(col.slug)}`)} onKeyDown={(e) => e.key === 'Enter' && router.push(`/browse?collection=${encodeURIComponent(col.slug)}`)} className="ah-dash-vault-card" style={{ position: 'relative', overflow: 'hidden', border: `1px solid ${alpha(t.text, 0.06)}`, cursor: 'pointer' }}>
                <img src={col.src} alt={col.alt} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.6) saturate(0.9)' }} />
                <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, transparent 50%, ${t.bg} 100%)` }} />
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
    </div>
  );
}
