'use client';

import { useState, useMemo, useEffect, Suspense, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, X, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { searchFilms, getSearchFilters } from '@/lib/films';
import { alpha, font, token, radius, control } from '@/lib/tokens';
import SectionHeader from '@/components/ui/SectionHeader';
import { Button } from '@/components/ui/Button';
import type { Film } from '@/lib/allFilms';

/**
 * Layout in CSS so the first paint matches the server at every width
 * (DESIGN.md § 9). Only the filter disclosure stays state-driven, because a
 * closed panel is behaviour, not a viewport branch.
 */
const SEARCH_CSS = `
  .ah-search { --ah-gut: 24px; }
  .ah-search-head { padding: 60px var(--ah-gut) 48px; }
  .ah-search-title { font-size: 32px; }
  .ah-search-lede { font-size: 13px; }
  .ah-search-body { display: block; padding: 0 var(--ah-gut) 80px; }
  .ah-search-mobile-head { margin-bottom: 16px; }
  .ah-search-side { display: none; margin-bottom: 24px; padding: 16px; background: ${token.surface}; border: 1px solid ${token.line}; border-radius: ${radius.md}px; }
  .ah-search-side.is-open { display: block; }
  .ah-search-side-label { display: none; }
  .ah-search-sortbar { display: flex; gap: 6px; margin-bottom: 16px; }
  .ah-search-count { display: none; }
  .ah-search-sorts { display: flex; gap: 6px; }
  .ah-search-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
  .ah-search-card-title { font-size: 12px; }
  @media (min-width: 768px) {
    .ah-search { --ah-gut: 4vw; }
    .ah-search-title { font-size: 44px; }
    .ah-search-lede { font-size: 15px; }
    .ah-search-body { display: flex; gap: 32px; align-items: flex-start; }
    .ah-search-mobile-head { display: none; }
    .ah-search-side { display: block; width: 200px; flex-shrink: 0; position: sticky; top: 84px; margin-bottom: 0; padding: 0; background: transparent; border: 0; border-radius: 0; }
    .ah-search-side-label { display: block; }
    .ah-search-sortbar { align-items: center; justify-content: space-between; margin-bottom: 24px; }
    .ah-search-count { display: block; }
    .ah-search-grid { grid-template-columns: repeat(3, 1fr); gap: 16px; }
    .ah-search-card-title { font-size: 13.5px; }
  }
  @media (min-width: 1024px) {
    .ah-search { --ah-gut: 6vw; }
    .ah-search-title { font-size: 56px; }
    .ah-search-body { gap: 48px; }
    .ah-search-side { width: 240px; }
    .ah-search-grid { grid-template-columns: repeat(4, 1fr); gap: 20px; }
  }
`;

/* ── filter chip (multi-select) ── */
function FilterChip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '5px 11px',
        fontSize: 10,
        fontFamily: font.body,
        fontWeight: active ? 600 : 400,
        letterSpacing: '0.04em',
        background: active ? alpha(token.accent, 0.12) : control.fieldBg,
        border: active ? `1px solid ${alpha(token.accent, 0.35)}` : `1px solid ${control.fieldBorder}`,
        color: active ? token.text : token.muted,
        borderRadius: radius.md,
        cursor: 'pointer',
        transition: 'border 0.15s, background 0.15s, color 0.15s',
      }}
    >
      {label}
    </button>
  );
}
/* ── collapsible filter section ── */
function FilterSection({ title, children, defaultOpen }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? true);
  return (
    <div style={{ marginBottom: 20 }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: 'none', border: 'none', cursor: 'pointer', padding: 0,
          fontFamily: font.body, fontSize: 10, fontWeight: 600,
          letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase',
          width: '100%', minHeight: 24, marginBottom: open ? 10 : 0,
        }}
      >
        <ChevronDown size={10} style={{ transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform 0.15s' }} />
        {title}
      </button>
      {open && children}
    </div>
  );
}

