'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Star, Settings, Layout, Film, FileText, Inbox, Users, ShieldCheck, LogOut, Menu, X, LayoutDashboard, Wallet } from 'lucide-react';
import { ADMIN_NAV } from '@/lib/adminPermissions';

const ICONS: Record<string, ReactNode> = {
  '/admin/overview': <LayoutDashboard size={14} />,
  '/admin/hero': <Star size={14} />,
  '/admin/homepage': <Settings size={14} />,
  '/admin/collections': <Layout size={14} />,
  '/admin/films': <Film size={14} />,
  '/admin/people': <Users size={14} />,
  '/admin/first-draft': <FileText size={14} />,
  '/admin/submissions': <Inbox size={14} />,
  '/admin/creators': <Users size={14} />,
  '/admin/payouts': <Wallet size={14} />,
};

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return isMobile;
}

export default function AdminShell({ superAdmin, permissions, children }: { superAdmin: boolean; permissions: string[]; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isMobile = useIsMobile();
  const [menuOpen, setMenuOpen] = useState(false);

  const can = (permission: string) => superAdmin || permissions.includes(permission);
  const active = (href: string) => pathname === href;

  const itemStyle = (href: string): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '12px 20px',
    background: active(href) ? 'rgba(45,95,232,0.12)' : 'transparent',
    fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 13, fontWeight: active(href) ? 600 : 400,
    color: active(href) ? '#EDE6D6' : 'rgba(237,230,214,0.4)', textAlign: 'left',
    borderLeft: active(href) ? '2px solid #2D5FE8' : '2px solid transparent',
    textDecoration: 'none', boxSizing: 'border-box',
  });

  const signOut = async () => {
    const { createClient } = await import('@/lib/supabase/client');
    await createClient().auth.signOut();
    router.push('/');
  };

  const nav = (
    <>
      {ADMIN_NAV.map((cat) => {
        const items = cat.items.filter((i) => can(i.permission));
        if (items.length === 0) return null;
        return (
          <div key={cat.category}>
            <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>{cat.category}</div>
            {items.map((i) => (
              <Link key={i.href} href={i.href} onClick={() => setMenuOpen(false)} style={itemStyle(i.href)}>
                {ICONS[i.href]} {i.label}
              </Link>
            ))}
          </div>
        );
      })}
      {superAdmin && (
        <div>
          <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Access</div>
          <Link href="/admin/team" onClick={() => setMenuOpen(false)} style={itemStyle('/admin/team')}>
            <ShieldCheck size={14} /> Team &amp; Access
          </Link>
        </div>
      )}
    </>
  );

  if (isMobile) {
    return (
      <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif" }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60, padding: '0 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#050505', position: 'sticky', top: 0, zIndex: 40 }}>
          <Link href="/dashboard"><img src="/assets/icons/WORDMARK.png" alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain' }} /></Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button onClick={signOut} title="Sign out" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.5)' }}>
              <LogOut size={17} />
            </button>
            <button onClick={() => setMenuOpen(!menuOpen)} title="Menu" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: '#EDE6D6' }}>
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div style={{ background: '#050505', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            {nav}
            <div style={{ padding: '10px 20px', borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Admin</div>
          </div>
        )}
        <div style={{ padding: '16px' }}>{children}</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", display: 'flex' }}>
      <div style={{ width: 220, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', background: '#050505' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <Link href="/dashboard"><img src="/assets/icons/WORDMARK.png" alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain' }} /></Link>
          <div style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, marginTop: 4 }}>Admin</div>
        </div>
        <div style={{ flex: 1, padding: '8px 0', overflowY: 'auto' }}>{nav}</div>
        <div style={{ padding: '12px 20px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <button onClick={signOut} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.3)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0 }}>
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '32px' }}>{children}</div>
    </div>
  );
}
