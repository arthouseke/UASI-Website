'use client';

import { useState, useMemo, useEffect, Suspense, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, X, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { searchFilms, getSearchFilters } from '@/lib/films';
import { useBreakpoint } from '@/lib/data';
import { alpha, font, token, radius, control, cardCols } from '@/lib/tokens';
import SectionHeader from '@/components/ui/SectionHeader';
import { Button } from '@/components/ui/Button';
import type { Film } from '@/lib/allFilms';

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
        color: active ? token.text : alpha(token.text, 0.5),
        borderRadius: radius.sharp,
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
          width: '100%', marginBottom: open ? 10 : 0,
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
  const { isMobile, isTablet, isDesktop } = useBreakpoint();

  /* data */
  const [results, setResults] = useState<Film[]>([]);
  const [filterOptions, setFilterOptions] = useState<{
    genres: string[]; countries: string[]; languages: string[];
    moods: string[]; themes: string[]; crafts: string[]; movements: string[]; decades: number[];
  }>({ genres: [], countries: [], languages: [], moods: [], themes: [], crafts: [], movements: [], decades: [] });
  const [loading, setLoading] = useState(true);

  /* query + filters */
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [genres, setGenres] = useState<string[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [themes, setThemes] = useState<string[]>([]);
  const [crafts, setCrafts] = useState<string[]>([]);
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
    moods.length > 0 || themes.length > 0 || crafts.length > 0 ||
    movements.length > 0 || decade !== '';

  const clearAll = useCallback(() => {
    setGenres([]); setCountries([]); setLanguages([]);
    setMoods([]); setThemes([]); setCrafts([]);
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
    if (crafts.length) list = list.filter(f => (f.craft || []).some(c => crafts.includes(c)));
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
  }, [results, query, genres, countries, languages, moods, themes, crafts, movements, decade, sort]);

  /* ── helpers ── */
  const decadeOptions = (filterOptions.decades || []).map(d => ({ value: String(d), label: `${d}s` }));

  const padX = isMobile ? 24 : isTablet ? '4vw' : '6vw';
  const gridCols = isMobile ? 'repeat(2, 1fr)' : isTablet ? 'repeat(3, 1fr)' : isDesktop ? 'repeat(4, 1fr)' : 'repeat(5, 1fr)';
  const gridGap = isMobile ? 12 : isTablet ? 16 : 20;

  const activeFilterCount =
    genres.length + countries.length + languages.length +
    moods.length + themes.length + crafts.length + movements.length +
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
      {(filterOptions.crafts || []).length > 0 && (
        <FilterSection title="Craft" defaultOpen={false}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {filterOptions.crafts.map(c => (
              <FilterChip key={c} label={c} active={crafts.includes(c)}
                onClick={() => setCrafts(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c])} />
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
        <div style={{ fontFamily: font.mono, fontSize: 12, letterSpacing: '0.1em', color: alpha(token.text, 0.2) }}>Loading films…</div>
      </div>
    );
  }

  /* ── render ── */
  return (
    <div style={{ minHeight: '100vh', background: token.bg, color: token.text }}>
      {/* page header */}
      <section style={{ padding: `60px ${padX} 48px` }}>
        <h1 style={{
          fontFamily: font.display, fontWeight: 800,
          fontSize: isMobile ? 32 : isTablet ? 44 : 56, color: token.text,
          margin: 0, lineHeight: 1.05, letterSpacing: '-0.02em',
        }}>
          Search the<br />collection
        </h1>
        <p style={{
          fontFamily: font.body, fontWeight: 300, fontSize: isMobile ? 13 : 15,
          color: token.muted, margin: '18px 0 0', maxWidth: 560, lineHeight: 1.6,
        }}>
          Explore independent cinema by genre, country, decade, and craft.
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
      <div style={{
        display: isMobile ? 'block' : 'flex',
        gap: isMobile ? 0 : isTablet ? 32 : 48,
        padding: `0 ${padX} 80px`,
        alignItems: 'flex-start',
      }}>
        {/* desktop filter sidebar */}
        {!isMobile && (
          <div style={{ width: isTablet ? 200 : 240, flexShrink: 0, position: 'sticky', top: 84 }}>
            <SectionHeader label="Filters" />
            <div style={{ marginTop: 8 }}>{filterPanel}</div>
          </div>
        )}

        {/* mobile filter toggle */}
        {isMobile && (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <SectionHeader label={`${filtered.length} films`} />
              <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(o => !o)}>
                <SlidersHorizontal size={12} style={{ marginRight: 4 }} />
                Filters{hasActiveFilters ? ` (${activeFilterCount})` : ''}
              </Button>
            </div>
            {filtersOpen && (
              <div style={{ marginTop: 16, padding: 16, background: token.surface, border: `1px solid ${token.line}`, borderRadius: radius.sharp }}>
                {filterPanel}
              </div>
            )}
          </div>
        )}

        {/* results */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* desktop sort bar */}
          {!isMobile && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
              <div style={{ fontFamily: font.mono, fontSize: 11, color: token.muted }}>
                {filtered.length} film{filtered.length !== 1 ? 's' : ''}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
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
          )}

          {/* mobile sort */}
          {isMobile && (
            <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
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
          )}
{/* grid */}
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px 0' }}>
              <div style={{ fontFamily: font.body, fontSize: 14, color: alpha(token.text, 0.3) }}>
                No films match your search. Try adjusting your filters.
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: gridGap }}>
              {filtered.slice(0, showCount).map(f => (
                <Link
                  key={f.id}
                  href={`/film/${f.id}`}
                  className="ah-bracket-card"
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
                    <div style={{
                      fontFamily: font.display, fontWeight: 700, fontSize: isMobile ? 12 : 13.5,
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