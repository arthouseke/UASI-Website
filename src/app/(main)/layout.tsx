'use client';

import { useState, useEffect, ReactNode, cloneElement } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { Compass, Search as SearchIcon, Bookmark, FileText, Film, Shield, User, LogOut, Menu, X } from 'lucide-react';
import { ICON_URL, useWindowWidth } from '@/lib/data';
import { createClient } from '@/lib/supabase/client';

const NAV_ITEMS: { href: string; label: string; icon: ReactNode }[] = [
  { href: '/browse', label: 'Discover', icon: <Compass size={16} /> },
  { href: '/search', label: 'Search', icon: <SearchIcon size={16} /> },
  { href: '/watchlist', label: 'Watchlist', icon: <Bookmark size={16} /> },
  { href: '/first-draft', label: 'The First Draft', icon: <FileText size={16} /> },
];

export default function MainLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const w = useWindowWidth();
  const isMobile = w < 768;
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

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  return (
    <div style={{ minHeight: '100vh', background: '#111111' }}>
      <header style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
        height: 60, display: 'flex', alignItems: 'center',
        background: 'rgba(17,17,17,0.92)', backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        borderBottom: '1px solid rgba(109,0,26,0.1)',
        padding: isMobile ? '0 16px' : '0 24px',
      }}>
        {isMobile ? (
          <>
            <button onClick={() => setMobileOpen(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
              <Menu size={20} color="rgba(244,239,231,0.7)" />
            </button>
            <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
              <Link href="/dashboard">
                <img src={ICON_URL} alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain' }} />
              </Link>
            </div>
            <div style={{ width: 28 }} />
          </>
        ) : (
          <>
            <Link href="/dashboard">
              <img src={ICON_URL} alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain', marginRight: 32 }} />
            </Link>
            <nav style={{ display: 'flex', gap: 2, flex: 1, alignItems: 'center' }}>
              {NAV_ITEMS.map(item => {
                const active = isActive(item.href);
                return (
                  <Link href={item.href} key={item.label}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '7px 14px', textDecoration: 'none',
                      fontFamily: "'Inter', sans-serif",
                      fontSize: 12, fontWeight: active ? 600 : 400,
                      letterSpacing: '0.06em', color: active ? '#F4EFE7' : 'rgba(244,239,231,0.5)',
                      position: 'relative', transition: 'color 0.15s',
                    }}
                    onMouseEnter={e => { if (!active) e.currentTarget.style.color = '#F4EFE7'; }}
                    onMouseLeave={e => { if (!active) e.currentTarget.style.color = 'rgba(244,239,231,0.5)'; }}>
                    {cloneElement(item.icon as any, { size: 14 })}
                    {item.label}
                    {active && <div style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: 4, height: 4, borderRadius: '50%', background: '#6d001a' }} />}
                  </Link>
                );
              })}
            </nav>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {role === 'admin' && (
                <Link href="/admin"
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 6, display: 'flex', color: pathname.startsWith('/admin') ? '#6d001a' : 'rgba(244,239,231,0.4)', transition: 'color 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.color = '#F4EFE7'}
                  onMouseLeave={e => e.currentTarget.style.color = pathname.startsWith('/admin') ? '#6d001a' : 'rgba(244,239,231,0.4)'}>
                  <Shield size={16} />
                </Link>
              )}
              <Link href="/creator"
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 6, display: 'flex', color: pathname.startsWith('/creator') ? '#6d001a' : 'rgba(244,239,231,0.4)', transition: 'color 0.15s' }}
                onMouseEnter={e => e.currentTarget.style.color = '#F4EFE7'}
                onMouseLeave={e => e.currentTarget.style.color = pathname.startsWith('/creator') ? '#6d001a' : 'rgba(244,239,231,0.4)'}>
                <Film size={16} />
              </Link>
              <div style={{ position: 'relative' }}>
                <button onClick={() => setAvatarOpen(o => !o)}
                  style={{ width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', padding: 0, border: '1.5px solid rgba(109,0,26,0.4)', overflow: 'hidden', background: 'linear-gradient(135deg, #6D001A 0%, #2a1a00 60%, #6d001a 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                  ) : (
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#F4EFE7' }}>{displayName.charAt(0).toUpperCase() || '?'}</span>
                  )}
                </button>
                {avatarOpen && (
                  <>
                    <div onClick={() => setAvatarOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
                    <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 61, marginTop: 6, background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', minWidth: 160, padding: 4 }}>
                      <Link href="/profile" onClick={() => setAvatarOpen(false)}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', textDecoration: 'none', fontFamily: "'Inter', sans-serif", fontSize: 12, color: 'rgba(244,239,231,0.7)' }}>
                        <User size={14} /> Profile
                      </Link>
                      <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '4px 0' }} />
                      <button onClick={handleSignOut}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 12, color: 'rgba(244,239,231,0.4)', textAlign: 'left' }}>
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
          <div style={{ position: 'fixed', top: 0, left: 0, width: 260, height: '100vh', zIndex: 100, background: 'rgba(17,17,17,0.97)', borderRight: '1px solid rgba(109,0,26,0.15)', padding: '20px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
              <Link href="/dashboard"><img src={ICON_URL} alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain' }} /></Link>
              <button onClick={() => setMobileOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
                <X size={18} color="rgba(244,239,231,0.6)" />
              </button>
            </div>
            {NAV_ITEMS.map(item => {
              const active = isActive(item.href);
              return (
                <Link href={item.href} key={item.label} onClick={() => setMobileOpen(false)}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: active ? 'rgba(109,0,26,0.1)' : 'transparent', fontFamily: "'Inter', sans-serif", fontSize: 14, fontWeight: active ? 600 : 400, color: active ? '#F4EFE7' : 'rgba(244,239,231,0.6)', borderLeft: active ? '3px solid #6d001a' : '3px solid transparent' }}>
                  {cloneElement(item.icon as any, { size: 18 })}
                  {item.label}
                </Link>
              );
            })}
            {role === 'admin' && (
              <Link href="/admin" onClick={() => setMobileOpen(false)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: pathname.startsWith('/admin') ? 'rgba(109,0,26,0.1)' : 'transparent', fontFamily: "'Inter', sans-serif", fontSize: 14, fontWeight: pathname.startsWith('/admin') ? 600 : 400, color: pathname.startsWith('/admin') ? '#F4EFE7' : 'rgba(244,239,231,0.6)', borderLeft: pathname.startsWith('/admin') ? '3px solid #6d001a' : '3px solid transparent' }}>
                <Shield size={18} /> Admin
              </Link>
            )}
            <Link href="/creator" onClick={() => setMobileOpen(false)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: pathname.startsWith('/creator') ? 'rgba(109,0,26,0.1)' : 'transparent', fontFamily: "'Inter', sans-serif", fontSize: 14, fontWeight: pathname.startsWith('/creator') ? 600 : 400, color: pathname.startsWith('/creator') ? '#F4EFE7' : 'rgba(244,239,231,0.6)', borderLeft: pathname.startsWith('/creator') ? '3px solid #6d001a' : '3px solid transparent' }}>
              <Film size={18} /> Creator Portal
            </Link>
            <div style={{ flex: 1 }} />
            <Link href="/profile" onClick={() => setMobileOpen(false)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', textDecoration: 'none', background: 'transparent', fontFamily: "'Inter', sans-serif", fontSize: 14, color: 'rgba(244,239,231,0.6)' }}>
              <User size={18} /> Profile
            </Link>
            <button onClick={handleSignOut}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 12px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 14, color: 'rgba(244,239,231,0.4)', textAlign: 'left' }}>
              <LogOut size={18} /> Sign Out
            </button>
          </div>
        </>
      )}

      <main style={{ paddingTop: 60, minHeight: '100vh' }} className="page-fade">
        {children}
      </main>
    </div>
  );
}
