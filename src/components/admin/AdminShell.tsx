'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3, Compass, Film, FileText, Inbox, KeyRound, Layout, LayoutDashboard, LogOut,
  Menu, PanelLeft, Settings, ShieldCheck, UserRound, Users, Wallet, X,
} from 'lucide-react';
import { ADMIN_NAV, ADMIN_CATEGORIES, ADMIN_NAV_FLAT } from '@/lib/adminPermissions';
import { token as t, font as f, alpha as a, palette as p, radius } from '@/lib/tokens';
import Wordmark from '@/components/Wordmark';
import AccountAvatar from '@/components/chrome/AccountAvatar';
import AdminMfaProvider from '@/components/admin/AdminMfaProvider';

const ICONS: Record<string, ReactNode> = {
  '/admin/overview': <LayoutDashboard size={14} />,
  '/admin/analytics': <BarChart3 size={14} />,
  '/admin/homepage': <Settings size={14} />,
  '/admin/discover': <Compass size={14} />,
  '/admin/collections': <Layout size={14} />,
  '/admin/films': <Film size={14} />,
  '/admin/people': <Users size={14} />,
  '/admin/first-draft': <FileText size={14} />,
  '/admin/submissions': <Inbox size={14} />,
  '/admin/creators': <Users size={14} />,
  '/admin/payouts': <Wallet size={14} />,
};

