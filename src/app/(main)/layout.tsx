'use client';

import { useState, useEffect, ReactNode, cloneElement } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { Compass, Search as SearchIcon, Bookmark, FileText, Film, Shield, User, LogOut, Menu, X, Home as HomeIcon } from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import { useWindowWidth } from '@/lib/data';
import { createClient } from '@/lib/supabase/client';

const NAV_ITEMS: { href: string; label: string; icon: ReactNode }[] = [
  { href: '/dashboard', label: 'Home', icon: <HomeIcon size={16} /> },
  { href: '/browse', label: 'Discover', icon: <Compass size={16} /> },
  { href: '/search', label: 'Search', icon: <SearchIcon size={16} /> },
  { href: '/watchlist', label: 'Watchlist', icon: <Bookmark size={16} /> },
];

export default function MainLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const w = useWindowWidth();
  const isMobile = w < 768;
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setDisplayName(user.email?.split('@')[0] || '');
        const { data: profile } = await (supabase.from('profiles') as any)
          .select('avatar_url, display_name, role')
          .eq('id', user.id)
          .single();
        if (profile) {
          setAvatarUrl(profile.avatar_url);
          if (profile.display_name) setDisplayName(profile.display_name);
          if (profile.role) setRole(profile.role);
        }
      }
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
    router.push('/');
  };

  return (
    <div style={{ minHeight: '100vh', background: '#050505' }}>
      <header style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
        height: 60, display: isMobile ? 'flex' : 'grid',
        gridTemplateColumns: isMobile ? undefined : '1fr auto 1fr',
        alignItems: 'center',
        background: transparent ? 'transparent' : 'rgba(5,5,5,0.9)',
        backdropFilter: transparent ? 'blur(0)' : 'blur(8px)',
        WebkitBackdropFilter: transparent ? 'blur(0)' : 'blur(8px)',
        borderBottom: transparent ? '1px solid transparent' : '1px solid rgba(155,160,172,0.15)',
        padding: isMobile ? '0 16px' : '0 24px',
        transition: 'background 0.3s ease, border-color 0.3s ease',
      }}>
        {isMobile ? (
          <>
            <button onClick={() => setMobileOpen(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
              <Menu size={20} color="rgba(237,230,214,0.7)" />
            </button>
            <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
              <Wordmark size={18} />
            </div>
            <div style={{ width: 28 }} />
          </>
        ) : (
          <>
            <div style={{ justifySelf: 'start' }}>
              <Wordmark size={20} />
            </div>
            <nav style={{ justifySelf: 'center', display: 'flex', gap: 2, alignItems: 'center' }}>
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link href={item.href} key={item.label}
                    style={{
                      display: 'flex', alignItems: 'center',
                      padding: '7px 12px', textDecoration: 'none',
                      fontFamily: "'Hanken Grotesk', sans-serif",
                      fontSize: 12, fontWeight: active ? 600 : 400,
                      letterSpacing: '0.06em',
                      color: active ? '#EDE6D6' : 'rgba(237,230,214,0.55)',
                      position: 'relative', transition: 'color 0.15s',
                    }}
                    onMouseEnter={e => { if (!active) e.currentTarget.style.color = '#EDE6D6'; }}
                    onMouseLeave={e => { if (!active) e.currentTarget.style.color = 'rgba(237,230,214,0.55)'; }}>
                    {item.label}
                    {active && <div style={{ position: 'absolute', bottom: 2, left: 12, right: 12, height: 2, background: '#2D5FE8' }} />}
                  </Link>
                );
              })}
              <Link href="/first-draft"
                style={{
                  display: 'flex', alignItems: 'center',
                  padding: '7px 12px', textDecoration: 'none',
                  fontFamily: "'Hanken Grotesk', sans-serif",
                  fontSize: 12, fontWeight: isActive('/first-draft') ? 600 : 400,
                  letterSpacing: '0.06em',
                  color: isActive('/first-draft') ? '#EDE6D6' : 'rgba(237,230,214,0.55)',
                  position: 'relative', transition: 'color 0.15s',
                }}
                onMouseEnter={e => { if (!isActive('/first-draft')) e.currentTarget.style.color = '#EDE6D6'; }}
                onMouseLeave={e => { if (!isActive('/first-draft')) e.currentTarget.style.color = 'rgba(237,230,214,0.55)'; }}>
                The First Draft
                {isActive('/first-draft') && <div style={{ position: 'absolute', bottom: 2, left: 12, right: 12, height: 2, background: '#2D5FE8' }} />}
              </Link>
            </nav>
            <div style={{ justifySelf: 'end', display: 'flex', alignItems: 'center', gap: 6 }}>
              {role === 'admin' && (
                <Link href="/admin"
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 6, display: 'flex', color: pathname.startsWith('/admin') ? '#2D5FE8' : 'rgba(237,230,214,0.4)', transition: 'color 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.color = '#EDE6D6'}
                  onMouseLeave={e => e.currentTarget.style.color = pathname.startsWith('/admin') ? '#2D5FE8' : 'rgba(237,230,214,0.4)'}>
                  <Shield size={16} />
                </Link>
              )}
              <Link href="/creator"
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 6, display: 'flex', color: pathname.startsWith('/creator') ? '#2D5FE8' : 'rgba(237,230,214,0.4)', transition: 'color 0.15s' }}
                onMouseEnter={e => e.currentTarget.style.color = '#EDE6D6'}
                onMouseLeave={e => e.currentTarget.style.color = pathname.startsWith('/creator') ? '#2D5FE8' : 'rgba(237,230,214,0.4)'}>
                <Film size={16} />
              </Link>
              <div style={{ position: 'relative' }}>
                <button onClick={() => setAvatarOpen(o => !o)}
                  style={{ width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', padding: 0, border: '1.5px solid rgba(155,160,172,0.4)', overflow: 'hidden', background: '#050505', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                  ) : (
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#EDE6D6' }}>{displayName.charAt(0).toUpperCase() || '?'}</span>
                  )}
                </button>
                {avatarOpen && (
                  <>
                    <div onClick={() => setAvatarOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
                    <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 61, marginTop: 6, background: 'rgba(5,5,5,0.97)', border: '1px solid rgba(155,160,172,0.2)', minWidth: 160, padding: 4 }}>
                      <Link href="/profile" onClick={() => setAvatarOpen(false)}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', textDecoration: 'none', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, color: 'rgba(237,230,214,0.7)' }}>
                        <User size={14} /> Profile
                      </Link>
                      <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '4px 0' }} />
                      <button onClick={handleSignOut}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, color: 'rgba(237,230,214,0.4)', textAlign: 'left' }}>
                        <LogOut size={14} /> Sign Out
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </header>

      {isMobile && mobileOpen && (
        <>
          <div onClick={() => setMobileOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} />
          <div style={{ position: 'fixed', top: 0, left: 0, width: 260, height: '100vh', zIndex: 100, background: 'rgba(5,5,5,0.97)', borderRight: '1px solid rgba(155,160,172,0.15)', padding: '20px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
              <Wordmark size={20} />
              <button onClick={() => setMobileOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
                <X size={18} color="rgba(237,230,214,0.6)" />
              </button>
            </div>
            {NAV_ITEMS.map(item => {
              const active = isActive(item.href);
              return (
                <Link href={item.href} key={item.label} onClick={() => setMobileOpen(false)}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: active ? 'rgba(45,95,232,0.1)' : 'transparent', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 14, fontWeight: active ? 600 : 400, color: active ? '#EDE6D6' : 'rgba(237,230,214,0.6)', borderLeft: active ? '3px solid #2D5FE8' : '3px solid transparent' }}>
                  {cloneElement(item.icon as any, { size: 18 })}
                  {item.label}
                </Link>
              );
            })}
            <Link href="/first-draft" onClick={() => setMobileOpen(false)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: isActive('/first-draft') ? 'rgba(45,95,232,0.1)' : 'transparent', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 14, fontWeight: isActive('/first-draft') ? 600 : 400, color: isActive('/first-draft') ? '#EDE6D6' : 'rgba(237,230,214,0.6)', borderLeft: isActive('/first-draft') ? '3px solid #2D5FE8' : '3px solid transparent' }}>
              <FileText size={18} /> The First Draft
            </Link>
            {role === 'admin' && (
              <Link href="/admin" onClick={() => setMobileOpen(false)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: pathname.startsWith('/admin') ? 'rgba(45,95,232,0.1)' : 'transparent', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 14, fontWeight: pathname.startsWith('/admin') ? 600 : 400, color: pathname.startsWith('/admin') ? '#EDE6D6' : 'rgba(237,230,214,0.6)', borderLeft: pathname.startsWith('/admin') ? '3px solid #2D5FE8' : '3px solid transparent' }}>
                <Shield size={18} /> Admin
              </Link>
            )}
            <Link href="/creator" onClick={() => setMobileOpen(false)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: pathname.startsWith('/creator') ? 'rgba(45,95,232,0.1)' : 'transparent', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 14, fontWeight: pathname.startsWith('/creator') ? 600 : 400, color: pathname.startsWith('/creator') ? '#EDE6D6' : 'rgba(237,230,214,0.6)', borderLeft: pathname.startsWith('/creator') ? '3px solid #2D5FE8' : '3px solid transparent' }}>
              <Film size={18} /> Creator Portal
            </Link>
            <div style={{ flex: 1 }} />
            <Link href="/profile" onClick={() => setMobileOpen(false)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: 'transparent', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 14, color: 'rgba(237,230,214,0.6)' }}>
              <User size={18} /> Profile
            </Link>
            <button onClick={handleSignOut}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 14, color: 'rgba(237,230,214,0.4)', textAlign: 'left' }}>
              <LogOut size={18} /> Sign Out
            </button>
          </div>
        </>
      )}

      <main style={{ paddingTop: isHome ? 0 : 60, minHeight: '100vh' }} className="page-fade">
        {children}
      </main>
    </div>
  );
}
