'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  Compass, Search as SearchIcon, FileText, Film, User, LogOut, Menu, X, Home as HomeIcon,
  type LucideIcon,
} from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import { createClient } from '@/lib/supabase/client';
import { alpha, font, radius, token } from '@/lib/tokens';

/** Shared header height — pages that sit under the fixed header pad by this. */
export const HEADER_HEIGHT = 60;

const NAV_ITEMS: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: '/dashboard', label: 'Home', Icon: HomeIcon },
  { href: '/browse', label: 'Discover', Icon: Compass },
  { href: '/search', label: 'Search', Icon: SearchIcon },
  { href: '/first-draft', label: 'The First Draft', Icon: FileText },
];

/**
 * The one subscriber header. Transparent at scroll-top on Home (so the hero
 * bleeds under the wordmark + nav), solid Void everywhere else (DESIGN.md §9).
 *
 * The wide and narrow layouts are both rendered and swapped by a media query in
 * `.ah-hdr` rather than by a JS width read, because a width read cannot match
 * between the server (no window) and the client, which threw away the server
 * tree and re-rendered the header on every phone.
 */
export default function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [isCreator, setIsCreator] = useState(false);
  const [hasUser, setHasUser] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setHasUser(true);
        setDisplayName(user.email?.split('@')[0] || '');
        const { data: profile } = await (supabase.from('profiles') as any)
          .select('avatar_url, display_name, is_creator')
          .eq('id', user.id)
          .single();
        if (profile) {
          setAvatarUrl(profile.avatar_url);
          if (profile.display_name) setDisplayName(profile.display_name);
          setIsCreator(profile.is_creator === true);
        }
      }
      setAuthChecked(true);
    })();
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isHome = pathname === '/dashboard';
  const transparent = isHome && !scrolled;

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setHasUser(false);
    setAvatarOpen(false);
    setMobileOpen(false);
    router.push('/');
  };

  const navLinkStyle = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center',
    padding: '7px 12px', textDecoration: 'none',
    fontFamily: font.body,
    fontSize: 12, fontWeight: active ? 600 : 400,
    letterSpacing: '0.06em',
    color: active ? token.text : alpha(token.text, 0.55),
    position: 'relative', transition: 'color 0.15s',
  });

  const drawerLinkStyle = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none',
    background: active ? alpha(token.apparatus, 0.1) : 'transparent',
    fontFamily: font.body, fontSize: 14, fontWeight: active ? 600 : 400,
    color: active ? token.text : alpha(token.text, 0.6),
    borderLeft: active ? `3px solid ${token.apparatus}` : '3px solid transparent',
  });

  const initial = (displayName.trim()[0] || '').toUpperCase();

  return (
    <>
      <style>{`
        .ah-hdr { display: flex; align-items: center; }
        .ah-hdr-wide { display: none; }
        .ah-hdr-narrow { display: flex; align-items: center; width: 100%; box-sizing: border-box; padding: 0 16px; }
        @media (min-width: 768px) {
          .ah-hdr-wide {
            display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
            width: 100%; box-sizing: border-box; padding: 0 24px;
          }
          .ah-hdr-narrow { display: none; }
        }
      `}</style>

      <header className="ah-hdr" style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
        height: HEADER_HEIGHT,
        background: transparent ? 'transparent' : token.headerBg,
        backdropFilter: transparent ? 'blur(0)' : 'blur(8px)',
        WebkitBackdropFilter: transparent ? 'blur(0)' : 'blur(8px)',
        borderBottom: transparent ? '1px solid transparent' : `1px solid ${alpha(token.muted, 0.15)}`,
        transition: 'background 0.3s ease, border-color 0.3s ease',
      }}>
        <div className="ah-hdr-narrow">
          <button onClick={() => setMobileOpen(true)} aria-label="Open menu" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
            <Menu size={20} color={alpha(token.text, 0.7)} />
          </button>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
            <Wordmark size={18} />
          </div>
          <div style={{ width: 28 }} />
        </div>

        <div className="ah-hdr-wide">
          <div style={{ justifySelf: 'start' }}>
            <Wordmark size={18} />
          </div>
          <nav style={{ justifySelf: 'center', display: 'flex', gap: 2, alignItems: 'center' }}>
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link href={item.href} key={item.label}
                  style={navLinkStyle(active)}
                  onMouseEnter={e => { if (!active) e.currentTarget.style.color = token.text; }}
                  onMouseLeave={e => { if (!active) e.currentTarget.style.color = alpha(token.text, 0.55); }}>
                  {item.label}
                  {active && <div style={{ position: 'absolute', bottom: 2, left: 12, right: 12, height: 2, background: token.apparatus }} />}
                </Link>
              );
            })}
          </nav>
          <div style={{ justifySelf: 'end', display: 'flex', alignItems: 'center', gap: 6 }}>
            {hasUser ? (
              <div style={{ position: 'relative' }}>
                <button onClick={() => setAvatarOpen(o => !o)} aria-label="Account menu" aria-expanded={avatarOpen}
                  style={{ width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', padding: 0, border: `1.5px solid ${alpha(token.muted, 0.4)}`, overflow: 'hidden', background: token.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                  ) : initial ? (
                    <span style={{ fontSize: 14, fontWeight: 700, color: token.text }}>{initial}</span>
                  ) : (
                    <User size={15} color={alpha(token.text, 0.7)} aria-hidden="true" />
                  )}
                </button>
                {avatarOpen && (
                  <>
                    <div onClick={() => setAvatarOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
                    <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 61, marginTop: 6, background: alpha(token.bg, 0.97), border: `1px solid ${alpha(token.muted, 0.2)}`, borderRadius: radius.md, minWidth: 160, padding: 4 }}>
                      <Link href="/profile" onClick={() => setAvatarOpen(false)}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', textDecoration: 'none', fontFamily: font.body, fontSize: 12, color: alpha(token.text, 0.7) }}>
                        <User size={14} /> Profile
                      </Link>
                      {isCreator && (
                        <>
                          <Link href="/studio" onClick={() => setAvatarOpen(false)}
                            style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', textDecoration: 'none', fontFamily: font.body, fontSize: 12, color: alpha(token.text, 0.7) }}>
                            <Film size={14} /> Switch to Studio
                          </Link>
                          <div style={{ height: 1, background: alpha(token.text, 0.06), margin: '4px 0' }} />
                        </>
                      )}
                      <button onClick={handleSignOut}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: font.body, fontSize: 12, color: alpha(token.text, 0.4), textAlign: 'left' }}>
                        <LogOut size={14} /> Sign Out
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* Sign-in appears once the session check finishes, so an unknown
                 state never renders as the wrong affordance. */
              authChecked && (
                <Link href="/login"
                  style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, padding: '0 4px', textDecoration: 'none', fontFamily: font.body, fontSize: 12, fontWeight: 500, letterSpacing: '0.04em', color: token.text }}>
                  Sign in
                </Link>
              )
            )}
          </div>
        </div>
      </header>

      {mobileOpen && (
        <>
          <div onClick={() => setMobileOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} />
          <div style={{ position: 'fixed', top: 0, left: 0, width: 260, height: '100vh', zIndex: 100, background: alpha(token.bg, 0.97), borderRight: `1px solid ${alpha(token.muted, 0.15)}`, padding: '20px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
              <Wordmark size={20} />
              <button onClick={() => setMobileOpen(false)} aria-label="Close menu" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
                <X size={18} color={alpha(token.text, 0.6)} />
              </button>
            </div>
            {NAV_ITEMS.map(item => {
              const active = isActive(item.href);
              return (
                <Link href={item.href} key={item.label} onClick={() => setMobileOpen(false)} style={drawerLinkStyle(active)}>
                  <item.Icon size={18} />
                  {item.label}
                </Link>
              );
            })}
            {isCreator && (
              <Link href="/studio" onClick={() => setMobileOpen(false)} style={drawerLinkStyle(pathname.startsWith('/studio'))}>
                <Film size={18} /> Switch to Studio
              </Link>
            )}
            <div style={{ flex: 1 }} />
            {hasUser ? (
              <>
                <Link href="/profile" onClick={() => setMobileOpen(false)}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: 'transparent', fontFamily: font.body, fontSize: 14, color: alpha(token.text, 0.6) }}>
                  <User size={18} /> Profile
                </Link>
                <button onClick={handleSignOut}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: font.body, fontSize: 14, color: alpha(token.text, 0.4), textAlign: 'left' }}>
                  <LogOut size={18} /> Sign Out
                </button>
              </>
            ) : (
              authChecked && (
                <Link href="/login" onClick={() => setMobileOpen(false)}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', fontFamily: font.body, fontSize: 14, color: token.text }}>
                  <User size={18} /> Sign in
                </Link>
              )
            )}
          </div>
        </>
      )}
    </>
  );
}
