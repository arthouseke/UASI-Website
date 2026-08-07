'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X, ChevronDown } from 'lucide-react';
import { searchFilms, getSearchFilters } from '@/lib/films';
import { useWindowWidth } from '@/lib/data';
import type { Film } from '@/lib/allFilms';

function ChipGroup({ options, selected, onChange }: { options: string[]; selected: string[]; onChange: (v: string[]) => void }) {
  if (options.length === 0) return <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.2)', fontStyle: 'italic' }}>No data available yet</div>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {options.map(opt => {
        const active = selected.includes(opt);
        return (
          <button key={opt} onClick={() => onChange(active ? selected.filter(s => s !== opt) : [...selected, opt])}
            style={{ padding: '5px 10px', fontSize: 10, fontFamily: "'Inter', sans-serif", letterSpacing: '0.04em', background: active ? 'rgba(109,0,26,0.15)' : 'rgba(255,255,255,0.04)', border: active ? '1px solid rgba(109,0,26,0.3)' : '1px solid rgba(255,255,255,0.08)', color: active ? '#F4EFE7' : 'rgba(244,239,231,0.5)', cursor: 'pointer' }}>{opt}</button>
        );
      })}
    </div>
  );
}

function SingleSelect({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>{label}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        <button onClick={() => onChange('')} style={{ padding: '5px 10px', fontSize: 10, fontFamily: "'Inter', sans-serif", background: !value ? 'rgba(109,0,26,0.15)' : 'rgba(255,255,255,0.04)', border: !value ? '1px solid rgba(109,0,26,0.3)' : '1px solid rgba(255,255,255,0.08)', color: !value ? '#F4EFE7' : 'rgba(244,239,231,0.5)', cursor: 'pointer' }}>Any</button>
        {options.map(opt => {
          const active = value === opt.value;
          return (
            <button key={opt.value} onClick={() => onChange(opt.value)}
              style={{ padding: '5px 10px', fontSize: 10, fontFamily: "'Inter', sans-serif", background: active ? 'rgba(109,0,26,0.15)' : 'rgba(255,255,255,0.04)', border: active ? '1px solid rgba(109,0,26,0.3)' : '1px solid rgba(255,255,255,0.08)', color: active ? '#F4EFE7' : 'rgba(244,239,231,0.5)', cursor: 'pointer' }}>{opt.label}</button>
          );
        })}
      </div>
    </div>
  );
}

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'az', label: 'A–Z' },
  { value: 'za', label: 'Z–A' },
];

