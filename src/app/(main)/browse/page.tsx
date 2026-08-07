'use client';

import { Suspense, useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from 'next/navigation';
import { Search as SearchIcon, X, ArrowLeft, Bookmark, Award, Sparkles, Clock, Eye } from 'lucide-react';
import { getAllFilms, getCollections } from '@/lib/films';
import { useWindowWidth } from '@/lib/data';
import type { Film } from '@/lib/allFilms';

interface Collection {
  title: string; subtitle: string; description: string; curatorNote: string;
  heroFilm: Film; films: Film[]; slug: string; cover?: string | null;
}

interface Shortcut {
  id: string;
  label: string;
  icon: React.ReactNode;
  description: string;
  getFilms: () => Film[];
}

type Tab = 'discovery' | 'collections' | 'library';

function BrowsePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCollection = searchParams.get('collection');
  const w = useWindowWidth();
  const isMobile = w < 768;
  const pad = isMobile ? 24 : 64;

  const [films, setFilms] = useState<Film[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [allFilms, dbCollections] = await Promise.all([getAllFilms(), getCollections()]);
        setFilms(allFilms);
        const cols: Collection[] = dbCollections.map(c => ({
          title: c.name,
          slug: c.slug,
          subtitle: '',
          description: c.description,
          curatorNote: '',
          heroFilm: c.films[0] || allFilms[0],
          films: c.films,
          cover: c.coverUrl,
        }));
        setCollections(cols);
      } catch {
        setFilms([]);
        setCollections([]);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const [activeTab, setActiveTab] = useState<Tab>('discovery');
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [drillCollection, setDrillCollection] = useState<Collection | null>(null);
  const [drillShortcut, setDrillShortcut] = useState<Shortcut | null>(null);
  const [drillHovered, setDrillHovered] = useState<number | null>(null);

  useEffect(() => {
    if (initialCollection && collections.length > 0 && !drillCollection) {
      const found = collections.find(c => c.slug === initialCollection || c.title === initialCollection);
      if (found) setDrillCollection(found);
    }
  }, [initialCollection, collections, drillCollection]);

  const [filterGenre, setFilterGenre] = useState('');
  const [filterDecade, setFilterDecade] = useState('');
  const [sortBy, setSortBy] = useState('default');
  const [resultsPerPage, setResultsPerPage] = useState(24);

  const genres = useMemo(() => [...new Set(films.flatMap(f => f.genres))].sort(), [films]);
  const decades = useMemo(() => [...new Set(films.map(f => Math.floor(parseInt(f.year) / 10) * 10))].sort(), [films]);

  const SHORTCUTS: Shortcut[] = useMemo(() => [
    {
      id: 'new-this-week', label: 'New This Week', icon: <Sparkles size={20} />,
      description: 'The latest additions to the library',
      getFilms: () => films.filter(f => parseInt(f.year) >= 2022).sort((a, b) => parseInt(b.year) - parseInt(a.year)),
    },
    {
      id: 'arthouse-originals', label: 'Arthouse Originals', icon: <Bookmark size={20} />,
      description: 'Exclusive films produced by Arthouse',
      getFilms: () => films.filter(f => f.arthouse),
    },
    {
      id: 'hidden-gems', label: 'Hidden Gems', icon: <Eye size={20} />,
      description: 'Underappreciated classics waiting to be discovered',
      getFilms: () => films.filter(f => parseInt(f.year) <= 1980 && !f.arthouse),
    },
    {
      id: 'award-winners', label: 'Award Winners', icon: <Award size={20} />,
      description: 'Cinema\'s most celebrated films',
      getFilms: () => films.filter(f => f.awards),
    },
    {
      id: 'leaving-soon', label: 'Leaving Soon', icon: <Clock size={20} />,
      description: 'Catch these before they\'re gone',
      getFilms: () => [],
    },
  ], [films]);

  const filtered = useMemo(() => {
    let list = [...films];
    if (filterGenre) list = list.filter(f => f.genres.includes(filterGenre));
    if (filterDecade) list = list.filter(f => Math.floor(parseInt(f.year) / 10) * 10 === parseInt(filterDecade));
    if (sortBy === 'newest') list.sort((a, b) => parseInt(b.year) - parseInt(a.year));
    else if (sortBy === 'oldest') list.sort((a, b) => parseInt(a.year) - parseInt(b.year));
    else if (sortBy === 'az') list.sort((a, b) => a.title.localeCompare(b.title));
    return list.slice(0, resultsPerPage);
  }, [films, filterGenre, filterDecade, sortBy, resultsPerPage]);

  const drillFilms = drillCollection ? drillCollection.films : drillShortcut ? drillShortcut.getFilms() : [];

  const goToFilm = (film: Film) => router.push(`/film/${film.id}`);

  const handleBackFromDrill = () => {
    setDrillCollection(null);
    setDrillShortcut(null);
  };

  const handleCollection = (c: Collection) => {
    setDrillCollection(c);
    setDrillShortcut(null);
  };

  const handleShortcut = (s: Shortcut) => {
    setDrillShortcut(s);
    setDrillCollection(null);
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'rgba(244,239,231,0.2)', fontFamily: "'Inter', sans-serif", fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </div>
    );
  }

  if (drillCollection || drillShortcut) {
    const drillTitle = drillCollection?.title || drillShortcut?.label || '';
    const drillSubtitle = drillCollection?.subtitle || drillShortcut?.description || '';
    return (
      <div className="page-fade" style={{ minHeight: '100vh', background: '#111111', color: '#F4EFE7' }}>
        <div style={{ padding: isMobile ? '32px 24px 0' : '48px 64px 0' }}>
          <button onClick={handleBackFromDrill}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: "'Inter', sans-serif", fontSize: 11, color: 'rgba(244,239,231,0.4)', letterSpacing: '0.06em', marginBottom: 16 }}>
            <ArrowLeft size={14} /> Back
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <div style={{ width: 4, height: 24, background: '#6d001a', flexShrink: 0 }} />
            <span style={{ fontSize: 10, letterSpacing: '0.22em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Inter', sans-serif" }}>{drillCollection ? 'Collection' : 'Quick Access'}</span>
          </div>
          <h1 style={{ margin: '0 0 4px', fontSize: isMobile ? 32 : 42, fontWeight: 800, letterSpacing: '-0.02em', color: '#F4EFE7', lineHeight: 1, fontFamily: "'Syne', sans-serif" }}>{drillTitle}</h1>
          <p style={{ margin: '0 0 32px', fontSize: 13, color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif" }}>{drillSubtitle}</p>
          {drillCollection?.description && (
            <p style={{ margin: '0 0 8px', fontSize: 13, color: 'rgba(244,239,231,0.6)', fontFamily: "'Inter', sans-serif", lineHeight: 1.5, maxWidth: 600 }}>{drillCollection.description}</p>
          )}
          {drillCollection?.curatorNote && (
            <p style={{ margin: '0 0 32px', fontSize: 11, color: 'rgba(244,239,231,0.3)', fontFamily: "'Inter', sans-serif", fontStyle: 'italic' }}>— &ldquo;{drillCollection.curatorNote}&rdquo;</p>
          )}
        </div>
        <section style={{ padding: `0 ${pad}px 80px` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
            <div style={{ width: 4, height: 28, background: '#6d001a', flexShrink: 0 }} />
            <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>Films</span>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(109,0,26,0.3), transparent)' }} />
            <span style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", letterSpacing: '0.06em' }}>{drillFilms.length} film{drillFilms.length !== 1 ? 's' : ''}</span>
          </div>
          {drillFilms.length === 0 ? (
            <div style={{ padding: '80px 0', textAlign: 'center' }}>
              <div style={{ fontSize: 14, color: 'rgba(244,239,231,0.3)', fontFamily: "'Inter', sans-serif", letterSpacing: '0.04em' }}>No films in this collection yet.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(auto-fill, minmax(140px, 1fr))' : 'repeat(auto-fill, minmax(170px, 1fr))', gap: isMobile ? 12 : 16 }}>
              {drillFilms.map(f => (
                <div key={f.id} onClick={() => goToFilm(f)} onMouseEnter={() => setDrillHovered(f.id)} onMouseLeave={() => setDrillHovered(null)}
                  style={{ cursor: 'pointer', transition: 'transform 0.2s ease', transform: drillHovered === f.id ? 'translateY(-4px)' : 'translateY(0)' }}>
                  <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: drillHovered === f.id ? '1.5px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)', boxShadow: drillHovered === f.id ? '0 8px 30px rgba(0,0,0,0.5)' : '0 2px 8px rgba(0,0,0,0.2)', transition: 'border 0.2s, box-shadow 0.25s' }}>
                    <img src={f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s', transform: drillHovered === f.id ? 'scale(1.06)' : 'scale(1)' }} />
                  </div>
                  <div style={{ marginTop: 8, paddingLeft: 2 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: drillHovered === f.id ? '#6d001a' : '#C0C0C0', fontFamily: "'Inter', sans-serif", lineHeight: 1.3, transition: 'color 0.2s' }}>{f.title}</div>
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
    <div className="page-fade" style={{ minHeight: '100vh', background: '#111111', color: '#F4EFE7' }}>
      {activeTab !== 'discovery' ? (
        <div style={{ padding: `${isMobile ? 28 : 48}px ${pad}px 0` }}>
          <div style={{ display: 'flex', gap: 4, marginBottom: 40, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            {[{ key: 'discovery', label: 'Discovery' }, { key: 'collections', label: 'Collections' }, { key: 'library', label: 'Film Library' }].map(tab => {
              const active = activeTab === tab.key;
              return (
                <button key={tab.key} onClick={() => setActiveTab(tab.key as Tab)}
                  style={{ padding: '12px 20px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 11, fontWeight: active ? 700 : 400, letterSpacing: '0.14em', color: active ? '#F4EFE7' : 'rgba(244,239,231,0.35)', textTransform: 'uppercase', borderBottom: active ? '2px solid #6d001a' : '2px solid transparent', marginBottom: -1 }}>
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div style={{ padding: `${isMobile ? 28 : 48}px ${pad}px 0` }}>
          <div style={{ display: 'flex', gap: 4, marginBottom: 40, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            {[{ key: 'discovery', label: 'Discovery' }, { key: 'collections', label: 'Collections' }, { key: 'library', label: 'Film Library' }].map(tab => {
              const active = activeTab === tab.key;
              return (
                <button key={tab.key} onClick={() => setActiveTab(tab.key as Tab)}
                  style={{ padding: '12px 20px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 11, fontWeight: active ? 700 : 400, letterSpacing: '0.14em', color: active ? '#F4EFE7' : 'rgba(244,239,231,0.35)', textTransform: 'uppercase', borderBottom: active ? '2px solid #6d001a' : '2px solid transparent', marginBottom: -1 }}>
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'discovery' && (
        <>
          <div style={{ padding: `0 ${pad}px` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
              <div style={{ width: 4, height: 24, background: '#6d001a', flexShrink: 0 }} />
              <span style={{ fontSize: 10, letterSpacing: '0.22em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Inter', sans-serif" }}>Discovery</span>
            </div>
            <h1 style={{ margin: '0 0 6px', fontSize: isMobile ? 36 : 52, fontWeight: 800, letterSpacing: '-0.02em', color: '#F4EFE7', lineHeight: 1, fontFamily: "'Syne', sans-serif" }}>Discover</h1>
            <p style={{ margin: '0 0 24px', fontSize: 13, color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif", fontStyle: 'italic' }}>&mdash; &ldquo; the entire Arthouse library.</p>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 8, marginBottom: 40, cursor: 'pointer' }} onClick={() => router.push('/search')}>
              <SearchIcon size={14} color="rgba(244,239,231,0.3)" />
              <span style={{ flex: 1, fontFamily: "'Inter', sans-serif", fontSize: 13, color: 'rgba(244,239,231,0.25)' }}>Search films, directors&hellip;</span>
            </div>
          </div>

          {collections.slice(0, 1).map(col => (
            <section key={col.title} style={{ padding: `0 ${pad}px ${56}px`, position: 'relative' }}>
              <div style={{ position: 'relative', height: isMobile ? 360 : 480, overflow: 'hidden' }}>
                <img src={col.heroFilm?.hero} alt={col.title}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.45) saturate(0.85)' }} />
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(17,17,17,0.75) 0%, rgba(17,17,17,0.1) 60%, transparent 80%)' }} />
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '50%', background: 'linear-gradient(to top, #111111 0%, transparent 100%)' }} />
                <div style={{ position: 'relative', zIndex: 2, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: isMobile ? 24 : 48 }}>
                  <div style={{ fontSize: 9, letterSpacing: '0.22em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Featured Collection</div>
                  <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: isMobile ? 32 : 48, lineHeight: 1, letterSpacing: '-0.03em', color: '#F4EFE7', margin: '0 0 6px' }}>{col.title}</h2>
                  <div style={{ fontSize: 12, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif", textTransform: 'uppercase', marginBottom: 12 }}>{col.subtitle}</div>
                  <p style={{ fontFamily: "'Inter', sans-serif", fontWeight: 300, fontSize: isMobile ? 13 : 14, lineHeight: 1.6, color: 'rgba(244,239,231,0.6)', maxWidth: 480, margin: '0 0 4px' }}>{col.description}</p>
                  <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.3)', fontFamily: "'Inter', sans-serif", fontStyle: 'italic', marginBottom: 20 }}>&mdash; &ldquo;{col.curatorNote}&rdquo;</div>
                  <button onClick={() => handleCollection(col)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#6d001a', border: '1px solid #6d001a', padding: '10px 24px', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: '#F4EFE7', textTransform: 'uppercase', cursor: 'pointer', alignSelf: 'flex-start', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                    &mdash; &ldquo; Collection <ArrowLeft size={12} style={{ transform: 'rotate(180deg)' }} />
                  </button>
                </div>
              </div>
            </section>
          ))}

          <section style={{ padding: `0 ${pad}px 80px` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
              <div style={{ width: 4, height: 28, background: '#6d001a', flexShrink: 0 }} />
              <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>Quick Access</span>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(109,0,26,0.3), transparent)' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(5, 1fr)', gap: isMobile ? 10 : 14 }}>
              {SHORTCUTS.map(s => {
                const count = s.getFilms().length;
                const disabled = count === 0;
                return (
                  <button key={s.id} onClick={() => !disabled && handleShortcut(s)} disabled={disabled}
                    style={{
                      background: disabled ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.04)',
                      border: disabled ? '1px solid rgba(255,255,255,0.04)' : '1px solid rgba(255,255,255,0.08)',
                      padding: isMobile ? '20px 16px' : '28px 20px', cursor: disabled ? 'default' : 'pointer',
                      fontFamily: "'Inter', sans-serif", textAlign: 'left', opacity: disabled ? 0.25 : 1,
                      transition: 'background 0.2s, border 0.2s',
                      display: 'flex', flexDirection: 'column', gap: 10,
                    }}
                    onMouseEnter={e => { if (!disabled) { e.currentTarget.style.background = 'rgba(109,0,26,0.08)'; e.currentTarget.style.border = '1px solid rgba(109,0,26,0.2)'; } }}
                    onMouseLeave={e => { if (!disabled) { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.border = '1px solid rgba(255,255,255,0.08)'; } }}>
                    <div style={{ color: disabled ? 'rgba(244,239,231,0.2)' : '#6d001a' }}>{s.icon}</div>
                    <div>
                      <div style={{ fontSize: isMobile ? 11 : 12, fontWeight: 600, color: disabled ? 'rgba(244,239,231,0.2)' : '#F4EFE7', letterSpacing: '0.03em', marginBottom: 4 }}>{s.label}</div>
                      <div style={{ fontSize: 10, color: disabled ? 'rgba(244,239,231,0.15)' : 'rgba(244,239,231,0.35)', lineHeight: 1.4 }}>{s.description}</div>
                      {!disabled && <div style={{ fontSize: 10, color: '#6d001a', marginTop: 8, fontWeight: 600 }}>{count} film{count !== 1 ? 's' : ''} &rarr;</div>}
                      {disabled && <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.15)', marginTop: 8, fontStyle: 'italic' }}>Coming soon</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {activeTab === 'collections' && (
        <div style={{ padding: `0 ${pad}px 80px` }}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: isMobile ? 16 : 24 }}>
            {collections.map((col, ci) => (
              <div key={ci} onClick={() => {
                setDrillCollection(col);
                setDrillShortcut(null);
              }} onMouseEnter={() => setHoveredCol(ci)} onMouseLeave={() => setHoveredCol(null)}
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
                      <img src={(fi === 1 && col.cover) ? col.cover : f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  ))}
                </div>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <div style={{ fontSize: isMobile ? 13 : 16, fontWeight: 700, color: hoveredCol === ci ? '#6d001a' : '#E0E0E0', fontFamily: "'Syne', sans-serif", transition: 'color 0.2s', marginBottom: 2 }}>{col.title}</div>
                  <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>{col.subtitle}</div>
                  <div style={{ fontSize: isMobile ? 11 : 12, color: 'rgba(244,239,231,0.45)', lineHeight: 1.5, fontFamily: "'Inter', sans-serif", fontWeight: 300 }}>{col.description}</div>
                  <div style={{ fontSize: 10, color: '#6d001a', marginTop: 8, fontWeight: 600 }}>{col.films.length} films &rarr;</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'library' && (
        <div style={{ padding: `0 ${pad}px 80px` }}>
          <div style={{ display: 'flex', gap: 12, marginBottom: 32, flexWrap: 'wrap', alignItems: 'center' }}>
            <select value={filterGenre} onChange={e => setFilterGenre(e.target.value)}
              style={{ padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#F4EFE7', fontSize: 11, fontFamily: "'Inter', sans-serif", outline: 'none' }}>
              <option value="">All Genres</option>
              {genres.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
            <select value={filterDecade} onChange={e => setFilterDecade(e.target.value)}
              style={{ padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#F4EFE7', fontSize: 11, fontFamily: "'Inter', sans-serif", outline: 'none' }}>
              <option value="">All Decades</option>
              {decades.map(d => <option key={d} value={String(d)}>{d}s</option>)}
            </select>
            <select value={sortBy} onChange={e => setSortBy(e.target.value)}
              style={{ padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#F4EFE7', fontSize: 11, fontFamily: "'Inter', sans-serif", outline: 'none' }}>
              <option value="default">Default Order</option>
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="az">A&ndash;Z</option>
            </select>
            <span style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)', fontFamily: "'Inter', sans-serif", marginLeft: 'auto' }}>{films.length} films</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(auto-fill, minmax(140px, 1fr))' : 'repeat(auto-fill, minmax(170px, 1fr))', gap: isMobile ? 12 : 16 }}>
            {filtered.map(f => (
              <div key={f.id} onClick={() => goToFilm(f)} onMouseEnter={() => setHoveredId(f.id)} onMouseLeave={() => setHoveredId(null)}
                style={{ cursor: 'pointer', transition: 'transform 0.2s', transform: hoveredId === f.id ? 'translateY(-4px)' : 'translateY(0)' }}>
                <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredId === f.id ? '1.5px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)', boxShadow: hoveredId === f.id ? '0 8px 30px rgba(0,0,0,0.5)' : '0 2px 8px rgba(0,0,0,0.2)', transition: 'border 0.2s' }}>
                  <img src={f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s', transform: hoveredId === f.id ? 'scale(1.06)' : 'scale(1)' }} />
                </div>
                <div style={{ marginTop: 8, paddingLeft: 2 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: hoveredId === f.id ? '#6d001a' : '#C0C0C0', fontFamily: "'Inter', sans-serif", lineHeight: 1.3 }}>{f.title}</div>
                  <div style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>{f.year} &middot; {f.genres[0]}</div>
                </div>
              </div>
            ))}
          </div>

          {filtered.length < films.length && (
            <div style={{ textAlign: 'center', marginTop: 32 }}>
              <button onClick={() => setResultsPerPage(p => p + 24)}
                style={{ padding: '10px 28px', background: 'transparent', border: '1px solid rgba(244,239,231,0.15)', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', color: '#F4EFE7', textTransform: 'uppercase' }}>
                Load More
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function BrowsePageWrapper() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: '#111111' }} />}>
      <BrowsePage />
    </Suspense>
  );
}