/* ── sort options ── */
const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'az', label: 'A–Z' },
  { value: 'za', label: 'Z–A' },
] as const;

/* ── wrapper ── */
export default function SearchPageWrapper() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: token.bg }} />}>
      <SearchPage />
    </Suspense>
  );
}

/* ── page ── */
function SearchPage() {
  const searchParams = useSearchParams();

  /* data */
  const [results, setResults] = useState<Film[]>([]);
  const [filterOptions, setFilterOptions] = useState<{
    genres: string[]; countries: string[]; languages: string[];
    moods: string[]; themes: string[]; movements: string[]; decades: number[];
  }>({ genres: [], countries: [], languages: [], moods: [], themes: [], movements: [], decades: [] });
  const [loading, setLoading] = useState(true);

  /* query + filters */
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [genres, setGenres] = useState<string[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [themes, setThemes] = useState<string[]>([]);
  const [movements, setMovements] = useState<string[]>([]);
  const [decade, setDecade] = useState<string>('');

  /* UI */
  const [sort, setSort] = useState('newest');
  const [showCount, setShowCount] = useState(48);
  const [filtersOpen, setFiltersOpen] = useState(false);
/* ── data load ── */
  useEffect(() => {
    (async () => {
      try {
        const [films, filters] = await Promise.all([
          searchFilms(''),
          getSearchFilters().catch(() => null),
        ]);
        setResults(films || []);
        if (filters) setFilterOptions(filters);
      } catch {}
      setLoading(false);
    })();
  }, []);

  /* ── memoised filter + sort ── */
  const hasActiveFilters =
    genres.length > 0 || countries.length > 0 || languages.length > 0 ||
    moods.length > 0 || themes.length > 0 ||
    movements.length > 0 || decade !== '';

  const clearAll = useCallback(() => {
    setGenres([]); setCountries([]); setLanguages([]);
    setMoods([]); setThemes([]);
    setMovements([]); setDecade('');
  }, []);

  const filtered = useMemo(() => {
    let list = [...results];

    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(f =>
        f.title.toLowerCase().includes(q) ||
        f.director?.toLowerCase().includes(q) ||
        f.genres?.some(g => g.toLowerCase().includes(q)) ||
        f.originCountry?.toLowerCase().includes(q)
      );
    }

    if (genres.length) list = list.filter(f => f.genres.some(g => genres.includes(g)));
    if (countries.length) list = list.filter(f => countries.includes(f.originCountry || ''));
    if (languages.length) list = list.filter(f =>
      f.language ? languages.some(l => (Array.isArray(f.language) ? f.language : [f.language]).includes(l)) : false
    );
    if (moods.length) list = list.filter(f => (f.mood || []).some(m => moods.includes(m)));
    if (themes.length) list = list.filter(f => (f.themes || []).some(t => themes.includes(t)));
    if (movements.length) list = list.filter(f => f.movement && movements.includes(f.movement));
    if (decade) {
      const d = parseInt(decade);
      list = list.filter(f => { const y = parseInt(f.year); return y >= d && y < d + 10; });
    }

    if (sort === 'az') list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'za') list.sort((a, b) => b.title.localeCompare(a.title));
    else if (sort === 'oldest') list.sort((a, b) => parseInt(a.year) - parseInt(b.year));
    else list.sort((a, b) => parseInt(b.year) - parseInt(a.year));

    return list;
  }, [results, query, genres, countries, languages, moods, themes, movements, decade, sort]);

  /* ── helpers ── */
  const decadeOptions = (filterOptions.decades || []).map(d => ({ value: String(d), label: `${d}s` }));

  const activeFilterCount =
    genres.length + countries.length + languages.length +
    moods.length + themes.length + movements.length +
    (decade ? 1 : 0);
