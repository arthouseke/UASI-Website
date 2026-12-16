'use client';

import { Suspense, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Play } from 'lucide-react';
import PosterCard from '@/components/film/PosterCard';
import Rail from '@/components/discover/Rail';
import OneFilm from '@/components/discover/OneFilm';
import SectionHeader from '@/components/ui/SectionHeader';
import { getAllFilms, getCollections, getDiscoverSections } from '@/lib/films';
import type { AppCollection, EditorialSection } from '@/lib/films';
import { useBreakpoint } from '@/lib/data';
import { createClient } from '@/lib/supabase/client';
import type { Film } from '@/lib/allFilms';
import type { CollectionRef, ScoredFilm, WatchedFilm } from '@/lib/taste';
import { recommendFromTaste } from '@/lib/taste';
import { FEATURED_ROW_KEY } from '@/lib/discover';
import { DEFAULT_DOORS, buildDoorPool, doorKind, resolveDoorFilms } from '@/lib/discoverRules';
import { alpha, font, radius, token } from '@/lib/tokens';

/**
 * Discover — doors, not shelves.
 *
 * The page people open when they do not know what they want. It is the opposite
 * of a YouTube front page on purpose: nothing here is ranked by plays, watch
 * time or recency-as-popularity, every row is finite, and every row has a real
 * destination. The four shapes are deliberate —
 *   1. a front door (one film, chosen by an admin),
 *   2. a personal door (the editorial engine, but only shared credits),
 *   3. ways in (decade / movement / country / debut — the page narrows in place),
 *   4. the admin's editorial rows, ending with one film at a time.
 *
 * The previous version shipped five identical square-poster rails whose every
 * "View all" pointed at /search, which cannot express four of the five promises.
 */

interface HistoryItem {
  film_id: number;
  progress: number;
  watched_at: string;
}

interface Essay {
  id: number;
  tag: string;
  title: string;
  body: string;
  filmId: number;
  filmTitle: string;
}

interface Door {
  key: string;
  label: string;
  note: string;
  gold: boolean;
  kind: 'collections' | 'films' | 'essays';
  films: Film[];
}

interface Lens {
  value: string;
  films: Film[];
}

/** Layout rules in CSS so first paint matches SSR at every width (DESIGN.md § 9). */
const BROWSE_CSS = `
  .ah-browse { --ah-gut: 24px; }
  .ah-browse-block { padding: 0 var(--ah-gut); margin-top: 44px; }
  .ah-browse-title { font-size: 26px; }
  .ah-browse-sub { font-size: 14px; }
  .ah-browse-feat-grid { display: grid; grid-template-columns: 1fr; gap: 20px; align-items: start; }
  .ah-browse-feat-poster { display: block; width: 100%; max-width: 180px; text-decoration: none; }
  .ah-browse-feat-title { font-size: 30px; }
  .ah-browse-skel-card { width: 140px; }
  .ah-browse-drill-title { font-size: 32px; }
  .ah-browse-drill-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 12px; }
  .ah-browse-col-grid { display: grid; grid-template-columns: 1fr; gap: 20px; }
  @media (min-width: 768px) {
    .ah-browse { --ah-gut: 4vw; }
    .ah-browse-block { margin-top: 56px; }
    .ah-browse-title { font-size: clamp(26px, 3.4vw, 42px); }
    .ah-browse-sub { font-size: 15px; }
    .ah-browse-feat-grid { grid-template-columns: 240px 1fr; gap: 32px; }
    .ah-browse-feat-poster { max-width: 240px; }
    .ah-browse-feat-title { font-size: 40px; }
    .ah-browse-skel-card { width: 160px; }
    .ah-browse-drill-title { font-size: 42px; }
    .ah-browse-drill-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 16px; }
    .ah-browse-col-grid { grid-template-columns: repeat(2, 1fr); gap: 24px; }
  }
  @media (min-width: 1024px) {
    .ah-browse { --ah-gut: 6vw; }
    .ah-browse-col-grid { grid-template-columns: repeat(3, 1fr); }
  }
`;

