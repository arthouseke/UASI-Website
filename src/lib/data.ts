'use client';

import { useEffect, useState } from 'react';
import { ALL_FILMS } from './allFilms';
import { classifyBp, type Breakpoint } from './tokens';

export const ICON_URL = '/assets/icons/WORDMARK.png';

export const FEATURED = {
  src: '/assets/images/hero/Spider-Man Into The Spiderverse.webp',
  title: 'Spider-Man: Into the Spider-Verse',
  year: 2018,
  director: 'Bob Persichetti, Peter Ramsey, Rodney Rothman',
  genre: 'Animation',
};

export const SOURCE_ITEMS = ALL_FILMS.map(f => ({
  id: f.id,
  url: f.portrait,
  title: f.title,
  year: f.year,
  genre: f.genres[0] || '',
}));

export const ORIGINALS = SOURCE_ITEMS.filter(item =>
  ['Interstellar', 'Aftersun', 'The Lighthouse', 'Parasite', 'La Haine', 'City of God'].includes(item.title)
);

export function useWindowWidth() {
  const [w, setW] = useState(() => typeof window !== 'undefined' ? window.innerWidth : 1440);
  useEffect(() => {
    const h = () => setW(window.innerWidth);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  return w;
}

/**
 * Reactive breakpoint classification.
 * Returns `{ isMobile, isTablet, isDesktop, bp }` updated on every resize.
 * Use instead of raw `w < 768` magic numbers.
 */
export function useBreakpoint() {
  const w = useWindowWidth();
  return classifyBp(w);
}
