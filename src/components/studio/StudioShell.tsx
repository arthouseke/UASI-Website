'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeft, BarChart3, Film, LayoutDashboard, LogOut, Menu, PanelLeft, Settings, UserRound, Wallet, X,
} from 'lucide-react';
import { STUDIO_CATEGORIES, isStudioActive, studioSectionTitle } from '@/lib/studioNav';
import { token as t, font as f, alpha as a, palette as p, radius } from '@/lib/tokens';
import Wordmark from '@/components/Wordmark';
import AccountAvatar from '@/components/chrome/AccountAvatar';

/**
 * The Studio shell — the Creator surface's answer to `AdminShell`.
 *
 * Three differences from Admin, all deliberate:
 *   1. the wordmark reads "Studio" rather than "Admin";
 *   2. the bottom user row's scope line is the account type ("Creator"), since
 *      a creator has no per-permission scope to summarise;
 *   3. the header keeps a "Back to browsing" link, because a creator is also a
 *      member and must be able to leave their workbench without signing out.
 *
 * Everything else — the 220px ↔ 64px rail, the category-grouped nav, the 56px
 * sticky header with the section title, the 60px mobile bar + drawer, the
 * content padding — is the Admin grammar on purpose. Two workbenches that
 * behave differently for no reason read as two products.
 */

const ICONS: Record<string, ReactNode> = {
  '/studio/overview': <LayoutDashboard size={14} />,
  '/studio/films': <Film size={14} />,
  '/studio/analytics': <BarChart3 size={14} />,
  '/studio/revenue': <Wallet size={14} />,
  '/studio/settings': <Settings size={14} />,
};