/** Group films by a string key, biggest group first. */
function groupBy(list: Film[], keyOf: (f: Film) => string | null | undefined): Lens[] {
  const map = new Map<string, Film[]>();
  for (const f of list) {
    const k = keyOf(f);
    if (!k) continue;
    const bucket = map.get(k);
    if (bucket) bucket.push(f);
    else map.set(k, [f]);
  }
  return [...map.entries()]
    .map(([value, films]) => ({ value, films }))
    .sort((a, b) => b.films.length - a.films.length || a.value.localeCompare(b.value));
}

function decadeOf(f: Film): string | null {
  const year = Number(f.year);
  if (!Number.isFinite(year) || year < 1880) return null;
  return `${Math.floor(year / 10) * 10}s`;
}

/** Newest by `publishedAt`, ties broken by id. Module-scoped so the memos stay declarative. */
function newestRelease(list: Film[]): Film | undefined {
  let best: Film | undefined;
  for (const f of list) {
    if (!best) {
      best = f;
      continue;
    }
    const cmp = (f.publishedAt || '').localeCompare(best.publishedAt || '');
    if (cmp > 0 || (cmp === 0 && f.id > best.id)) best = f;
  }
  return best;
}

function EssayCard({ essay, width }: { essay: Essay; width: number | string }) {
  return (
    <article
      style={{
        width,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        background: token.paper,
        color: token.bg,
        border: `1px solid ${alpha(token.bg, 0.1)}`,
        borderRadius: radius.md,
        padding: '20px 20px 16px',
      }}
    >
      <div
        style={{
          fontFamily: font.mono,
          fontSize: 10,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: alpha(token.bg, 0.7),
        }}
      >
        {essay.tag}
      </div>
      <h3 style={{ margin: '10px 0 0', fontFamily: font.display, fontWeight: 700, fontSize: 19, lineHeight: 1.1 }}>
        <Link
          href={`/first-draft?article=${essay.id}`}
          style={{
            color: token.bg,
            textDecoration: 'underline',
            textDecorationThickness: 1,
            textUnderlineOffset: 3,
          }}
        >
          {essay.title}
        </Link>
      </h3>
      <p
        style={{
          margin: '10px 0 16px',
          fontFamily: font.body,
          fontSize: 12.5,
          lineHeight: 1.55,
          color: alpha(token.bg, 0.72),
          display: '-webkit-box',
          WebkitLineClamp: 4,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          flex: 1,
        }}
      >
        {essay.body}&hellip;
      </p>
      <Link
        href={`/watch/${essay.filmId}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          minHeight: 24,
          borderTop: `1px solid ${alpha(token.bg, 0.16)}`,
          paddingTop: 12,
          fontFamily: font.mono,
          fontSize: 10.5,
          letterSpacing: '0.04em',
          color: token.bg,
          textDecoration: 'none',
        }}
      >
        Watch the film &rarr;
      </Link>
    </article>
  );
}

function BrowsePage() {
  const searchParams = useSearchParams();
  const initialCollection = searchParams.get('collection');
  // The only width read left on this page, and it is behaviour, not layout: it
  // decides how many cards a rail mounts, so a phone does not hold 8 posters in
  // a scroller it can only show 2 of. Every dimension is CSS (BROWSE_CSS).
  const { isMobile } = useBreakpoint();

  const [films, setFilms] = useState<Film[]>([]);
  const [collections, setCollections] = useState<AppCollection[]>([]);
  const [sections, setSections] = useState<EditorialSection[]>([]);
  const [essays, setEssays] = useState<Essay[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lensTab, setLensTab] = useState('decade');
  const [lensValue, setLensValue] = useState<string | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    let alive = true;
    (async () => {
      const [allFilms, cols, secs, hist] = await Promise.all([
        getAllFilms().catch(() => [] as Film[]),
        getCollections().catch(() => [] as AppCollection[]),
        getDiscoverSections().catch(() => [] as EditorialSection[]),
        fetch('/api/watch-history?limit=30')
          .then(r => r.json())
          .then(d => (Array.isArray(d?.history) ? (d.history as HistoryItem[]) : []))
          .catch(() => [] as HistoryItem[]),
      ]);
      if (!alive) return;
      setFilms(allFilms);
      setCollections(cols);
      setSections(secs);
      setHistory(hist);

      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('articles')
          .select('id,title,type,body,related_film_id')
          .eq('published', true)
          .not('related_film_id', 'is', null)
          .order('created_at', { ascending: false })
          .limit(20);
        if (!alive) return;
        const byId = new Map(allFilms.map(f => [f.id, f]));
        const seen = new Set<string>();
        // supabase-js resolves result rows to `never` against this hand-written
        // Database type, so the read is widened once here (same precedent as
        // `adminFilms.getAdminFilmList`) instead of casting the client to `any`.
        const rows = ((data || []) as Record<string, unknown>[])
          .filter(a => {
            const t = String(a.title || '').toLowerCase();
            if (seen.has(t)) return false;
            seen.add(t);
            return a.related_film_id != null && byId.has(Number(a.related_film_id));
          })
          .slice(0, 5)
          .map(a => {
            const film = byId.get(Number(a.related_film_id))!;
            return {
              id: Number(a.id),
              tag: String(a.type || 'Essay'),
              title: String(a.title || ''),
              body: (Array.isArray(a.body) ? a.body.join(' ') : String(a.body || ''))
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 150),
              filmId: film.id,
              filmTitle: film.title,
            };
          });
        setEssays(rows);
      } catch {
        /* essays are optional — the door simply does not render */
      }
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const drill = useMemo(() => {
    if (!initialCollection) return null;
    return collections.find(c => c.slug === initialCollection || c.name === initialCollection) || null;
  }, [collections, initialCollection]);

  const featured = useMemo(() => {
    const byId = new Map(films.map(f => [f.id, f]));
    const frontRow = sections.find(s => byId.has(Number(s.meta?.featured_film_id)));
    const frontFilm = frontRow ? byId.get(Number(frontRow.meta?.featured_film_id)) : undefined;
    if (frontFilm) {
      return {
        film: frontFilm,
        // Two distinct slots, owned separately in the admin console:
        //   blurb -> the body paragraph under the title
        //   note  -> the mono caption between the paragraph and the CTAs
        // The note is deliberately NOT in the paragraph chain, or an admin who
        // writes both would print the same sentence twice.
        blurb: String(frontRow?.meta?.blurb || ''),
        note: String(frontRow?.meta?.note || ''),
      };
    }
    // Fallback so the front door is never empty: the newest Arthouse Original,
    // else the newest release.
    const film = films.find(f => f.arthouse) ?? newestRelease(films);
    return film ? { film, blurb: '', note: '' } : null;
  }, [films, sections]);

  const featuredCollections = useMemo(() => collections.filter(c => c.films.length > 0), [collections]);
  // The rule-backed sets, built once. `resolveDoorFilms` is the same function the
  // admin editor calls, so its preview cannot disagree with this page.
  const doorPool = useMemo(() => buildDoorPool(films), [films]);

  const doors = useMemo<Door[]>(() => {
    const specs = sections.length > 0
      ? sections
          .filter(s => s.key !== FEATURED_ROW_KEY)
          .map(s => ({
            key: s.key,
            label: s.eyebrow || s.title,
            note: String(s.meta?.note || ''),
            gold: s.meta?.accent === 'gold',
            curated: s.films,
          }))
      : DEFAULT_DOORS.map(r => ({ ...r, curated: [] as Film[] }));

    return specs
      .map((spec): Door => {
        const kind = doorKind(spec.key);
        // A door with nothing to show is dropped, never back-filled with the
        // newest films: an empty door used to resolve to `newArrivals`, so a
        // newly added row silently became a second New Arrivals rail.
        const list = kind === 'films' ? resolveDoorFilms(spec.key, spec.curated, doorPool) : spec.curated;
        return { key: spec.key, label: spec.label, note: spec.note, gold: spec.gold, kind, films: list };
      })
      .filter(d =>
        d.kind === 'collections' ? featuredCollections.length > 0
        : d.kind === 'essays' ? essays.length > 0
        : d.films.length > 0,
      );
  }, [sections, featuredCollections, essays, doorPool]);

  // "In the company of X" — the same editorial engine as Home and the film
  // page: shared directors, writers, collections and genres, never watch counts.
  const lastWatched = useMemo(() => {
    for (const h of history) {
      const f = films.find(x => x.id === h.film_id);
      if (f) return f;
    }
    return null;
  }, [history, films]);

  const tasteRow = useMemo<ScoredFilm[]>(() => {
    if (films.length === 0 || history.length === 0) return [];
    const byId = new Map(films.map(f => [f.id, f]));
    const watched: WatchedFilm[] = history
      .map(h => ({ film: byId.get(h.film_id) as Film, progress: h.progress }))
      .filter((x): x is WatchedFilm => !!x.film);
    if (watched.length === 0) return [];
    const refs: CollectionRef[] = collections.map(c => ({
      name: c.name,
      slug: c.slug,
      filmIds: c.films.map(f => f.id),
    }));
    return recommendFromTaste(watched, films, refs, { limit: 10 });
  }, [films, history, collections]);

  const decades = useMemo(() => groupBy(films, decadeOf), [films]);
  const movements = useMemo(() => groupBy(films, f => f.movement), [films]);
  const countries = useMemo(() => groupBy(films, f => f.originCountry), [films]);
  const hasDebut = useMemo(() => films.some(f => f.isDebut), [films]);

  const lensTabs = useMemo(
    () =>
      [
        { key: 'decade', label: 'Decade', items: decades },
        { key: 'movement', label: 'Movement', items: movements },
        { key: 'country', label: 'Country', items: countries },
        { key: 'debut', label: 'Debut', items: [] as Lens[] },
      ].filter(t => (t.key === 'debut' ? hasDebut : t.items.length > 0)),
    [decades, movements, countries, hasDebut],
  );

  const activeTab = lensTabs.some(t => t.key === lensTab) ? lensTab : (lensTabs[0]?.key ?? 'decade');
  const activeTabItems = lensTabs.find(t => t.key === activeTab)?.items ?? [];
  const activeValue =
    lensValue && activeTabItems.some(i => i.value === lensValue)
      ? lensValue
      : (activeTabItems[0]?.value ?? null);
  const lensFilms = activeTab === 'debut'
    ? films.filter(f => f.isDebut)
    : (activeTabItems.find(i => i.value === activeValue)?.films ?? []);

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = lensTabs.map(t => t.key);
    const at = keys.indexOf(activeTab);
    let next = -1;
    if (e.key === 'ArrowRight') next = (at + 1) % keys.length;
    else if (e.key === 'ArrowLeft') next = (at - 1 + keys.length) % keys.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = keys.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setLensTab(keys[next]);
    tabRefs.current[keys[next]]?.focus();
  };

  const watchedIds = useMemo(() => new Set(history.map(h => h.film_id)), [history]);
  const oneFilmPool = useMemo(() => {
    const unwatched = films.filter(f => !watchedIds.has(f.id));
    return unwatched.length > 0 ? unwatched : films;
  }, [films, watchedIds]);

  if (loading) {
    return (
      <div
        aria-busy="true"
        className="ah-browse"
        style={{ minHeight: '100vh', background: token.bg, color: token.text, padding: '44px var(--ah-gut) 80px' }}
      >
        <style>{BROWSE_CSS}</style>
        <span
          style={{
            position: 'absolute',
            width: 1,
            height: 1,
            overflow: 'hidden',
            clip: 'rect(0 0 0 0)',
            whiteSpace: 'nowrap',
          }}
        >
          Loading Discover&hellip;
        </span>
        <div
          className="ah-browse-title"
          style={{
            fontFamily: font.display,
            fontWeight: 800,
            textTransform: 'uppercase',
            lineHeight: 1,
          }}
        >
          Discover
        </div>
        {[0, 1, 2].map(row => (
          <div key={row} style={{ marginTop: row === 0 ? 56 : 64 }}>
            <div style={{ height: 1, background: alpha(token.text, 0.06), marginBottom: 22 }} />
            <div style={{ display: 'flex', gap: 14, overflow: 'hidden' }}>
              {[0, 1, 2, 3, 4, 5].map(cell => (
                <div key={cell} className="ah-browse-skel-card" style={{ flexShrink: 0 }}>
                  <div
                    style={{
                      aspectRatio: '2 / 3',
                      background: alpha(token.text, 0.05),
                      border: `1px solid ${alpha(token.text, 0.06)}`,
                      borderRadius: radius.md,
                    }}
                  />
                  <div
                    style={{
                      height: 9,
                      width: '65%',
                      marginTop: 12,
                      borderRadius: 3,
                      background: alpha(token.text, 0.05),
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (drill) {
    return (
      <div className="page-fade ah-browse" style={{ minHeight: '100vh', background: token.bg, color: token.text }}>
        <style>{BROWSE_CSS}</style>
        <div style={{ padding: '32px var(--ah-gut) 0' }}>
          <Link
            href="/browse"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              minHeight: 24,
              fontFamily: font.body,
              fontSize: 11,
              letterSpacing: '0.06em',
              color: token.muted,
              textDecoration: 'none',
            }}
          >
            <ArrowLeft size={14} /> Back to Discover
          </Link>
          <div
            style={{
              marginTop: 18,
              fontFamily: font.mono,
              fontSize: 11,
              letterSpacing: '0.12em',
              color: token.muted,
              textTransform: 'uppercase',
            }}
          >
            Curated collection
          </div>
          <h1
            className="ah-browse-drill-title"
            style={{
              margin: '8px 0 10px',
              fontFamily: font.display,
              fontWeight: 800,
              letterSpacing: '-0.02em',
              lineHeight: 1,
            }}
          >
            {drill.name}
          </h1>
          {drill.description && (
            <p
              style={{
                margin: '0 0 10px',
                maxWidth: 620,
                fontFamily: font.body,
                fontSize: 13.5,
                lineHeight: 1.6,
                color: alpha(token.text, 0.72),
              }}
            >
              {drill.description}
            </p>
          )}
          <div style={{ fontFamily: font.mono, fontSize: 10.5, color: token.muted, letterSpacing: '0.06em' }}>
            {drill.films.length} film{drill.films.length === 1 ? '' : 's'}
          </div>
        </div>
        <section style={{ padding: '28px var(--ah-gut) 80px' }}>
          <div className="ah-browse-drill-grid">
            {drill.films.map(f => (
              <PosterCard key={f.id} film={f} href={`/film/${f.id}`} width="100%" />
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-fade ah-browse" style={{ minHeight: '100vh', background: token.bg, color: token.text, paddingBottom: 80 }}>
      <style>{BROWSE_CSS}</style>
      <header style={{ padding: '44px var(--ah-gut) 0' }}>
        <h1
          className="ah-browse-title"
          style={{
            margin: 0,
            fontFamily: font.display,
            fontWeight: 800,
            textTransform: 'uppercase',
            lineHeight: 1,
          }}
        >
          Discover
        </h1>
        <p
          className="ah-browse-sub"
          style={{
            margin: '12px 0 0',
            maxWidth: 520,
            fontFamily: font.body,
            lineHeight: 1.55,
            color: token.muted,
          }}
        >
          Everything here was chosen by a person.
        </p>
      </header>

      {films.length === 0 && (
        <p
          style={{
            padding: '12px var(--ah-gut) 0',
            maxWidth: 520,
            fontFamily: font.body,
            fontSize: 14,
            lineHeight: 1.65,
            color: token.muted,
          }}
        >
          The catalogue did not load. Refresh the page.
        </p>
      )}

      {/* 1 — the front door: one film, chosen by an admin. */}
      {featured && (
        <section style={{ padding: '28px var(--ah-gut) 0' }}>
          <div
            className="ah-browse-feat-grid"
            style={{
              borderTop: `1px solid ${token.line}`,
              paddingTop: 24,
            }}
          >
            <Link
              href={`/film/${featured.film.id}`}
              className="ah-browse-feat-poster"
            >
              <div
                style={{
                  width: '100%',
                  aspectRatio: '2 / 3',
                  overflow: 'hidden',
                  borderRadius: radius.md,
                  background: alpha(token.text, 0.03),
                  border: `1px solid ${alpha(token.text, 0.1)}`,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={featured.film.portrait || featured.film.hero}
                  alt={featured.film.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </div>
            </Link>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontFamily: font.mono,
                  fontSize: 10.5,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: token.muted,
                  marginBottom: 12,
                }}
              >
                Start here
              </div>
              <h2
                className="ah-browse-feat-title"
                style={{
                  margin: '0 0 10px',
                  fontFamily: font.display,
                  fontWeight: 800,
                  lineHeight: 1,
                  letterSpacing: '-0.02em',
                }}
              >
                {featured.film.title}
              </h2>
              <div style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, letterSpacing: '0.04em' }}>
                {[
                  featured.film.year,
                  featured.film.runtime ? `${featured.film.runtime}m` : null,
                  ...featured.film.genres.slice(0, 2),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              {(featured.blurb || featured.film.tagline || featured.film.synopsis) && (
                <p
                  style={{
                    margin: '16px 0 0',
                    maxWidth: 560,
                    fontFamily: font.body,
                    fontSize: 14,
                    lineHeight: 1.65,
                    color: alpha(token.text, 0.78),
                    display: '-webkit-box',
                    WebkitLineClamp: 4,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {featured.blurb || featured.film.tagline || featured.film.synopsis}
                </p>
              )}
              {featured.note && (
                <div
                  style={{
                    margin: '10px 0 0',
                    fontFamily: font.mono,
                    fontSize: 10.5,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: token.muted,
                  }}
                >
                  {featured.note}
                </div>
              )}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 22 }}>
                <Link
                  href={`/watch/${featured.film.id}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    minHeight: 40,
                    padding: '10px 22px',
                    background: token.accent,
                    color: token.bg,
                    border: `1px solid ${token.accent}`,
                    borderRadius: radius.md,
                    fontFamily: font.body,
                    fontWeight: 700,
                    fontSize: 11,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    textDecoration: 'none',
                  }}
                >
                  <Play size={11} fill={token.bg} color={token.bg} /> Watch
                </Link>
                <Link
                  href={`/film/${featured.film.id}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 40,
                    padding: '10px 20px',
                    background: 'transparent',
                    color: token.text,
                    border: `1px solid ${alpha(token.muted, 0.4)}`,
                    borderRadius: radius.md,
                    fontFamily: font.body,
                    fontWeight: 600,
                    fontSize: 11,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    textDecoration: 'none',
                  }}
                >
                  Details
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2 — the personal door. Only when there is history to draw on. */}
      {tasteRow.length > 0 && lastWatched && (
        <section className="ah-browse-block">
          <SectionHeader label={`In the company of ${lastWatched.title}`} />
          <Rail
            id="door-taste"
            label={`Films connected to ${lastWatched.title}`}
            items={tasteRow}
            limit={isMobile ? 6 : 8}
            renderItem={({ film }) => <PosterCard film={film} href={`/film/${film.id}`} width="100%" />}
          />
        </section>
      )}

      {/* 3 — ways in. The page narrows in place instead of sending anyone to search. */}
      {lensTabs.length > 0 && lensFilms.length > 0 && (
        <section className="ah-browse-block">
          <SectionHeader label="Ways in" />
          <p
            style={{
              margin: '-12px 0 20px',
              maxWidth: 560,
              fontFamily: font.body,
              fontSize: 13,
              lineHeight: 1.55,
              color: token.muted,
            }}
          >
            Choose one. The page narrows to it.
          </p>

          <div
            role="tablist"
            aria-label="Ways into the catalogue"
            onKeyDown={onTabKey}
            style={{ display: 'flex', gap: 4, flexWrap: 'wrap', borderBottom: `1px solid ${alpha(token.text, 0.1)}` }}
          >
            {lensTabs.map(t => {
              const selected = t.key === activeTab;
              return (
                <button
                  key={t.key}
                  ref={el => { tabRefs.current[t.key] = el; }}
                  id={`lens-tab-${t.key}`}
                  role="tab"
                  aria-selected={selected}
                  aria-controls="lens-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setLensTab(t.key)}
                  style={{
                    position: 'relative',
                    padding: '10px 14px 12px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontFamily: font.body,
                    fontWeight: selected ? 700 : 500,
                    fontSize: 12,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: selected ? token.text : token.muted,
                  }}
                >
                  {t.label}
                  {selected && (
                    <span
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: 10,
                        right: 10,
                        bottom: -1,
                        height: 2,
                        background: token.apparatus,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div role="tabpanel" id="lens-panel" aria-labelledby={`lens-tab-${activeTab}`}>
            {activeTab !== 'debut' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '18px 0 22px' }}>
                {activeTabItems.map(item => {
                  const selected = item.value === activeValue;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setLensValue(item.value)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        minHeight: 32,
                        padding: '6px 12px',
                        background: selected ? alpha(token.text, 0.1) : 'transparent',
                        border: `1px solid ${selected ? alpha(token.text, 0.3) : alpha(token.text, 0.12)}`,
                        borderRadius: radius.md,
                        color: selected ? token.text : token.muted,
                        fontFamily: font.body,
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      {item.value}
                      <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{item.films.length}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {/* The lens is finite too: eight cards, then the same wall in place.
                A 65-card grid would have flooded the page the page is meant to
                slow down. */}
            <div style={{ marginTop: activeTab === 'debut' ? 22 : 0 }}>
              <Rail
                key={`${activeTab}:${activeValue ?? 'all'}`}
                id={`lens-${activeTab}`}
                label={activeTab === 'debut' ? 'Debut films' : `${lensTabs.find(t => t.key === activeTab)?.label} ${activeValue}`}
                items={lensFilms}
                limit={isMobile ? 6 : 8}
                renderItem={f => <PosterCard film={f} href={`/film/${f.id}`} width="100%" />}
              />
            </div>
          </div>
        </section>
      )}

      {/* 4 — the admin's editorial doors, in their order. */}
      {doors.map(door => (
        <section key={door.key} className="ah-browse-block">
          <SectionHeader label={door.label} />
          {door.note && (
            <p
              style={{
                margin: '-12px 0 20px',
                maxWidth: 560,
                paddingLeft: door.gold ? 12 : 0,
                borderLeft: door.gold ? `2px solid ${token.gold}` : undefined,
                fontFamily: font.body,
                fontSize: 13,
                lineHeight: 1.55,
                color: token.muted,
              }}
            >
              {door.note}
            </p>
          )}

          {door.kind === 'collections' && (
            <div className="ah-browse-col-grid">
              {featuredCollections.map(col => (
                <Link
                  key={col.slug}
                  href={`/browse?collection=${encodeURIComponent(col.slug)}`}
                  style={{ display: 'block', textDecoration: 'none' }}
                >
                  <div
                    style={{
                      width: '100%',
                      aspectRatio: '3 / 4',
                      overflow: 'hidden',
                      borderRadius: radius.md,
                      background: alpha(token.text, 0.03),
                      border: `1px solid ${alpha(token.text, 0.1)}`,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={col.coverUrl || col.films[0]?.portrait || ''}
                      alt=""
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </div>
                  <div
                    style={{
                      marginTop: 10,
                      fontFamily: font.display,
                      fontWeight: 700,
                      fontSize: 16,
                      lineHeight: 1.15,
                      color: token.text,
                    }}
                  >
                    {col.name}
                  </div>
                  <div style={{ marginTop: 4, fontFamily: font.mono, fontSize: 10, color: token.muted }}>
                    {col.films.length} film{col.films.length === 1 ? '' : 's'}
                  </div>
                  {col.description && (
                    <p
                      style={{
                        margin: '6px 0 0',
                        fontFamily: font.body,
                        fontSize: 12.5,
                        lineHeight: 1.5,
                        color: token.muted,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {col.description}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}

          {door.kind === 'films' && (
            <Rail
              id={`door-${door.key}`}
              label={door.label}
              items={door.films}
              limit={isMobile ? 6 : 8}
              renderItem={f => <PosterCard film={f} href={`/film/${f.id}`} width="100%" />}
            />
          )}

          {door.kind === 'essays' && (
            <Rail
              id={`door-${door.key}`}
              label={door.label}
              items={essays}
              limit={isMobile ? 3 : 4}
              itemKind="essay"
              renderItem={(essay) => (
                <EssayCard essay={essay} width="100%" />
              )}
            />
          )}
        </section>
      ))}

      {/* 5 — one film, not a feed. */}
      <section style={{ padding: '56px var(--ah-gut) 0' }}>
        <SectionHeader label="If you only watch one" />
        <OneFilm pool={oneFilmPool} />
      </section>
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
