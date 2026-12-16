'use client';

import { useEffect, useState } from 'react';
import { ALL_FILMS } from './allFilms';
import { classifyBp } from './tokens';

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

/**
 * The width the server assumes, because it has no window. Every consumer must
 * render this value first so the client's first pass matches the server's HTML.
 */
const SSR_WIDTH = 1440;

/**
 * Reactive viewport width.
 *
 * The first render deliberately reports `SSR_WIDTH` on the client too, and the
 * real width arrives in the effect below. Reading `window.innerWidth` in a lazy
 * initializer looks cheaper but cannot work: the server has no window, so the
 * client's first pass disagreed with the server's markup and React threw the
 * server tree away on every viewport narrower than 1440. Consumers can only
 * branch on width safely because this hook is SSR-stable.
 */
export function useWindowWidth() {
  const [w, setW] = useState(SSR_WIDTH);
  useEffect(() => {
    const h = () => setW(window.innerWidth);
    h();
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  return w;
}

/**
 * Reactive breakpoint classification.
 * Returns `{ isMobile, isTablet, isDesktop, bp }` updated on every resize.
 *
 * Layout does not use this. Chrome and page structure are CSS-driven (DESIGN.md
 * § 9): both variants live in the markup and a media query picks one, so the
 * first paint matches the server at every width. A post-mount read is only for
 * a decision that genuinely changes behaviour, which today means how many items
 * a rail mounts and whether the player draws the compact transport.
 */
export function useBreakpoint() {
  const w = useWindowWidth();
  return classifyBp(w);
}