// The Studio brand always routes back to the workbench overview.
function StudioWordmark({ size, small = false }: { size: number; small?: boolean }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 6 }}>
      <Wordmark size={size} href="/studio/overview" />
      {!small && <span style={{ fontSize: 8, letterSpacing: '0.14em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 }}>Studio</span>}
    </div>
  );
}

/**
 * The shell is one tree whose chrome responds to a media query, not a tree
 * chosen by a JS width read — the server has no window, so a width branch at
 * render time guarantees the client's first pass disagrees with the server's
 * HTML. Swapping the whole tree would also mount `children` twice, and the
 * wizard's children own an upload. Only the chrome changes across the
 * breakpoint, so only the chrome is expressed twice.
 */
const SHELL_CSS = `
  .ah-st-shell { min-height: 100vh; }
  .ah-st-rail { display: none; }
  .ah-st-main { display: flex; flex-direction: column; min-height: 100vh; }
  .ah-st-bar {
    display: flex; align-items: center; height: 60px; padding: 0 16px;
    position: sticky; top: 0; z-index: 40;
    border-bottom: 1px solid ${a(t.text, 0.06)}; background: ${t.bg};
  }
  .ah-st-bar-narrow { display: flex; align-items: center; justify-content: space-between; width: 100%; }
  .ah-st-bar-wide { display: none; }
  .ah-st-content { padding: 16px; }
  .ah-st-drawer { background: ${t.bg}; border-bottom: 1px solid ${a(t.text, 0.06)}; }

  @media (min-width: 768px) {
    .ah-st-shell { height: 100vh; display: flex; overflow: hidden; }
    .ah-st-rail {
      display: flex; height: 100%; flex-shrink: 0; flex-direction: column;
      overflow: hidden; border-right: 1px solid ${a(t.text, 0.06)}; background: ${t.bg};
    }
    .ah-st-main { flex: 1; min-width: 0; height: 100%; min-height: 0; }
    .ah-st-bar { height: 56px; flex-shrink: 0; padding: 0 20px; gap: 10px; position: relative; }
    .ah-st-bar-narrow { display: none; }
    .ah-st-bar-wide { display: flex; align-items: center; gap: 10px; flex: 1; }
    .ah-st-content { flex: 1; min-height: 0; overflow: auto; padding: 24px clamp(24px, 4vw, 60px); }
    /* The drawer is the narrow layout's nav; the rail owns that job on desktop. */
    .ah-st-drawer { display: none; }
  }
`;

export default function StudioShell({ email = '', avatarUrl = null, children }: { email?: string; avatarUrl?: string | null; children: ReactNode }) {
  const pathname = usePathname() || '';
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  // Persisted collapse state for the desktop sidebar — shared with Admin on
  // purpose, so a person working in both does not re-learn the rail each time.
  const [collapsed, setCollapsed] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem('ah_sidebar_collapsed') === '1');

  const active = (href: string) => isStudioActive(pathname, href);
  const sectionTitle = studioSectionTitle(pathname);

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

  const browseLink = (compact = false) => (
    <Link
      href="/profile"
      onClick={() => setMenuOpen(false)}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none',
        fontFamily: f.body, fontSize: 12, fontWeight: 500, color: t.muted,
        border: `1px solid ${t.hairline}`, borderRadius: radius.md,
        padding: compact ? '8px 12px' : '8px 14px', minHeight: 36, boxSizing: 'border-box', whiteSpace: 'nowrap',
      }}
    >
      <ArrowLeft size={13} aria-hidden /> {compact ? 'Browse' : 'Back to browsing'}
    </Link>
  );

  const navFull = (
    <>
      {STUDIO_CATEGORIES.map((cat) => (
        <div key={cat.category}>
          <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 }}>{cat.category}</div>
          {cat.items.map((i) => (
            <Link key={i.href} href={i.href} onClick={() => setMenuOpen(false)} title={i.label} style={itemStyle(i.href)}>{ICONS[i.href]} {i.label}</Link>
          ))}
        </div>
      ))}
    </>
  );

  const navRail = (
    <>
      {STUDIO_CATEGORIES.map((cat) => (
        <div key={cat.category}>
          {cat.items.map((i) => (
            <Link key={i.href} href={i.href} title={i.label} aria-label={i.label} style={itemStyleRail(i.href)}>{ICONS[i.href]}</Link>
          ))}
        </div>
      ))}
    </>
  );

  return (
    <>
      <style>{SHELL_CSS}</style>
      {/* One viewport tall on desktop, never a document that grows: the rail is a
          frame, so the account row is pinned at its foot and never scrolls away
          behind a long page. The content column does the scrolling. */}
      <div className="ah-st-shell" style={{ background: t.bg, color: t.text, fontFamily: f.body }}>
        {/* Sidebar / collapsible rail — desktop only, hidden by the media query */}
        <div className="ah-st-rail" style={{ width: collapsed ? 64 : 220 }}>
          {!collapsed && (
            <div style={{ padding: '18px 20px 12px', borderBottom: `1px solid ${a(t.text, 0.06)}`, textAlign: 'left' }}>
              <StudioWordmark size={15} />
            </div>
          )}
          {/* Only the nav scrolls, and only when the viewport cannot hold it. The
              wordmark and the account row live outside the scroller, so neither
              can be scrolled away. */}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>{collapsed ? navRail : navFull}</div>
          <div style={{ flexShrink: 0, padding: collapsed ? '8px' : '12px 20px', borderTop: `1px solid ${a(t.text, 0.06)}`, textAlign: collapsed ? 'center' : 'left' }}>
            {collapsed ? (
              <Link href="/studio/settings" title="Account & security" aria-label="Account & security" style={itemStyleRail('/studio/settings')}><AccountAvatar src={avatarUrl} email={email} size={26} /></Link>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <AccountAvatar src={avatarUrl} email={email} size={28} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 11, color: a(p.newsprint, 0.85), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{email || 'Creator'}</div>
                    <div style={{ fontSize: 9, letterSpacing: '0.08em', color: t.muted, textTransform: 'uppercase' }}>Creator</div>
                  </div>
                  <Link href="/studio/settings" title="Account & security" aria-label="Account & security" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 24, minHeight: 24, color: t.muted, textDecoration: 'none' }}><UserRound size={13} /></Link>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                  <button onClick={signOut} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 24, background: 'none', border: 'none', cursor: 'pointer', color: t.muted, fontSize: 11, fontFamily: f.body, padding: 0 }}><LogOut size={13} /> Sign Out</button>
                  <Link href="/profile" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 24, color: t.muted, fontSize: 11, fontFamily: f.body, textDecoration: 'none' }}><ArrowLeft size={12} aria-hidden /> Browse</Link>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Main: top bar + content */}
        <div className="ah-st-main">
          <header className="ah-st-bar">
            <div className="ah-st-bar-narrow">
              <StudioWordmark size={20} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button onClick={signOut} title="Sign out" aria-label="Sign out" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: a(p.newsprint, 0.5) }}><LogOut size={17} /></button>
                <button onClick={() => setMenuOpen(!menuOpen)} title="Menu" aria-label="Menu" aria-expanded={menuOpen} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: t.text }}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
              </div>
            </div>
            <div className="ah-st-bar-wide">
              <button onClick={toggleCollapsed} title="Collapse / expand sidebar" aria-label="Toggle sidebar" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, background: 'transparent', border: 'none', cursor: 'pointer', color: a(p.newsprint, 0.6) }}><PanelLeft size={17} /></button>
              <div style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{sectionTitle}</div>
              <div style={{ flex: 1 }} />
              {browseLink()}
            </div>
          </header>

          {menuOpen && (
            <div className="ah-st-drawer">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', fontSize: 11, color: a(p.newsprint, 0.75), fontFamily: f.mono }}>
                <AccountAvatar src={avatarUrl} email={email} size={22} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{email || 'Creator'}</span>
              </div>
              <div style={{ padding: '4px 20px 10px' }}>{browseLink(true)}</div>
              <Link href="/studio/settings" onClick={() => setMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 20px', color: t.text, fontSize: 13, textDecoration: 'none', fontFamily: f.body, fontWeight: 600 }}><UserRound size={14} /> Account &amp; security</Link>
              {navFull}
            </div>
          )}

          <div className="ah-st-content">{children}</div>
        </div>
      </div>
    </>
  );
}
