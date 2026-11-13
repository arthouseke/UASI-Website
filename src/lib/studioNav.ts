/**
 * Studio navigation — one source of truth for the shell, the route pages and
 * the views.
 *
 * The Studio surface is the Creator counterpart of the Admin console: same
 * sidebar grammar (220px ↔ 64px rail, category-grouped items, sticky header
 * with the section title), one route per destination. This module is the
 * analogue of `adminPermissions.ts` without the permission work — a creator
 * is granted their whole workbench by `is_creator`, so every item is always
 * visible.
 *
 * Upload is deliberately NOT a navigation item, exactly as in Admin: it is an
 * action on Films (`/studio/films/new`) and on a draft (`/studio/films/<id>/edit`),
 * which is why `isStudioActive` is prefix-aware — those two routes still read
 * as Films in the rail.
 */

export interface StudioNavItem {
  href: string;
  label: string;
}

export interface StudioNavCategory {
  category: string;
  items: StudioNavItem[];
}

export const STUDIO_CATEGORIES: StudioNavCategory[] = [
  {
    category: 'Workbench',
    items: [
      { href: '/studio/overview', label: 'Overview' },
      { href: '/studio/films', label: 'Films' },
    ],
  },
  {
    category: 'Performance',
    items: [
      { href: '/studio/analytics', label: 'Analytics' },
      { href: '/studio/revenue', label: 'Revenue' },
    ],
  },
  {
    category: 'Account',
    items: [{ href: '/studio/settings', label: 'Settings' }],
  },
];

export const STUDIO_NAV_FLAT: StudioNavItem[] = STUDIO_CATEGORIES.flatMap((c) => c.items);

/** The address of every Studio destination, for callbacks that used to take a view name. */
export type StudioView = 'overview' | 'films' | 'analytics' | 'revenue' | 'settings' | 'upload';

const VIEW_HREF: Record<StudioView, string> = {
  overview: '/studio/overview',
  films: '/studio/films',
  analytics: '/studio/analytics',
  revenue: '/studio/revenue',
  settings: '/studio/settings',
  upload: '/studio/films/new',
};

export function studioHref(view: StudioView): string {
  return VIEW_HREF[view];
}

/**
 * Active state is exact-or-child: `/studio/films` stays lit on
 * `/studio/films/new` and `/studio/films/645/edit`, because both are the Films
 * destination doing its job rather than new destinations of their own.
 */
export function isStudioActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The sticky header's title. Upload and edit are the two routes that are not
 * navigation items, so they name themselves rather than inheriting "Films".
 */
export function studioSectionTitle(pathname: string): string {
  if (pathname === '/studio/films/new') return 'Upload film';
  if (/^\/studio\/films\/[^/]+\/edit$/.test(pathname)) return 'Edit film';
  const hit = STUDIO_NAV_FLAT.find((item) => isStudioActive(pathname, item.href));
  return hit?.label ?? 'Studio';
}
