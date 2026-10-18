'use client';

import { Suspense, useState, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getAllFilms, getCollections } from '@/lib/films';
import { useWindowWidth, useBreakpoint } from '@/lib/data';
import { createClient } from '@/lib/supabase/client';
import type { Film } from '@/lib/allFilms';
import { fluid, token, alpha, font } from '@/lib/tokens';

interface Collection {
  title: string; description: string; films: Film[]; slug: string; cover?: string | null;
}

interface ArticleRow {
  id?: number;
  title?: string;
  type?: string;
  body?: string[];
  related_film_id?: number;
}

const AFRICA = [
  'Kenya', 'Nigeria', 'South Africa', 'Senegal', 'Congo', 'Ghana', 'Ethiopia', 'Tanzania',
  'Uganda', 'Egypt', 'Morocco', 'Tunisia', 'Algeria', 'Zimbabwe', 'Rwanda', 'Cameroon',
  'Zambia', 'Mozambique', 'Madagascar', 'Mali', 'Burkina Faso', 'Ivory Coast', 'Côte d\'Ivoire',
];

const STYLE = `
  .b-scroller { display: flex; gap: 16px; overflow-x: auto; padding-bottom: 6px; scrollbar-width: none; }
  .b-scroller::-webkit-scrollbar { display: none; }
  .b-card { flex: 0 0 190px; background: ${token.surface}; border: 1px solid ${alpha(token.muted, 0.18)}; cursor: pointer; position: relative; transition: border-color 0.18s; }
  .b-card:hover, .b-card:focus-visible { border-color: ${alpha(token.muted, 0.4)}; }
  .b-frame { position: relative; aspect-ratio: 1 / 1; overflow: hidden; }
  .b-info { padding: 11px 12px 13px; }
  .b-title { font-family: ${font.display}; font-weight: 700; font-size: 13.5px; text-transform: uppercase; color: ${token.text}; line-height: 1.2; }
  .b-meta { font-family: ${font.mono}; font-size: 9.5px; color: ${token.muted}; margin-top: 5px; }
  .essay-card { flex: 0 0 280px; background: ${token.text}; color: ${token.bg}; padding: 22px 20px; cursor: pointer; border: 1px solid ${alpha(token.bg, 0.08)}; }
  .essay-tag { font-family: ${font.mono}; font-size: 10px; color: ${token.accent}; letter-spacing: 0.08em; text-transform: uppercase; }
  .essay-title { font-family: ${font.display}; font-weight: 700; font-size: 19px; margin-top: 10px; line-height: 1.1; }
  .essay-body { font-size: 12.5px; color: ${alpha(token.bg, 0.75)}; margin-top: 8px; line-height: 1.5; }
  .essay-link { font-family: ${font.mono}; font-size: 10.5px; margin-top: 14px; color: ${token.bg}; border-top: 1px solid ${alpha(token.bg, 0.15)}; padding-top: 10px; }
`;

function BrowsePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCollection = searchParams.get('collection');
  const { isMobile, isTablet } = useBreakpoint();
  const gutter = isMobile ? 24 : isTablet ? '4vw' : '6vw';

  const [films, setFilms] = useState<Film[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [essays, setEssays] = useState<{ id: number; tag: string; title: string; body: string; filmId: number; filmTitle: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [drillCollection, setDrillCollection] = useState<Collection | null>(null);
  const [drillHovered, setDrillHovered] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const allFilms = await getAllFilms();
      let cols: Collection[] = [];
      try {
        const dbCollections = await getCollections();
        setFilms(allFilms);
        cols = dbCollections.map(c => ({
          title: c.name,
          slug: c.slug,
          description: c.description,
          films: c.films,
          cover: c.coverUrl,
        }));
        setCollections(cols);
        if (initialCollection) {
          const found = cols.find(c => c.slug === initialCollection || c.title === initialCollection);
          if (found) setDrillCollection(found);
        }
      } catch {
        setFilms(allFilms);
        setCollections([]);
      }
      try {
        const supabase = createClient();
        const { data } = await (supabase.from('articles') as any)
          .select('id,title,type,body,related_film_id')
          .eq('published', true)
          .not('related_film_id', 'is', null)
          .order('created_at', { ascending: false })
          .limit(20);
        const byId = new Map(allFilms.map(f => [f.id, f]));
        const seen = new Set<string>();
        const rows = (data || []).filter((a: ArticleRow) => {
          const t = (a.title || '').toLowerCase();
          if (seen.has(t)) return false;
          seen.add(t);
          return a.related_film_id != null && !!byId.get(a.related_film_id);
        }).slice(0, 5).map((a: ArticleRow) => {
          const film = byId.get(a.related_film_id!)!;
          return {
            id: a.id,
            tag: a.type || 'Essay',
            title: a.title,
            body: (a.body || []).join(' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150),
            filmId: film.id,
            filmTitle: film.title,
          };
        });
        setEssays(rows);
      } catch {}
      setLoading(false);
    }
    load();
  }, [initialCollection]);

  const goToFilm = (film: Film) => router.push(`/film/${film.id}`);
  const goToWatch = (id: number) => router.push(`/watch/${id}`);
  const handleCollection = (c: Collection) => setDrillCollection(c);
  const handleBackFromDrill = () => setDrillCollection(null);

  const featuredCollections = useMemo(() => collections.filter(c => c.films.length > 0), [collections]);
  const newArrivals = useMemo(() => {
    return [...films]
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || '') || b.id - a.id)
      .slice(0, 10);
  }, [films]);
  const newcomerFilms = useMemo(() => films.filter(f => f.isDebut), [films]);
  const continentFilms = useMemo(() => films.filter(f => AFRICA.includes(f.originCountry)), [films]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: token.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: alpha(token.text, 0.2), fontFamily: font.body, fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </div>
    );
  }

  if (drillCollection) {
    const drillFilms = drillCollection.films;
    return (
      <div className="page-fade" style={{ minHeight: '100vh', background: token.bg, color: token.text }}>
        <div style={{ padding: `32px ${gutter} 0` }}>
          <button onClick={handleBackFromDrill}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: font.body, fontSize: 11, color: alpha(token.text, 0.4), letterSpacing: '0.06em', marginBottom: 16 }}>
            <ArrowLeft size={14} /> Back
          </button>
          <div style={{ fontFamily: font.mono, fontSize: 11, letterSpacing: '0.12em', color: token.accent, textTransform: 'uppercase', marginBottom: 10 }}>Curated Collection</div>
          <h1 style={{ margin: '0 0 8px', fontSize: isMobile ? 32 : 42, fontWeight: 800, letterSpacing: '-0.02em', color: token.text, lineHeight: 1, fontFamily: font.display }}>{drillCollection.title}</h1>
          {drillCollection.description && (
            <p style={{ margin: '0 0 8px', fontSize: 13, color: alpha(token.text, 0.6), fontFamily: font.body, lineHeight: 1.5, maxWidth: 600 }}>{drillCollection.description}</p>
          )}
        </div>
        <section style={{ padding: `32px ${gutter} 80px` }}>
          <div style={{ fontFamily: font.mono, fontSize: 10, color: token.muted, letterSpacing: '0.06em', marginBottom: 16 }}>{drillFilms.length} film{drillFilms.length !== 1 ? 's' : ''}</div>
          {drillFilms.length === 0 ? (
            <div style={{ padding: '80px 0', textAlign: 'center' }}>
              <div style={{ fontSize: 14, color: alpha(token.text, 0.3), fontFamily: font.body, letterSpacing: '0.04em' }}>No films in this collection yet.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(auto-fill, minmax(140px, 1fr))' : 'repeat(auto-fill, minmax(170px, 1fr))', gap: isMobile ? 12 : 16 }}>
              {drillFilms.map(f => (
                <div key={f.id} role="link" tabIndex={0} onClick={() => goToFilm(f)} onKeyDown={(e) => e.key === 'Enter' && goToFilm(f)} onMouseEnter={() => setDrillHovered(f.id)} onMouseLeave={() => setDrillHovered(null)}
                  style={{ cursor: 'pointer', transition: 'transform 0.2s ease', transform: drillHovered === f.id ? 'translateY(-4px)' : 'translateY(0)' }}>
                  <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: drillHovered === f.id ? `1.5px solid ${alpha(token.apparatus, 0.6)}` : `1px solid ${alpha(token.text, 0.06)}`, boxShadow: drillHovered === f.id ? `0 8px 30px ${alpha(token.bg, 0.5)}` : `0 2px 8px ${alpha(token.bg, 0.2)}`, transition: 'border 0.2s, box-shadow 0.25s' }}>
                    <img src={f.portrait} alt={f.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s', transform: drillHovered === f.id ? 'scale(1.06)' : 'scale(1)' }} />
                  </div>
                  <div style={{ marginTop: 8, paddingLeft: 2 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: drillHovered === f.id ? token.accent : token.muted, fontFamily: font.body, lineHeight: 1.3, transition: 'color 0.2s' }}>{f.title}</div>
                    <div style={{ fontSize: 10, color: token.muted, fontFamily: font.body, marginTop: 2 }}>{f.year}</div>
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
    <div className="page-fade" style={{ minHeight: '100vh', background: token.bg, color: token.text }}>
      <style>{STYLE}</style>

      {/* Intro */}
      <div style={{ padding: `44px ${gutter} 10px` }}>
        <h1 style={{ fontFamily: font.display, fontWeight: 800, textTransform: 'uppercase', fontSize: isMobile ? 26 : 'clamp(26px, 3.4vw, 42px)', color: token.text, margin: 0 }}>Discover</h1>
        <p style={{ fontFamily: font.mono, fontSize: 11.5, color: token.muted, marginTop: 10, letterSpacing: '0.02em' }}>
          curated, not algorithmic &mdash; no &ldquo;because you watched,&rdquo; no trending shelf
        </p>
      </div>

      {/* Row: Curated Collections */}
      {featuredCollections.length > 0 && (
        <section style={{ padding: `38px ${gutter}` }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 18 }}>
            <div>
              <div style={{ fontFamily: font.mono, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.accent }}>Curated Collections</div>
              <div style={{ fontFamily: font.body, fontSize: 13.5, color: token.muted, marginTop: 6, maxWidth: 520 }}>Not algorithms. Someone actually chose these.</div>
            </div>
            <a href="/search" style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, textDecoration: 'none', whiteSpace: 'nowrap' }}>All collections &rarr;</a>
          </div>
          <div className="b-scroller">
            {featuredCollections.map((col, ci) => (
              <div key={ci} className="b-card" role="link" tabIndex={0} onClick={() => handleCollection(col)} onKeyDown={(e) => e.key === 'Enter' && handleCollection(col)}>
                <div className="b-frame">
                  <img src={col.cover || col.films[0]?.portrait || ''} alt={col.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div className="b-info">
                  <div className="b-title">{col.title}</div>
                  <div className="b-meta">{col.films.length} films</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Row: New Arrivals */}
      {newArrivals.length > 0 && (
        <section style={{ padding: `38px ${gutter}` }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 18 }}>
            <div>
              <div style={{ fontFamily: font.mono, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.accent }}>New Arrivals</div>
              <div style={{ fontFamily: font.body, fontSize: 13.5, color: token.muted, marginTop: 6, maxWidth: 520 }}>Recently added to the library.</div>
            </div>
            <a href="/search" style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, textDecoration: 'none', whiteSpace: 'nowrap' }}>All new &rarr;</a>
          </div>
          <div className="b-scroller">
            {newArrivals.map(f => (
              <div key={f.id} className="b-card" role="link" tabIndex={0} onClick={() => goToFilm(f)} onKeyDown={(e) => e.key === 'Enter' && goToFilm(f)}>
                <div className="b-frame">
                  <img src={f.portrait} alt={f.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div className="b-info">
                  <div className="b-title">{f.title}</div>
                  <div className="b-meta">{f.year} &middot; {f.genres?.[0] || ''}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Row: Newcomers — debut work */}
      {newcomerFilms.length > 0 && (
        <section style={{ padding: `38px ${gutter}` }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 18 }}>
            <div>
              <div style={{ fontFamily: font.mono, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.accent }}>Newcomers</div>
              <div style={{ fontFamily: font.body, fontSize: 13.5, color: token.muted, marginTop: 6, maxWidth: 520 }}>Debut work. Nobody said yes before this.</div>
            </div>
            <a href="/search" style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, textDecoration: 'none', whiteSpace: 'nowrap' }}>All newcomers &rarr;</a>
          </div>
          <div className="b-scroller">
            {newcomerFilms.map(f => (
              <div key={f.id} className="b-card" role="link" tabIndex={0} onClick={() => goToFilm(f)} onKeyDown={(e) => e.key === 'Enter' && goToFilm(f)}>
                <div className="b-frame">
                  <img src={f.portrait} alt={f.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div className="b-info">
                  <div className="b-title">{f.title}</div>
                  <div className="b-meta">Debut &middot; {f.year}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Row: The Continent (gold) */}
      {continentFilms.length > 0 && (
        <section style={{ padding: `38px ${gutter}` }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 18 }}>
            <div>
              <div style={{ fontFamily: font.mono, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.gold }}>The Continent</div>
              <div style={{ fontFamily: font.body, fontSize: 13.5, color: token.muted, marginTop: 6, maxWidth: 520 }}>Films from Kenya and across Africa &mdash; the reason this platform exists.</div>
            </div>
            <a href="/search" style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, textDecoration: 'none', whiteSpace: 'nowrap' }}>All regional &rarr;</a>
          </div>
          <div className="b-scroller">
            {continentFilms.map(f => (
              <div key={f.id} className="b-card" role="link" tabIndex={0} onClick={() => goToFilm(f)} onKeyDown={(e) => e.key === 'Enter' && goToFilm(f)}>
                <div className="b-frame">
                  <img src={f.portrait} alt={f.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div className="b-info">
                  <div className="b-title">{f.title}</div>
                  <div className="b-meta">{f.originCountry} &middot; {f.year}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Row: From The First Draft */}
      {essays.length > 0 && (
        <section style={{ padding: `38px ${gutter}` }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 18 }}>
            <div>
              <div style={{ fontFamily: font.mono, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.accent }}>From The First Draft</div>
              <div style={{ fontFamily: font.body, fontSize: 13.5, color: token.muted, marginTop: 6, maxWidth: 520 }}>Essays that led us to a film, not the other way around.</div>
            </div>
            <a href="/first-draft" style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, textDecoration: 'none', whiteSpace: 'nowrap' }}>Read more &rarr;</a>
          </div>
          <div className="b-scroller">
            {essays.map(e => (
              <div key={e.id} className="essay-card" role="link" tabIndex={0} onClick={() => router.push(`/first-draft?article=${e.id}`)} onKeyDown={(ev) => ev.key === 'Enter' && router.push(`/first-draft?article=${e.id}`)}>
                <div className="essay-tag">{e.tag}</div>
                <div className="essay-title">{e.title}</div>
                <p className="essay-body">{e.body}&hellip;</p>
                <div className="essay-link" role="link" tabIndex={0} onClick={(ev) => { ev.stopPropagation(); goToWatch(e.filmId); }} onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.stopPropagation(); goToWatch(e.filmId); } }}>
                  &rarr; Watch: {e.filmTitle}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function BrowsePageWrapper() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: token.bg }} />}>
      <BrowsePage />
    </Suspense>
  );
}