export default function SearchPage() {
  const router = useRouter();
  const w = useWindowWidth();
  const isMobile = w < 768;
  const pad = isMobile ? 24 : 64;

  const [results, setResults] = useState<Film[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterOptions, setFilterOptions] = useState<{
    genres: string[]; countries: string[]; languages: string[];
    moods: string[]; themes: string[]; crafts: string[]; movements: string[]; decades: number[];
  }>({ genres: [], countries: [], languages: [], moods: [], themes: [], crafts: [], movements: [], decades: [] });

  const DECADE_OPTIONS = useMemo(() => filterOptions.decades.map(d => ({ value: String(d), label: `${d}s` })), [filterOptions.decades]);

  const [query, setQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [genres, setGenres] = useState<string[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [themes, setThemes] = useState<string[]>([]);
  const [crafts, setCrafts] = useState<string[]>([]);
  const [movements, setMovements] = useState<string[]>([]);
  const [decade, setDecade] = useState('');
  const [sort, setSort] = useState('newest');

  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [showCount, setShowCount] = useState(24);

  useEffect(() => {
    (async () => {
      const [films, filters] = await Promise.all([searchFilms(query), getSearchFilters()]);
      setResults(films);
      setFilterOptions(filters);
      setLoading(false);
    })();
  }, [query]);

  const filtered = useMemo(() => {
    let list = [...results];
    if (genres.length) list = list.filter(f => f.genres.some(g => genres.includes(g)));
    if (countries.length) list = list.filter(f => countries.includes(f.originCountry));
    if (languages.length) list = list.filter(f => (Array.isArray(f.language) ? f.language : [f.language]).some(l => languages.includes(l)));
    if (moods.length) list = list.filter(f => (f.mood || []).some(m => moods.includes(m)));
    if (themes.length) list = list.filter(f => (f.themes || []).some(t => themes.includes(t)));
    if (crafts.length) list = list.filter(f => (f.craft || []).some(c => crafts.includes(c)));
    if (movements.length) list = list.filter(f => f.movement && movements.includes(f.movement));
    if (decade) list = list.filter(f => Math.floor(parseInt(f.year) / 10) * 10 === parseInt(decade));
    if (sort === 'newest') list.sort((a, b) => parseInt(b.year) - parseInt(a.year));
    else if (sort === 'oldest') list.sort((a, b) => parseInt(a.year) - parseInt(b.year));
    else if (sort === 'az') list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'za') list.sort((a, b) => b.title.localeCompare(a.title));
    return list;
  }, [results, genres, countries, languages, moods, themes, crafts, movements, decade, sort]);

  const hasActiveFilters = genres.length > 0 || countries.length > 0 || languages.length > 0 || moods.length > 0 || themes.length > 0 || crafts.length > 0 || movements.length > 0 || decade !== '';

  const goToFilm = (film: Film) => router.push(`/film/${film.id}`);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'rgba(244,239,231,0.2)', fontFamily: "'Inter', sans-serif", fontSize: 12, letterSpacing: '0.1em' }}>Loading&hellip;</div>
      </div>
    );
  }

  return (
    <div className="page-fade" style={{ minHeight: '100vh', background: '#111111', color: '#F4EFE7', padding: `${isMobile ? 28 : 48}px ${pad}px 80px` }}>
      {/* Search Bar */}
      <div style={{ position: 'relative', marginBottom: 28 }}>
        <Search size={14} color="rgba(244,239,231,0.3)" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
        <input type="text" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search films, directors, movements, themes..."
          style={{ width: '100%', padding: '12px 14px 12px 40px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none' }} />
        {query && (
          <button onClick={() => setQuery('')} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <X size={14} color="rgba(244,239,231,0.4)" />
          </button>
        )}
      </div>

      {/* Results bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <span style={{ fontSize: 11, color: 'rgba(244,239,231,0.35)', fontFamily: "'Inter', sans-serif" }}>{filtered.length} result{filtered.length !== 1 ? 's' : ''}</span>
        <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.06)' }} />
        <SingleSelect label="Sort" options={SORT_OPTIONS} value={sort} onChange={setSort} />
        <button onClick={() => setShowFilters(!showFilters)}
          style={{ padding: '6px 14px', background: hasActiveFilters ? 'rgba(109,0,26,0.15)' : 'transparent', border: hasActiveFilters ? '1px solid rgba(109,0,26,0.3)' : '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 10, letterSpacing: '0.06em', color: hasActiveFilters ? '#F4EFE7' : 'rgba(244,239,231,0.5)', display: 'flex', alignItems: 'center', gap: 4 }}>
          Filters {hasActiveFilters ? `(${[genres, countries, languages, moods, themes, crafts, movements].filter(a => a.length > 0).length + (decade ? 1 : 0)})` : ''} <ChevronDown size={10} />
        </button>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', padding: isMobile ? 16 : 24, marginBottom: 32 }}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 24 }}>
            <SingleSelect label="Decade" options={DECADE_OPTIONS} value={decade} onChange={setDecade} />
            <div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Genres</div>
              <ChipGroup options={filterOptions.genres} selected={genres} onChange={setGenres} />
            </div>
            <div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Country</div>
              <ChipGroup options={filterOptions.countries} selected={countries} onChange={setCountries} />
            </div>
            <div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Language</div>
              <ChipGroup options={filterOptions.languages} selected={languages} onChange={setLanguages} />
            </div>
            <div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Mood</div>
              <ChipGroup options={filterOptions.moods} selected={moods} onChange={setMoods} />
            </div>
            <div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Themes</div>
              <ChipGroup options={filterOptions.themes} selected={themes} onChange={setThemes} />
            </div>
            <div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Craft</div>
              <ChipGroup options={filterOptions.crafts} selected={crafts} onChange={setCrafts} />
            </div>
            <div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.25)', textTransform: 'uppercase', fontWeight: 500, fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>Movement</div>
              <ChipGroup options={filterOptions.movements} selected={movements} onChange={setMovements} />
            </div>
          </div>
          {hasActiveFilters && (
            <button onClick={() => { setGenres([]); setCountries([]); setLanguages([]); setMoods([]); setThemes([]); setCrafts([]); setMovements([]); setDecade(''); }}
              style={{ marginTop: 16, padding: '6px 14px', background: 'transparent', border: '1px solid rgba(224,85,85,0.3)', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 10, color: '#e05555' }}>
              Clear all filters
            </button>
          )}
        </div>
      )}

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '80px 0' }}>
          <div style={{ fontSize: 14, color: 'rgba(244,239,231,0.3)', fontFamily: "'Inter', sans-serif" }}>No films match your search. Try adjusting your filters.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(auto-fill, minmax(140px, 1fr))' : 'repeat(auto-fill, minmax(170px, 1fr))', gap: isMobile ? 12 : 16 }}>
          {filtered.slice(0, showCount).map(f => (
            <div key={f.id} onClick={() => goToFilm(f)} onMouseEnter={() => setHoveredId(f.id)} onMouseLeave={() => setHoveredId(null)}
              style={{ cursor: 'pointer', transition: 'transform 0.2s', transform: hoveredId === f.id ? 'translateY(-4px)' : 'translateY(0)' }}>
              <div style={{ width: '100%', aspectRatio: '2/3', overflow: 'hidden', border: hoveredId === f.id ? '1.5px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)', boxShadow: hoveredId === f.id ? '0 8px 30px rgba(0,0,0,0.5)' : '0 2px 8px rgba(0,0,0,0.2)', transition: 'border 0.2s' }}>
                <img src={f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s', transform: hoveredId === f.id ? 'scale(1.06)' : 'scale(1)' }} />
              </div>
              <div style={{ marginTop: 8, paddingLeft: 2 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: hoveredId === f.id ? '#6d001a' : '#C0C0C0', fontFamily: "'Inter', sans-serif", lineHeight: 1.3 }}>{f.title}</div>
                <div style={{ fontSize: 10, color: '#555', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>{f.year} · {f.genres[0]}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {filtered.length > showCount && (
        <div style={{ textAlign: 'center', marginTop: 32 }}>
          <button onClick={() => setShowCount(c => c + 24)}
            style={{ padding: '10px 28px', background: 'transparent', border: '1px solid rgba(244,239,231,0.15)', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', color: '#F4EFE7', textTransform: 'uppercase' }}>
            Load More ({filtered.length - showCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
