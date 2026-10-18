'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { Play, Plus, Check, ArrowLeft, Film, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { getFilmBySlug, getAllFilms, getCollections } from '@/lib/films';
import type { Film as FilmType } from '@/lib/allFilms';
import SiteHeader, { HEADER_HEIGHT } from '@/components/chrome/SiteHeader';
import { alpha, font, radius, token } from '@/lib/tokens';
import { useBreakpoint } from '@/lib/data';
import { createClient } from '@/lib/supabase/client';
import { legacyToExtras } from '@/lib/media';
import MediaPlayerModal from '@/components/media/MediaPlayerModal';

const formatRuntime = (m?: number): string => {
  if (!m) return '';
  const h = Math.floor(m / 60);
  const min = m % 60;
  return h ? `${h}h ${min}m` : `${min}m`;
};

type Tab = 'suggested' | 'extras' | 'crew' | 'details';

export default function FilmDetailClient() {
  const router = useRouter();
  const params = useParams();
  const slug = params?.slug as string;
  const [film, setFilm] = useState<FilmType | null>(null);
  const [recommendations, setRecommendations] = useState<FilmType[]>([]);
  const [features, setFeatures] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const { isMobile } = useBreakpoint();
  const [added, setAdded] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>('suggested');
  const [player, setPlayer] = useState<{ url: string; title: string } | null>(null);
  const [hoveredSuggested, setHoveredSuggested] = useState<number | null>(null);
  const [suggestedOffset, setSuggestedOffset] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const castRef = useRef<HTMLDivElement>(null);
  const crewRef = useRef<HTMLDivElement>(null);
  const [hoveredCast, setHoveredCast] = useState<number | null>(null);
  const [hoveredCrew, setHoveredCrew] = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      if (!slug) { setLoading(false); return; }
      const f = await getFilmBySlug(slug);
      if (!f) { setLoading(false); return; }
      setFilm(f);
      const allFilms = await getAllFilms();
      const recs = allFilms
        .filter(x => x.id !== f.id)
        .map(x => ({ film: x, score: (x.genres?.filter(g => f.genres?.includes(g)).length || 0) * 3 + (x.director === f.director ? 3 : 0) + (x.year?.slice(0, 3) === f.year?.slice(0, 3) ? 1 : 0) + (x.language === f.language ? 1 : 0) + (x.arthouse === f.arthouse ? 1 : 0) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 6)
        .map(item => item.film);
      setRecommendations(recs);
      const cols = await getCollections();
      const filmFeatures = cols.filter(c => c.films.some(cf => cf.title === f.title)).map(c => c.name);
      setFeatures(filmFeatures);
      setLoading(false);
    }
    load();
  }, [slug]);

  useEffect(() => {
    requestAnimationFrame(() => setLoaded(true));
    if (!film) return;
    try { const stored = JSON.parse(localStorage.getItem('arthouse_watchlist') || '[]'); setAdded(stored.some((f: any) => f.id === film.id)); } catch { setAdded(false); }
  }, [film?.id]);

  if (loading) {
    return <div style={{ minHeight: '100vh', background: token.bg, color: token.text, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading&hellip;</div>;
  }

  if (!film) {
    return <div style={{ minHeight: '100vh', background: token.bg, color: token.text, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Film not found</div>;
  }

  const runtime = formatRuntime(film.runtime);
  const trailerUrl = film.trailerUrl;
  const extras = film.extras && film.extras.length ? film.extras : legacyToExtras(film.bts);
  const hasExtras = extras.length > 0 || !!trailerUrl;

  const openPlayer = (url: string, title: string) => setPlayer({ url, title });

  const shiftSuggested = (dir: number) => {
    const next = suggestedOffset + dir;
    if (next < 0 || next > Math.max(0, recommendations.length - 1)) return;
    setSuggestedOffset(next);
    scrollRef.current?.scrollTo({ left: next * 300, behavior: 'smooth' });
  };

  const toggleWatchlist = async () => {
    try {
      const stored = JSON.parse(localStorage.getItem('arthouse_watchlist') || '[]');
      const willAdd = !added;
      if (willAdd) { stored.push(film); localStorage.setItem('arthouse_watchlist', JSON.stringify(stored)); }
      else { localStorage.setItem('arthouse_watchlist', JSON.stringify(stored.filter((f: any) => f.id !== film.id))); }
      setAdded(willAdd);
      const { data: { user } } = await createClient().auth.getUser();
      if (user) {
        await fetch('/api/watchlist', {
          method: willAdd ? 'POST' : 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ film_id: film.id }),
        });
      }
    } catch {}
  };

  const tabs: { key: Tab; label: string; disabled?: boolean }[] = [
    { key: 'suggested', label: 'Suggested' },
    { key: 'extras', label: 'Extras', disabled: !hasExtras },
    { key: 'crew', label: 'Cast & Crew', disabled: film.crew.length === 0 && film.cast.length === 0 },
    { key: 'details', label: 'Details' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: token.bg, color: token.text, fontFamily: font.body, paddingTop: HEADER_HEIGHT, opacity: loaded ? 1 : 0, transition: 'opacity 0.4s ease' }}>
      <SiteHeader />
      {/* Hero */}
      <div style={{ position: 'relative', minHeight: '100vh', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          <img src={film.hero} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%', filter: 'brightness(0.5) saturate(0.7)' }} />
        </div>
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(90deg, ${token.bg} 0%, ${alpha(token.surface, 0.6)} 30%, transparent 60%)` }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', background: `linear-gradient(to top, ${token.bg} 0%, transparent 100%)` }} />

        <div style={{ position: 'absolute', left: isMobile ? 16 : 24, right: isMobile ? 16 : 24, top: 16, zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
          <button onClick={() => router.back()}
            style={{ display: 'flex', alignItems: 'center', gap: 7, background: alpha(token.bg, 0.4), backdropFilter: 'blur(8px)', border: `1px solid ${alpha(token.muted, 0.3)}`, borderRadius: radius.md, cursor: 'pointer', color: alpha(token.text, 0.7), padding: '8px 14px', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: font.body }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = alpha(token.text, 0.2); e.currentTarget.style.color = token.text; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = alpha(token.muted, 0.3); e.currentTarget.style.color = alpha(token.text, 0.7); }}>
            <ArrowLeft size={13} /> Back
          </button>
        </div>

        <div style={{ position: 'absolute', bottom: 0, left: isMobile ? 24 : 48, right: isMobile ? 24 : '40%', maxWidth: 680, paddingBottom: isMobile ? 32 : 48,
          opacity: loaded ? 1 : 0, transform: loaded ? 'translateY(0)' : 'translateY(20px)', transition: 'opacity 0.6s ease, transform 0.6s ease', transitionDelay: '0.15s' }}>
          {film.arthouse && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', background: alpha(token.muted, 0.15), border: `1px solid ${alpha(token.muted, 0.3)}`, borderRadius: 1, marginBottom: 12 }}>
              <span style={{ fontSize: 9, letterSpacing: '0.16em', color: token.accent, textTransform: 'uppercase', fontWeight: 600, fontFamily: font.body }}>Arthouse Pick</span>
            </div>
          )}
          <h1 style={{ margin: '0 0 8px', fontSize: isMobile ? 32 : 52, fontWeight: 800, color: token.text, letterSpacing: '-0.03em', lineHeight: 0.92, textTransform: 'uppercase', fontFamily: font.display }}>{film.title}</h1>
          <div style={{ display: 'flex', gap: 0, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
            {[film.year, runtime, film.rating, film.resolution, film.audio].filter(Boolean).map((item, i, arr) => (
              <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
                <span style={{ fontSize: 12, color: alpha(token.text, 0.55), letterSpacing: '0.04em', fontFamily: font.body }}>{item}</span>
                {i < arr.length - 1 && <span style={{ display: 'inline-block', width: 1, height: 10, background: alpha(token.text, 0.18), margin: '0 12px' }} />}
              </span>
            ))}
          </div>
          <p style={{ fontSize: 14, color: alpha(token.text, 0.7), lineHeight: 1.6, margin: '0 0 20px', maxWidth: 520, fontFamily: font.body, fontWeight: 300 }}>{film.synopsis}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button onClick={() => router.push(`/watch/${film.id}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '11px 28px', background: token.accent, border: `1px solid ${token.accent}`, borderRadius: radius.md, fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: token.text, textTransform: 'uppercase', cursor: 'pointer' }}
              onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; }}
              onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}>
              <Play size={14} fill={token.text} color={token.text} /> Watch Now
            </button>
            <button onClick={() => film.trailerUrl && openPlayer(film.trailerUrl, `${film.title} — Official Trailer`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 20px', background: alpha(token.bg, 0.4), backdropFilter: 'blur(8px)', border: `1px solid ${alpha(token.text, 0.15)}`, borderRadius: radius.md, fontFamily: font.body, fontWeight: 600, fontSize: 11, letterSpacing: '0.1em', color: alpha(token.text, 0.7), textTransform: 'uppercase', cursor: film.trailerUrl ? 'pointer' : 'default' }}>
              <Film size={13} /> Trailer
            </button>
            <button onClick={toggleWatchlist} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 20px', background: added ? alpha(token.apparatus, 0.15) : alpha(token.bg, 0.4), backdropFilter: 'blur(8px)', border: added ? `1px solid ${alpha(token.apparatus, 0.4)}` : `1px solid ${alpha(token.text, 0.15)}`, borderRadius: radius.md, fontFamily: font.body, fontWeight: 600, fontSize: 11, letterSpacing: '0.1em', color: added ? token.apparatus : alpha(token.text, 0.7), textTransform: 'uppercase', cursor: 'pointer' }}>
              {added ? <Check size={13} /> : <Plus size={13} />} {added ? 'In My List' : 'Watchlist'}
            </button>
          </div>
        </div>
      </div>

      {/* Tab Bar */}
      <div style={{ position: 'sticky', top: HEADER_HEIGHT, zIndex: 20, display: 'flex', gap: 0, padding: isMobile ? '0 24px' : '0 48px', borderBottom: `1px solid ${alpha(token.text, 0.06)}`, height: 44, alignItems: 'center', background: alpha(token.bg, 0.92), backdropFilter: 'blur(14px)' }}>
        {tabs.map(t => {
          const active = tab === t.key;
          return (
            <button key={t.key} disabled={t.disabled} onClick={() => setTab(t.key)}
              style={{ position: 'relative', padding: '0 24px', height: '100%', background: 'none', border: 'none', cursor: t.disabled ? 'default' : 'pointer', fontFamily: font.body, fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', color: t.disabled ? alpha(token.text, 0.15) : active ? token.text : alpha(token.text, 0.4) }}>
              {t.label}
              {active && <div style={{ position: 'absolute', bottom: 0, left: '20%', right: '20%', height: 2, background: token.accent }} />}
            </button>
          );
        })}
        <div style={{ flex: 1 }} />
      </div>

      {/* Tab Content */}
      <div style={{ padding: isMobile ? '24px 24px' : '24px 48px' }}>
        {tab === 'suggested' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
              <div style={{ width: 3, height: 24, background: token.accent }} />
              <span style={{ fontSize: 9, letterSpacing: '0.18em', color: token.accent, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body }}>If This Stayed With You...</span>
              <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, ${alpha(token.muted, 0.2)}, transparent)` }} />
            </div>
            <div style={{ position: 'relative' }}>
              <div ref={scrollRef} style={{ display: 'flex', gap: 16, overflow: isMobile ? 'auto' : 'hidden', scrollBehavior: 'smooth', paddingBottom: 8, scrollbarWidth: 'none' }}>
                {recommendations.map((f, i) => (
                  <div key={f.id} onClick={() => router.push(`/film/${f.id}`)} onMouseEnter={() => setHoveredSuggested(i)} onMouseLeave={() => setHoveredSuggested(null)}
                    style={{ flexShrink: 0, width: 280, cursor: 'pointer', transition: 'transform 0.2s', transform: hoveredSuggested === i ? 'translateY(-4px)' : 'none' }}>
                    <div style={{ width: 280, height: 158, overflow: 'hidden', border: hoveredSuggested === i ? `1px solid ${alpha(token.apparatus, 0.6)}` : `1px solid ${alpha(token.text, 0.07)}`, boxShadow: hoveredSuggested === i ? `0 8px 24px ${alpha(token.bg, 0.6)}` : 'none', transition: 'all 0.2s' }}>
                      <img src={f.hero} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s', transform: hoveredSuggested === i ? 'scale(1.04)' : 'scale(1)' }} />
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: hoveredSuggested === i ? token.accent : token.muted, fontFamily: font.body }}>{f.title}</div>
                      <div style={{ fontSize: 10, color: token.muted, fontFamily: font.body }}>{f.year} · {f.genres?.[0] || ''}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button onClick={() => shiftSuggested(-1)}
                  style={{ width: 36, height: 36, background: alpha(token.muted, 0.06), border: `1px solid ${alpha(token.text, 0.1)}`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: alpha(token.text, 0.6) }}>
                  <ChevronLeft size={16} />
                </button>
                <button onClick={() => shiftSuggested(1)}
                  style={{ width: 36, height: 36, background: alpha(token.muted, 0.06), border: `1px solid ${alpha(token.text, 0.1)}`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: alpha(token.text, 0.6) }}>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'extras' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
              <div style={{ width: 3, height: 24, background: token.accent }} />
              <span style={{ fontSize: 9, letterSpacing: '0.18em', color: token.accent, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body }}>Extras — Behind the Scenes & More</span>
              <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, ${alpha(token.muted, 0.2)}, transparent)` }} />
            </div>

            {trailerUrl && (
              <button onClick={() => openPlayer(trailerUrl, `${film.title} — Official Trailer`)}
                style={{ display: 'flex', alignItems: 'center', gap: 16, width: '100%', maxWidth: 560, marginBottom: 24, padding: 0, background: alpha(token.text, 0.03), border: `1px solid ${alpha(token.muted, 0.3)}`, borderRadius: radius.md, cursor: 'pointer', textAlign: 'left', transition: 'border-color 0.2s' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = alpha(token.apparatus, 0.6); }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = alpha(token.muted, 0.3); }}>
                <div style={{ width: 100, height: 56, background: `linear-gradient(135deg, ${token.accent}, ${alpha(token.accent, 0.5)})`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Play size={20} fill={token.text} color={token.text} />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: token.text, fontFamily: font.body }}>Official Trailer</div>
                  <div style={{ fontSize: 11, color: alpha(token.text, 0.45), fontFamily: font.body }}>Watch the trailer for {film.title}</div>
                </div>
              </button>
            )}

            {extras.length > 0 && (
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {extras.map((item, i) => {
                  const thumb = item.thumbnail || '';
                  const isLink = item.source === 'link';
                  return (
                    <button key={item.id || i} onClick={() => openPlayer(item.url, item.label || `Extra ${i + 1}`)}
                      style={{ width: isMobile ? '100%' : 240, maxWidth: 240, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', display: 'block' }}>
                      <div style={{ position: 'relative', width: '100%', aspectRatio: '3/2', overflow: 'hidden', border: `1px solid ${alpha(token.text, 0.07)}`, background: alpha(token.text, 0.02) }}>
                        {thumb ? <img src={thumb} alt={item.label || `Extra ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (
                          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: alpha(token.text, 0.3), background: `linear-gradient(135deg, ${token.surface}, ${token.surface})` }}>
                            <Film size={22} />
                          </div>
                        )}
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: alpha(token.bg, 0.35) }}>
                          <div style={{ width: 44, height: 44, borderRadius: '50%', background: alpha(token.accent, 0.9), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Play size={18} fill={token.text} color={token.text} />
                          </div>
                        </div>
                        <div style={{ position: 'absolute', top: 8, left: 8, padding: '2px 8px', background: alpha(token.bg, 0.65), fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: alpha(token.text, 0.8), fontFamily: font.body, borderRadius: 1 }}>
                          {item.kind}{isLink ? ' · link' : ''}
                        </div>
                      </div>
                      <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: token.muted, fontFamily: font.body }}>{item.label || `Extra ${i + 1}`}</div>
                        {isLink && <ExternalLink size={13} color={alpha(token.text, 0.4)} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'crew' && (
          <div>
            {film.cast.length > 0 && (
              <div style={{ marginBottom: 40 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
                  <div style={{ width: 3, height: 24, background: token.accent }} />
                  <span style={{ fontSize: 9, letterSpacing: '0.18em', color: token.accent, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body }}>Cast</span>
                  <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, ${alpha(token.muted, 0.2)}, transparent)` }} />
                  <span style={{ fontSize: 10, color: token.muted, fontFamily: font.body }}>{film.cast.length}</span>
                </div>
                <div style={{ position: 'relative' }}>
                  <div ref={castRef} style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
                    {film.cast.map((member, i) => (
                      <div key={i} onMouseEnter={() => setHoveredCast(i)} onMouseLeave={() => setHoveredCast(null)}
                        style={{ flexShrink: 0, width: isMobile ? 130 : 150, cursor: 'pointer', transition: 'transform 0.25s ease', transform: hoveredCast === i ? 'translateY(-4px)' : 'none' }}>
                        <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredCast === i ? `1.5px solid ${alpha(token.apparatus, 0.6)}` : `1px solid ${alpha(token.text, 0.06)}`, transition: 'border 0.25s', boxShadow: hoveredCast === i ? `0 8px 30px ${alpha(token.bg, 0.5)}` : 'none' }}>
                          {member.photoUrl
                            ? <img src={member.photoUrl} alt={member.person} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: hoveredCast === i ? 'scale(1.06)' : 'scale(1)' }} />
                            : <div style={{ width: '100%', height: '100%', background: `linear-gradient(135deg, ${token.surface} 0%, ${token.bg} 60%, ${token.surface} 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 32, fontWeight: 700, color: token.text }}>{member.person.charAt(0)}</span></div>}
                        </div>
                        <div style={{ marginTop: 8, paddingLeft: 2 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: hoveredCast === i ? token.apparatus : token.muted, fontFamily: font.body, transition: 'color 0.2s' }}>{member.person}</div>
                          {member.character && <div style={{ fontSize: 9, color: alpha(token.text, 0.35), fontFamily: font.body, marginTop: 2, fontStyle: 'italic' }}>{member.character}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                  {!isMobile && (
                    <>
                      <button onClick={() => castRef.current?.scrollBy({ left: -166, behavior: 'smooth' })}
                        style={{ position: 'absolute', left: 4, top: 'calc(50% - 45px)', zIndex: 5, width: 36, height: 36, background: alpha(token.surface, 0.65), border: `1px solid ${alpha(token.text, 0.1)}`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: token.text }}>
                        <ChevronLeft size={18} />
                      </button>
                      <button onClick={() => castRef.current?.scrollBy({ left: 166, behavior: 'smooth' })}
                        style={{ position: 'absolute', right: 4, top: 'calc(50% - 45px)', zIndex: 5, width: 36, height: 36, background: alpha(token.surface, 0.65), border: `1px solid ${alpha(token.text, 0.1)}`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: token.text }}>
                        <ChevronRight size={18} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            {film.crew.length > 0 && (
              <div style={{ marginBottom: 40 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
                  <div style={{ width: 3, height: 24, background: token.accent }} />
                  <span style={{ fontSize: 9, letterSpacing: '0.18em', color: token.accent, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body }}>Crew</span>
                  <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, ${alpha(token.muted, 0.2)}, transparent)` }} />
                  <span style={{ fontSize: 10, color: token.muted, fontFamily: font.body }}>{film.crew.length}</span>
                </div>
                <div style={{ position: 'relative' }}>
                  <div ref={crewRef} style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
                    {film.crew.map((member, i) => (
                      <div key={i} onMouseEnter={() => setHoveredCrew(i)} onMouseLeave={() => setHoveredCrew(null)}
                        style={{ flexShrink: 0, width: isMobile ? 130 : 150, cursor: 'pointer', transition: 'transform 0.25s ease', transform: hoveredCrew === i ? 'translateY(-4px)' : 'none' }}>
                        <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredCrew === i ? `1.5px solid ${alpha(token.apparatus, 0.6)}` : `1px solid ${alpha(token.text, 0.06)}`, transition: 'border 0.25s', boxShadow: hoveredCrew === i ? `0 8px 30px ${alpha(token.bg, 0.5)}` : 'none' }}>
                          {member.photoUrl
                            ? <img src={member.photoUrl} alt={member.person} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: hoveredCrew === i ? 'scale(1.06)' : 'scale(1)' }} />
                            : <div style={{ width: '100%', height: '100%', background: `linear-gradient(135deg, ${token.surface} 0%, ${token.bg} 60%, ${token.surface} 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 32, fontWeight: 700, color: token.text }}>{member.person.charAt(0)}</span></div>}
                        </div>
                        <div style={{ marginTop: 8, paddingLeft: 2 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: hoveredCrew === i ? token.accent : token.muted, fontFamily: font.body, transition: 'color 0.2s' }}>{member.person}</div>
                          <div style={{ fontSize: 9, color: alpha(token.text, 0.35), fontFamily: font.body, marginTop: 2, fontStyle: 'italic' }}>{member.role}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {!isMobile && (
                    <>
                      <button onClick={() => crewRef.current?.scrollBy({ left: -166, behavior: 'smooth' })}
                        style={{ position: 'absolute', left: 4, top: 'calc(50% - 45px)', zIndex: 5, width: 36, height: 36, background: alpha(token.surface, 0.65), border: `1px solid ${alpha(token.text, 0.1)}`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: token.text }}>
                        <ChevronLeft size={18} />
                      </button>
                      <button onClick={() => crewRef.current?.scrollBy({ left: 166, behavior: 'smooth' })}
                        style={{ position: 'absolute', right: 4, top: 'calc(50% - 45px)', zIndex: 5, width: 36, height: 36, background: alpha(token.surface, 0.65), border: `1px solid ${alpha(token.text, 0.1)}`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: token.text }}>
                        <ChevronRight size={18} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'details' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
              <div style={{ width: 3, height: 24, background: token.accent }} />
              <span style={{ fontSize: 9, letterSpacing: '0.18em', color: token.accent, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body }}>Synopsis</span>
              <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, ${alpha(token.muted, 0.2)}, transparent)` }} />
            </div>
            <p style={{ fontSize: 14, color: alpha(token.text, 0.7), lineHeight: 1.85, margin: '0 0 24px', maxWidth: 720 }}>{film.synopsis}</p>

            {film.curatorNote && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
                  <div style={{ width: 3, height: 24, background: token.accent }} />
                  <span style={{ fontSize: 9, letterSpacing: '0.18em', color: token.accent, textTransform: 'uppercase', fontWeight: 700 }}>Why This Film Matters</span>
                  <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, ${alpha(token.muted, 0.2)}, transparent)` }} />
                </div>
                <p style={{ fontSize: 13, color: alpha(token.text, 0.55), lineHeight: 1.8, margin: '0 0 24px', fontStyle: 'italic', maxWidth: 720 }}>{film.curatorNote}</p>
              </>
            )}

            {features.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', fontWeight: 600, marginBottom: 10 }}>Featured In</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {features.map(name => (
                    <span key={name} style={{ padding: '6px 14px', background: alpha(token.muted, 0.08), border: `1px solid ${alpha(token.muted, 0.25)}`, fontFamily: font.tag, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.muted, fontWeight: 600 }}>{name}</span>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: 12, marginBottom: 16 }}>
              {[
                { label: 'Director', value: film.director },
                { label: 'Country', value: film.originCountry },
                { label: 'Language', value: Array.isArray(film.language) ? film.language.join(', ') : film.language },
                { label: 'Studio', value: film.studio || '—' },
              ].map(item => (
                <div key={item.label}>
                  <div style={{ fontFamily: font.tag, fontSize: 11, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', fontWeight: 600, marginBottom: 4 }}>{item.label}</div>
                  <div style={{ fontSize: 13, color: token.muted, fontWeight: 300 }}>{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {player && <MediaPlayerModal url={player.url} title={player.title} onClose={() => setPlayer(null)} />}
    </div>
  );
}
