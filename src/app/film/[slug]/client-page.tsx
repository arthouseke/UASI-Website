'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { Play, Plus, Check, ArrowLeft, Film, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { getFilmBySlug, getAllFilms, getCollections } from '@/lib/films';
import type { Film as FilmType } from '@/lib/allFilms';
import Wordmark from '@/components/Wordmark';
import { useWindowWidth } from '@/lib/data';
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

  const w = useWindowWidth();
  const isMobile = w < 768;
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
    return <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading&hellip;</div>;
  }

  if (!film) {
    return <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Film not found</div>;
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
    <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", opacity: loaded ? 1 : 0, transition: 'opacity 0.4s ease' }}>
      {/* Hero */}
      <div style={{ position: 'relative', minHeight: '100vh', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          <img src={film.hero} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%', filter: 'brightness(0.5) saturate(0.7)' }} />
        </div>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, #050505 0%, rgba(17,17,17,0.6) 30%, transparent 60%)' }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', background: 'linear-gradient(to top, #050505 0%, transparent 100%)' }} />

        <div style={{ position: 'absolute', left: isMobile ? 16 : 24, right: isMobile ? 16 : 24, top: 16, zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Wordmark size={18} />
          <button onClick={() => router.back()}
            style={{ display: 'flex', alignItems: 'center', gap: 7, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 2, cursor: 'pointer', color: 'rgba(237,230,214,0.7)', padding: '8px 14px', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif" }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(237,230,214,0.2)'; e.currentTarget.style.color = '#EDE6D6'; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(237,230,214,0.7)'; }}>
            <ArrowLeft size={13} /> Back
          </button>
        </div>

        <div style={{ position: 'absolute', bottom: 0, left: isMobile ? 24 : 48, right: isMobile ? 24 : '40%', maxWidth: 680, paddingBottom: isMobile ? 32 : 48,
          opacity: loaded ? 1 : 0, transform: loaded ? 'translateY(0)' : 'translateY(20px)', transition: 'opacity 0.6s ease, transform 0.6s ease', transitionDelay: '0.15s' }}>
          {film.arthouse && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', background: 'rgba(155,160,172,0.15)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 1, marginBottom: 12 }}>
              <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif" }}>Arthouse Pick</span>
            </div>
          )}
          <h1 style={{ margin: '0 0 8px', fontSize: isMobile ? 32 : 52, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.03em', lineHeight: 0.92, textTransform: 'uppercase', textShadow: '0 4px 32px rgba(0,0,0,0.5)', fontFamily: "'Syne', sans-serif" }}>{film.title}</h1>
          <div style={{ display: 'flex', gap: 0, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
            {[film.year, runtime, film.rating, film.resolution, film.audio].filter(Boolean).map((item, i, arr) => (
              <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
                <span style={{ fontSize: 12, color: 'rgba(237,230,214,0.55)', letterSpacing: '0.04em', fontFamily: "'Hanken Grotesk', sans-serif" }}>{item}</span>
                {i < arr.length - 1 && <span style={{ display: 'inline-block', width: 1, height: 10, background: 'rgba(255,255,255,0.18)', margin: '0 12px' }} />}
              </span>
            ))}
          </div>
          <p style={{ fontSize: 14, color: 'rgba(237,230,214,0.7)', lineHeight: 1.6, margin: '0 0 20px', maxWidth: 520, fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 300 }}>{film.synopsis}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button onClick={() => router.push(`/watch/${film.id}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '11px 28px', background: '#E8362F', border: '1px solid #E8362F', borderRadius: 2, fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: '#050505', textTransform: 'uppercase', cursor: 'pointer' }}
              onMouseEnter={e => { e.currentTarget.style.background = '#8a0021'; e.currentTarget.style.borderColor = '#8a0021'; }}
              onMouseLeave={e => { e.currentTarget.style.background = '#E8362F'; e.currentTarget.style.borderColor = '#E8362F'; }}>
              <Play size={14} fill="#EDE6D6" color="#EDE6D6" /> Watch Now
            </button>
            <button onClick={() => film.trailerUrl && openPlayer(film.trailerUrl, `${film.title} — Official Trailer`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 20px', background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 2, fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 600, fontSize: 11, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.7)', textTransform: 'uppercase', cursor: film.trailerUrl ? 'pointer' : 'default' }}>
              <Film size={13} /> Trailer
            </button>
            <button onClick={toggleWatchlist} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 20px', background: added ? 'rgba(45,95,232,0.15)' : 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)', border: added ? '1px solid rgba(45,95,232,0.4)' : '1px solid rgba(255,255,255,0.15)', borderRadius: 2, fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 600, fontSize: 11, letterSpacing: '0.1em', color: added ? '#2D5FE8' : 'rgba(237,230,214,0.7)', textTransform: 'uppercase', cursor: 'pointer' }}>
              {added ? <Check size={13} /> : <Plus size={13} />} {added ? 'In My List' : 'Watchlist'}
            </button>
          </div>
        </div>
      </div>

      {/* Tab Bar */}
      <div style={{ position: 'sticky', top: 0, zIndex: 20, display: 'flex', gap: 0, padding: isMobile ? '0 24px' : '0 48px', borderBottom: '1px solid rgba(255,255,255,0.06)', height: 44, alignItems: 'center', background: 'rgba(17,17,17,0.92)', backdropFilter: 'blur(14px)' }}>
        {tabs.map(t => {
          const active = tab === t.key;
          return (
            <button key={t.key} disabled={t.disabled} onClick={() => setTab(t.key)}
              style={{ position: 'relative', padding: '0 24px', height: '100%', background: 'none', border: 'none', cursor: t.disabled ? 'default' : 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', color: t.disabled ? 'rgba(237,230,214,0.15)' : active ? '#EDE6D6' : 'rgba(237,230,214,0.4)' }}>
              {t.label}
              {active && <div style={{ position: 'absolute', bottom: 0, left: '20%', right: '20%', height: 2, background: '#E8362F' }} />}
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
              <div style={{ width: 3, height: 24, background: '#E8362F' }} />
              <span style={{ fontSize: 9, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>If This Stayed With You...</span>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.2), transparent)' }} />
            </div>
            <div style={{ position: 'relative' }}>
              <div ref={scrollRef} style={{ display: 'flex', gap: 16, overflow: isMobile ? 'auto' : 'hidden', scrollBehavior: 'smooth', paddingBottom: 8, scrollbarWidth: 'none' }}>
                {recommendations.map((f, i) => (
                  <div key={f.id} onClick={() => router.push(`/film/${f.id}`)} onMouseEnter={() => setHoveredSuggested(i)} onMouseLeave={() => setHoveredSuggested(null)}
                    style={{ flexShrink: 0, width: 280, cursor: 'pointer', transition: 'transform 0.2s', transform: hoveredSuggested === i ? 'translateY(-4px)' : 'none' }}>
                    <div style={{ width: 280, height: 158, overflow: 'hidden', border: hoveredSuggested === i ? '1px solid rgba(45,95,232,0.6)' : '1px solid rgba(255,255,255,0.07)', boxShadow: hoveredSuggested === i ? '0 8px 24px rgba(0,0,0,0.6)' : '0 2px 8px rgba(0,0,0,0.4)', transition: 'all 0.2s' }}>
                      <img src={f.hero} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s, filter 0.3s', transform: hoveredSuggested === i ? 'scale(1.04)' : 'scale(1)', filter: hoveredSuggested === i ? 'brightness(1)' : 'brightness(0.75)' }} />
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: hoveredSuggested === i ? '#E8362F' : '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}>{f.title}</div>
                      <div style={{ fontSize: 10, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}>{f.year} · {f.genres?.[0] || ''}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button onClick={() => shiftSuggested(-1)}
                  style={{ width: 36, height: 36, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(237,230,214,0.6)' }}>
                  <ChevronLeft size={16} />
                </button>
                <button onClick={() => shiftSuggested(1)}
                  style={{ width: 36, height: 36, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(237,230,214,0.6)' }}>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'extras' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
              <div style={{ width: 3, height: 24, background: '#E8362F' }} />
              <span style={{ fontSize: 9, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>Extras — Behind the Scenes & More</span>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.2), transparent)' }} />
            </div>

            {trailerUrl && (
              <button onClick={() => openPlayer(trailerUrl, `${film.title} — Official Trailer`)}
                style={{ display: 'flex', alignItems: 'center', gap: 16, width: '100%', maxWidth: 560, marginBottom: 24, padding: 0, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 2, cursor: 'pointer', textAlign: 'left', transition: 'border-color 0.2s' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(45,95,232,0.6)'; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.09)'; }}>
                <div style={{ width: 100, height: 56, background: 'linear-gradient(135deg, #E8362F, #8a0021)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Play size={20} fill="#EDE6D6" color="#EDE6D6" />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif" }}>Official Trailer</div>
                  <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', fontFamily: "'Hanken Grotesk', sans-serif" }}>Watch the trailer for {film.title}</div>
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
                      <div style={{ position: 'relative', width: '100%', aspectRatio: '3/2', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.02)' }}>
                        {thumb ? <img src={thumb} alt={item.label || `Extra ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (
                          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(237,230,214,0.3)', background: 'linear-gradient(135deg, #1a1a1a, #242424)' }}>
                            <Film size={22} />
                          </div>
                        )}
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.35)' }}>
                          <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(232,54,47,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Play size={18} fill="#EDE6D6" color="#EDE6D6" />
                          </div>
                        </div>
                        <div style={{ position: 'absolute', top: 8, left: 8, padding: '2px 8px', background: 'rgba(0,0,0,0.65)', fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(237,230,214,0.8)', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 1 }}>
                          {item.kind}{isLink ? ' · link' : ''}
                        </div>
                      </div>
                      <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}>{item.label || `Extra ${i + 1}`}</div>
                        {isLink && <ExternalLink size={13} color="rgba(237,230,214,0.4)" />}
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
                  <div style={{ width: 3, height: 24, background: '#E8362F' }} />
                  <span style={{ fontSize: 9, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>Cast</span>
                  <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.2), transparent)' }} />
                  <span style={{ fontSize: 10, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}>{film.cast.length}</span>
                </div>
                <div style={{ position: 'relative' }}>
                  <div ref={castRef} style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
                    {film.cast.map((member, i) => (
                      <div key={i} onMouseEnter={() => setHoveredCast(i)} onMouseLeave={() => setHoveredCast(null)}
                        style={{ flexShrink: 0, width: isMobile ? 130 : 150, cursor: 'pointer', transition: 'transform 0.25s ease', transform: hoveredCast === i ? 'translateY(-4px)' : 'none' }}>
                        <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredCast === i ? '1.5px solid rgba(45,95,232,0.6)' : '1px solid rgba(255,255,255,0.06)', transition: 'border 0.25s', boxShadow: hoveredCast === i ? '0 8px 30px rgba(0,0,0,0.5)' : '0 2px 8px rgba(0,0,0,0.2)' }}>
                          {member.photoUrl
                            ? <img src={member.photoUrl} alt={member.person} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: hoveredCast === i ? 'scale(1.06)' : 'scale(1)' }} />
                            : <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #E8362F 0%, #2a1a00 60%, #E8362F 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 32, fontWeight: 700, color: '#EDE6D6' }}>{member.person.charAt(0)}</span></div>}
                        </div>
                        <div style={{ marginTop: 8, paddingLeft: 2 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: hoveredCast === i ? '#2D5FE8' : '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif", transition: 'color 0.2s' }}>{member.person}</div>
                          {member.character && <div style={{ fontSize: 9, color: 'rgba(237,230,214,0.35)', fontFamily: "'Hanken Grotesk', sans-serif", marginTop: 2, fontStyle: 'italic' }}>{member.character}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                  {!isMobile && (
                    <>
                      <button onClick={() => castRef.current?.scrollBy({ left: -166, behavior: 'smooth' })}
                        style={{ position: 'absolute', left: 4, top: 'calc(50% - 45px)', zIndex: 5, width: 36, height: 36, background: 'rgba(17,17,17,0.65)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#EDE6D6' }}>
                        <ChevronLeft size={18} />
                      </button>
                      <button onClick={() => castRef.current?.scrollBy({ left: 166, behavior: 'smooth' })}
                        style={{ position: 'absolute', right: 4, top: 'calc(50% - 45px)', zIndex: 5, width: 36, height: 36, background: 'rgba(17,17,17,0.65)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#EDE6D6' }}>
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
                  <div style={{ width: 3, height: 24, background: '#E8362F' }} />
                  <span style={{ fontSize: 9, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>Crew</span>
                  <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.2), transparent)' }} />
                  <span style={{ fontSize: 10, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}>{film.crew.length}</span>
                </div>
                <div style={{ position: 'relative' }}>
                  <div ref={crewRef} style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
                    {film.crew.map((member, i) => (
                      <div key={i} onMouseEnter={() => setHoveredCrew(i)} onMouseLeave={() => setHoveredCrew(null)}
                        style={{ flexShrink: 0, width: isMobile ? 130 : 150, cursor: 'pointer', transition: 'transform 0.25s ease', transform: hoveredCrew === i ? 'translateY(-4px)' : 'none' }}>
                        <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredCrew === i ? '1.5px solid rgba(45,95,232,0.6)' : '1px solid rgba(255,255,255,0.06)', transition: 'border 0.25s', boxShadow: hoveredCrew === i ? '0 8px 30px rgba(0,0,0,0.5)' : '0 2px 8px rgba(0,0,0,0.2)' }}>
                          {member.photoUrl
                            ? <img src={member.photoUrl} alt={member.person} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s', transform: hoveredCrew === i ? 'scale(1.06)' : 'scale(1)' }} />
                            : <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #E8362F 0%, #2a1a00 60%, #E8362F 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 32, fontWeight: 700, color: '#EDE6D6' }}>{member.person.charAt(0)}</span></div>}
                        </div>
                        <div style={{ marginTop: 8, paddingLeft: 2 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: hoveredCrew === i ? '#E8362F' : '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif", transition: 'color 0.2s' }}>{member.person}</div>
                          <div style={{ fontSize: 9, color: 'rgba(237,230,214,0.35)', fontFamily: "'Hanken Grotesk', sans-serif", marginTop: 2, fontStyle: 'italic' }}>{member.role}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {!isMobile && (
                    <>
                      <button onClick={() => crewRef.current?.scrollBy({ left: -166, behavior: 'smooth' })}
                        style={{ position: 'absolute', left: 4, top: 'calc(50% - 45px)', zIndex: 5, width: 36, height: 36, background: 'rgba(17,17,17,0.65)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#EDE6D6' }}>
                        <ChevronLeft size={18} />
                      </button>
                      <button onClick={() => crewRef.current?.scrollBy({ left: 166, behavior: 'smooth' })}
                        style={{ position: 'absolute', right: 4, top: 'calc(50% - 45px)', zIndex: 5, width: 36, height: 36, background: 'rgba(17,17,17,0.65)', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#EDE6D6' }}>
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
              <div style={{ width: 3, height: 24, background: '#E8362F' }} />
              <span style={{ fontSize: 9, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>Synopsis</span>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.2), transparent)' }} />
            </div>
            <p style={{ fontSize: 14, color: 'rgba(237,230,214,0.7)', lineHeight: 1.85, margin: '0 0 24px', maxWidth: 720 }}>{film.synopsis}</p>

            {film.curatorNote && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
                  <div style={{ width: 3, height: 24, background: '#E8362F' }} />
                  <span style={{ fontSize: 9, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700 }}>Why This Film Matters</span>
                  <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.2), transparent)' }} />
                </div>
                <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.55)', lineHeight: 1.8, margin: '0 0 24px', fontStyle: 'italic', maxWidth: 720 }}>{film.curatorNote}</p>
              </>
            )}

            {features.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', fontWeight: 600, marginBottom: 10 }}>Featured In</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {features.map(name => (
                    <span key={name} style={{ padding: '6px 14px', background: 'rgba(155,160,172,0.08)', border: '1px solid rgba(155,160,172,0.25)', fontFamily: "'Big Shoulders', sans-serif", fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#9BA0AC', fontWeight: 600 }}>{name}</span>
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
                  <div style={{ fontFamily: "'Big Shoulders', sans-serif", fontSize: 11, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', fontWeight: 600, marginBottom: 4 }}>{item.label}</div>
                  <div style={{ fontSize: 13, color: '#9BA0AC', fontWeight: 300 }}>{item.value}</div>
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