/* ── filter panel ── */
  const filterPanel = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <FilterSection title="Genre" defaultOpen={filterOptions.genres.length <= 12}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {filterOptions.genres.map(g => (
            <FilterChip key={g} label={g} active={genres.includes(g)}
              onClick={() => setGenres(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g])} />
          ))}
        </div>
      </FilterSection>
      <FilterSection title="Country">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {filterOptions.countries.map(c => (
            <FilterChip key={c} label={c} active={countries.includes(c)}
              onClick={() => setCountries(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c])} />
          ))}
        </div>
      </FilterSection>
      {(filterOptions.moods || []).length > 0 && (
        <FilterSection title="Mood" defaultOpen={false}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {filterOptions.moods.map(m => (
              <FilterChip key={m} label={m} active={moods.includes(m)}
                onClick={() => setMoods(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m])} />
            ))}
          </div>
        </FilterSection>
      )}
      {(filterOptions.themes || []).length > 0 && (
        <FilterSection title="Theme" defaultOpen={false}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {filterOptions.themes.map(t => (
              <FilterChip key={t} label={t} active={themes.includes(t)}
                onClick={() => setThemes(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t])} />
            ))}
          </div>
        </FilterSection>
      )}
      {(filterOptions.movements || []).length > 0 && (
        <FilterSection title="Movement" defaultOpen={false}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {filterOptions.movements.map(m => (
              <FilterChip key={m} label={m} active={movements.includes(m)}
                onClick={() => setMovements(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m])} />
            ))}
          </div>
        </FilterSection>
      )}
      {decadeOptions.length > 0 && (
        <FilterSection title="Decade">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            <FilterChip label="Any" active={!decade} onClick={() => setDecade('')} />
            {decadeOptions.map(d => (
              <FilterChip key={d.value} label={d.label} active={decade === d.value}
                onClick={() => setDecade(prev => prev === d.value ? '' : d.value)} />
            ))}
          </div>
        </FilterSection>
      )}
      <FilterSection title="Language" defaultOpen={false}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {filterOptions.languages.map(l => (
            <FilterChip key={l} label={l} active={languages.includes(l)}
              onClick={() => setLanguages(prev => prev.includes(l) ? prev.filter(x => x !== l) : [...prev, l])} />
          ))}
        </div>
      </FilterSection>

      {hasActiveFilters && (
        <button type="button" onClick={clearAll}
          style={{
            marginTop: 8, padding: '7px 14px',
            background: 'transparent',
            border: `1px solid ${alpha(token.accent, 0.35)}`,
            fontFamily: font.body, fontSize: 10, fontWeight: 600,
            letterSpacing: '0.08em', color: token.accent, textTransform: 'uppercase',
            cursor: 'pointer', transition: 'opacity 0.15s',
          }}>
          Clear all filters
        </button>
      )}
    </div>
  );