// The admin brand always routes back to the admin overview.
function AdminWordmark({ size, small = false }: { size: number; small?: boolean }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 6 }}>
      <Wordmark size={size} href="/admin/overview" />
      {!small && <span style={{ fontSize: 8, letterSpacing: '0.14em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 }}>Admin</span>}
    </div>
  );
}

/**
 * The shell is one tree whose chrome responds to a media query, not a tree
 * chosen by a JS width read. The server has no window, so a width branch at
 * render time guarantees the client's first pass disagrees with the server's
 * HTML; and swapping the whole tree would mount `children` twice, which for the
 * wizard means two uploads and two sets of effects. Only the chrome changes
 * across the breakpoint, so only the chrome is expressed twice.
 */
const SHELL_CSS = `
  .ah-shell { min-height: 100vh; }
  .ah-shell-rail { display: none; }
  .ah-shell-main { display: flex; flex-direction: column; min-height: 100vh; }
  .ah-shell-bar {
    display: flex; align-items: center; height: 60px; padding: 0 16px;
    position: sticky; top: 0; z-index: 40;
    border-bottom: 1px solid ${a(t.text, 0.06)}; background: ${t.bg};
  }
  .ah-shell-bar-narrow { display: flex; align-items: center; justify-content: space-between; width: 100%; }
  .ah-shell-bar-wide { display: none; }
  .ah-shell-content { padding: 16px; }
  .ah-shell-drawer { background: ${t.bg}; border-bottom: 1px solid ${a(t.text, 0.06)}; }

  @media (min-width: 768px) {
    .ah-shell { height: 100vh; display: flex; overflow: hidden; }
    .ah-shell-rail {
      display: flex; height: 100%; flex-shrink: 0; flex-direction: column;
      overflow: hidden; border-right: 1px solid ${a(t.text, 0.06)}; background: ${t.bg};
    }
    .ah-shell-main { flex: 1; min-width: 0; height: 100%; min-height: 0; }
    .ah-shell-bar { height: 56px; flex-shrink: 0; padding: 0 20px; gap: 10px; position: relative; }
    .ah-shell-bar-narrow { display: none; }
    .ah-shell-bar-wide { display: flex; align-items: center; gap: 10px; flex: 1; }
    .ah-shell-content { flex: 1; min-height: 0; overflow: auto; padding: 24px clamp(24px, 4vw, 60px); }
    /* The drawer is the narrow layout's nav; the rail owns that job on desktop. */
    .ah-shell-drawer { display: none; }
  }
`;

export default function AdminShell({ superAdmin, permissions, children, email = '', avatarUrl = null }: { superAdmin: boolean; permissions: string[]; children: ReactNode; email?: string; avatarUrl?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  // Persisted collapse state for the desktop sidebar.
  const [collapsed, setCollapsed] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem('ah_sidebar_collapsed') === '1');

  const can = (permission: string) => superAdmin || permissions.includes(permission);
  const active = (href: string) => pathname === href;

  const sectionTitle = (() => {
    const hit = ADMIN_NAV_FLAT.find((i) => active(i.href));
    return hit?.label ?? 'Admin';
  })();

  const scope = (() => {
    if (superAdmin) return 'Full access';
    const labels = new Set<string>();
    for (const perm of permissions) for (const cat of ADMIN_CATEGORIES) if (cat.permissions.includes(perm)) labels.add(cat.label);
    return labels.size ? [...labels].join(' · ') : 'No access';
  })();

  const itemStyle = (href: string): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '11px 20px',
    background: active(href) ? a(p.protest, 0.14) : 'transparent',
    borderRadius: radius.md,
    fontFamily: f.body, fontSize: 13, fontWeight: active(href) ? 600 : 400,
    color: active(href) ? t.text : t.muted, textAlign: 'left',
    textDecoration: 'none', boxSizing: 'border-box',
  });

  const itemStyleRail = (href: string): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: 40,
    background: active(href) ? a(p.protest, 0.14) : 'transparent',
    borderRadius: radius.md,
    color: active(href) ? t.text : t.muted, textDecoration: 'none',
  });

  const signOut = async () => {
    const { createClient } = await import('@/lib/supabase/client');
    await createClient().auth.signOut();
    router.push('/');
  };
  const toggleCollapsed = () => {
    const v = !collapsed;
    setCollapsed(v);
    if (typeof localStorage !== 'undefined') localStorage.setItem('ah_sidebar_collapsed', v ? '1' : '0');
  };

  const navFull = (
    <>
      {ADMIN_NAV.map((cat) => {
        const items = cat.items.filter((i) => can(i.permission));
        if (items.length === 0) return null;
        return (
          <div key={cat.category}>
            <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 }}>{cat.category}</div>
            {items.map((i) => (
              <Link key={i.href} href={i.href} onClick={() => setMenuOpen(false)} title={i.label} style={itemStyle(i.href)}>{ICONS[i.href]} {i.label}</Link>
            ))}
          </div>
        );
      })}
      {superAdmin && (
        <div>
          <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 }}>Access</div>
          <Link href="/admin/team" onClick={() => setMenuOpen(false)} title="Team & Access" style={itemStyle('/admin/team')}><ShieldCheck size={14} /> Team &amp; Access</Link>
        </div>
      )}
    </>
  );

  const navRail = (
    <>
      {ADMIN_NAV.map((cat) => {
        const items = cat.items.filter((i) => can(i.permission));
        if (items.length === 0) return null;
        return (
          <div key={cat.category}>
            {items.map((i) => (
              <Link key={i.href} href={i.href} title={i.label} aria-label={i.label} style={itemStyleRail(i.href)}>{ICONS[i.href]}</Link>
            ))}
          </div>
        );
      })}
      {superAdmin && (
        <Link href="/admin/team" title="Team & Access" aria-label="Team & Access" style={itemStyleRail('/admin/team')}><ShieldCheck size={14} /></Link>
      )}
    </>
  );

  return (
    <AdminMfaProvider>
      <style>{SHELL_CSS}</style>
      {/* One viewport tall on desktop, never a document that grows: the rail is a
          frame, so the account row is pinned at its foot and never scrolls away
          behind a long page. The content column does the scrolling. */}
      <div className="ah-shell" style={{ background: t.bg, color: t.text, fontFamily: f.body }}>
        {/* Sidebar / collapsible rail — desktop only, hidden by the media query */}
        <div className="ah-shell-rail" style={{ width: collapsed ? 64 : 220 }}>
          {!collapsed && (
            <div style={{ padding: '18px 20px 12px', borderBottom: `1px solid ${a(t.text, 0.06)}`, textAlign: 'left' }}>
              <AdminWordmark size={15} />
            </div>
          )}
          {/* Only the nav scrolls, and only when the viewport is too short to
              hold it (Admin carries eleven destinations across five groups). The
              wordmark and the account row sit outside the scroller so neither
              can be pushed off screen. */}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>{collapsed ? navRail : navFull}</div>
          <div style={{ flexShrink: 0, padding: collapsed ? '8px' : '12px 20px', borderTop: `1px solid ${a(t.text, 0.06)}`, textAlign: collapsed ? 'center' : 'left' }}>
            {collapsed ? (
              <Link href="/admin/account" title="Account & security" aria-label="Account & security" style={itemStyleRail('/admin/account')}><AccountAvatar src={avatarUrl} email={email} size={26} /></Link>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <AccountAvatar src={avatarUrl} email={email} size={28} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 11, color: a(p.newsprint, 0.85), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{email || 'Admin'}</div>
                    <div style={{ fontSize: 9, letterSpacing: '0.08em', color: t.muted, textTransform: 'uppercase' }}>{scope}</div>
                  </div>
                  <Link href="/admin/account" title="Account & security" aria-label="Account & security" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 24, minHeight: 24, color: t.muted, textDecoration: 'none' }}><KeyRound size={13} /></Link>
                </div>
                <button onClick={signOut} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 24, background: 'none', border: 'none', cursor: 'pointer', color: t.muted, fontSize: 11, fontFamily: f.body, padding: 0 }}><LogOut size={13} /> Sign out</button>
              </>
            )}
          </div>
        </div>

        {/* Main: top bar + content */}
        <div className="ah-shell-main">
          <header className="ah-shell-bar">
            <div className="ah-shell-bar-narrow">
              <AdminWordmark size={20} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button onClick={signOut} title="Sign out" aria-label="Sign out" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: a(p.newsprint, 0.5) }}><LogOut size={17} /></button>
                <button onClick={() => setMenuOpen(!menuOpen)} title="Menu" aria-label="Menu" aria-expanded={menuOpen} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: t.text }}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
              </div>
            </div>
            <div className="ah-shell-bar-wide">
              <button onClick={toggleCollapsed} title="Collapse / expand sidebar" aria-label="Toggle sidebar" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, background: 'transparent', border: 'none', cursor: 'pointer', color: a(p.newsprint, 0.6) }}><PanelLeft size={17} /></button>
              <div style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{sectionTitle}</div>
              <div style={{ flex: 1 }} />
            </div>
          </header>

          {menuOpen && (
            <div className="ah-shell-drawer">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', fontSize: 11, color: a(p.newsprint, 0.75), fontFamily: f.mono }}>
                <AccountAvatar src={avatarUrl} email={email} size={22} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{email || 'Admin'}</span>
              </div>
              <Link href="/admin/account" onClick={() => setMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 20px', color: t.text, fontSize: 13, textDecoration: 'none', fontFamily: f.body, fontWeight: 600 }}><UserRound size={14} /> Account &amp; security</Link>
              {navFull}
            </div>
          )}

          <div className="ah-shell-content">{children}</div>
        </div>
      </div>
    </AdminMfaProvider>
  );
}
