// Single source of truth for the granular admin permission model
// (docs/arthouse-admin-permissions-spec.md). Thirteen keys, grouped into the five
// category headers that group Admin's nav — the categories are navigation
// grouping only, never permission boundaries.

export const ADMIN_CATEGORIES: { key: string; label: string; permissions: string[] }[] = [
  { key: 'overview', label: 'Overview', permissions: ['overview.dashboard', 'overview.analytics'] },
  {
    key: 'content',
    label: 'Content',
    permissions: [
      'content.hero_landing',
      'content.homepage_sections',
      'content.collections',
      'content.films',
      'content.first_draft',
    ],
  },
  {
    key: 'trust',
    label: 'Trust & Standards',
    permissions: ['trust.standards', 'trust.submissions', 'trust.trust_safety'],
  },
  { key: 'people', label: 'People', permissions: ['people.creators', 'people.people', 'people.users'] },
  { key: 'money', label: 'Money', permissions: ['money.payouts'] },
];

export const PERMISSION_KEYS: string[] = ADMIN_CATEGORIES.flatMap((c) => c.permissions);

export type AdminPermissionKey = (typeof PERMISSION_KEYS)[number];

export const PERMISSION_LABELS: Record<string, string> = {
  'overview.dashboard': 'Dashboard',
  'overview.analytics': 'Analytics',
  'content.hero_landing': 'Homepage Hero (legacy)',
  'content.homepage_sections': 'Homepage & Discover',
  'content.collections': 'Collections',
  'content.films': 'Films',
  'content.first_draft': 'The First Draft',
  'trust.standards': 'Trust & Standards',
  'trust.submissions': 'Submissions',
  'trust.trust_safety': 'Trust & Safety',
  'people.creators': 'Creators',
  'people.people': 'People',
  'people.users': 'Users',
  'money.payouts': 'Payouts',
};

export interface AdminNavItem {
  href: string;
  label: string;
  permission: string;
}

// Ordered nav for the Admin shell. Each item maps to exactly one permission_key.
// Overview / Standards / Trust & Safety / Users / Payouts pages aren't built yet,
// so they don't appear here — they slot in as their pages land (a new page = a new
// AdminNavItem, not a schema change).
export const ADMIN_NAV: { category: string; items: AdminNavItem[] }[] = [
  {
    category: 'Overview',
    items: [
      { href: '/admin/overview', label: 'Dashboard', permission: 'overview.dashboard' },
      { href: '/admin/analytics', label: 'Analytics', permission: 'overview.analytics' },
    ],
  },
  {
    category: 'Content',
    items: [
      { href: '/admin/homepage', label: 'Homepage', permission: 'content.homepage_sections' },
      { href: '/admin/discover', label: 'Discover', permission: 'content.homepage_sections' },
      { href: '/admin/collections', label: 'Collections', permission: 'content.collections' },
      { href: '/admin/films', label: 'Films', permission: 'content.films' },
      { href: '/admin/first-draft', label: 'The First Draft', permission: 'content.first_draft' },
    ],
  },
  {
    category: 'Trust & Standards',
    items: [{ href: '/admin/submissions', label: 'Submissions', permission: 'trust.submissions' }],
  },
  {
    category: 'People',
    items: [{ href: '/admin/creators', label: 'Creators', permission: 'people.creators' }, { href: '/admin/people', label: 'People', permission: 'people.people' }],
  },
  {
    category: 'Money',
    items: [{ href: '/admin/payouts', label: 'Payouts', permission: 'money.payouts' }],
  },
];

export const ADMIN_NAV_FLAT: AdminNavItem[] = ADMIN_NAV.flatMap((c) => c.items);