/* ── loading ── */
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: token.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontFamily: font.mono, fontSize: 12, letterSpacing: '0.1em', color: token.muted }}>Loading films…</div>
      </div>
    );
  }

  /* ── render ── */
  return (
    <div className="ah-search" style={{ minHeight: '100vh', background: token.bg, color: token.text }}>
      <style>{SEARCH_CSS}</style>
      {/* page header */}
      <section className="ah-search-head">
        <h1 className="ah-search-title" style={{
          fontFamily: font.display, fontWeight: 800,
          color: token.text,
          margin: 0, lineHeight: 1.05, letterSpacing: '-0.02em',
        }}>
          Search the<br />library
        </h1>
        <p className="ah-search-lede" style={{
          fontFamily: font.body, fontWeight: 300,
          color: token.muted, margin: '18px 0 0', maxWidth: 560, lineHeight: 1.6,
        }}>
          Explore independent cinema by genre, country, and decade.
        </p>

        {/* search bar */}
        <div style={{ marginTop: 32, maxWidth: 600, position: 'relative' }}>
          <input
            type="search" inputMode="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, director, genre, country…"
            aria-label="Search films"
            style={{
              width: '100%', boxSizing: 'border-box',
              fontFamily: font.body, fontSize: 14, color: token.text,
              background: 'transparent', border: 'none',
              borderBottom: `1px solid ${alpha(token.muted, 0.4)}`,
              padding: '14px 40px 14px 0', outline: 'none', borderRadius: 0,
            }}
            onFocus={(e) => (e.currentTarget.style.borderBottomColor = token.apparatus)}
            onBlur={(e) => (e.currentTarget.style.borderBottomColor = alpha(token.muted, 0.4))}
          />
          <Search size={16} color={alpha(token.muted, 0.6)} style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} aria-hidden />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search"
              style={{ position: 'absolute', right: 28, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
              <X size={14} color={token.muted} />
            </button>
          )}
        </div>
      </section>
{/* body: sidebar + results */}
      <div className="ah-search-body">
        {/* narrow screens: the count and the filter disclosure trigger */}
        <div className="ah-search-mobile-head">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <SectionHeader label={`${filtered.length} films`} />
            <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(o => !o)}>
              <SlidersHorizontal size={12} style={{ marginRight: 4 }} />
              Filters{hasActiveFilters ? ` (${activeFilterCount})` : ''}
            </Button>
          </div>
        </div>

        {/* one filter panel: sticky sidebar on desktop, disclosure card on a phone */}
        <aside className={filtersOpen ? 'ah-search-side is-open' : 'ah-search-side'}>
          <div className="ah-search-side-label">
            <SectionHeader label="Filters" />
          </div>
          <div style={{ marginTop: 8 }}>{filterPanel}</div>
        </aside>

        {/* results */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="ah-search-sortbar">
            <div className="ah-search-count" style={{ fontFamily: font.mono, fontSize: 11, color: token.muted }}>
              {filtered.length} film{filtered.length !== 1 ? 's' : ''}
            </div>
            <div className="ah-search-sorts">
              {SORT_OPTIONS.map(o => (
                <button key={o.value} type="button" onClick={() => setSort(o.value)}
                  style={{
                    padding: '5px 10px', fontFamily: font.mono, fontSize: 10,
                    background: sort === o.value ? alpha(token.apparatus, 0.12) : 'transparent',
                    border: sort === o.value ? `1px solid ${alpha(token.apparatus, 0.35)}` : '1px solid transparent',
                    color: sort === o.value ? token.text : token.muted,
                    cursor: 'pointer', transition: 'all 0.15s',
                  }}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
{/* grid */}
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px 0' }}>
              <div style={{ fontFamily: font.body, fontSize: 14, color: token.muted }}>
                No films match your search. Try adjusting your filters.
              </div>
            </div>
          ) : (
            <div className="ah-search-grid">
              {filtered.slice(0, showCount).map(f => (
                <Link
                  key={f.id}
                  href={`/film/${f.id}`}
                  aria-label={`${f.title} (${f.year})`}
                  style={{ textDecoration: 'none', display: 'block' }}
                >
                  {/* poster */}
                  <div style={{
                    width: '100%', aspectRatio: '2/3', overflow: 'hidden',
                    background: token.surface, border: `1px solid ${token.hairline}`,
                  }}>
                    <img src={f.portrait} alt={f.title} loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  </div>
                  {/* meta */}
                  <div style={{ marginTop: 10, paddingLeft: 2 }}>
                    <div className="ah-search-card-title" style={{
                      fontFamily: font.display, fontWeight: 700,
                      textTransform: 'uppercase', color: token.text, lineHeight: 1.2,
                    }}>
                      {f.title}
                    </div>
                    <div style={{
                      fontFamily: font.mono, fontSize: 9.5, color: token.muted,
                      marginTop: 4, lineHeight: 1.3,
                    }}>
                      {f.year}{f.originCountry ? ` · ${f.originCountry}` : ''}{f.genres.length > 0 ? ` · ${f.genres[0]}` : ''}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* load more */}
          {filtered.length > showCount && (
            <div style={{ textAlign: 'center', marginTop: 40 }}>
              <Button variant="secondary" size="md" onClick={() => setShowCount(c => c + 48)}>
                Load More ({filtered.length - showCount} remaining)
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}