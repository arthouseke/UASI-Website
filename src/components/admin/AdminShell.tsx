'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Star, Settings, Layout, Film, FileText, Inbox, Users, ShieldCheck, LogOut, Menu, X, LayoutDashboard, Wallet } from 'lucide-react';
import { ADMIN_NAV, ADMIN_CATEGORIES } from '@/lib/adminPermissions';
import { token as t, font as f, alpha as a, palette as p } from '@/lib/tokens';
import Wordmark from '@/components/Wordmark';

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

function AdminWordmark({ size }: { size: number }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 6 }}>
      <Wordmark size={size} href="/dashboard" />
      <span style={{ fontSize: 8, letterSpacing: '0.14em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 }}>Admin</span>
    </div>
  );
}

export default function AdminShell({ superAdmin, permissions, children }: { superAdmin: boolean; permissions: string[]; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isMobile = useIsMobile();
  const [menuOpen, setMenuOpen] = useState(false);

  const can = (permission: string) => superAdmin || permissions.includes(permission);
  const active = (href: string) => pathname === href;

  const scope = (() => {
    if (superAdmin) return 'Full access';
    const labels = new Set<string>();
    for (const perm of permissions) {
      for (const cat of ADMIN_CATEGORIES) if (cat.permissions.includes(perm)) labels.add(cat.label);
    }
    return labels.size ? [...labels].join(' · ') : 'No access';
  })();

  const itemStyle = (href: string): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '11px 20px',
    background: active(href) ? a(p.protest, 0.14) : 'transparent',
    borderRadius: active(href) ? 6 : 0,
    fontFamily: f.body, fontSize: 13, fontWeight: active(href) ? 600 : 400,
    color: active(href) ? t.text : a(p.newsprint, 0.45), textAlign: 'left',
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
            <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 }}>{cat.category}</div>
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
          <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 }}>Access</div>
          <Link href="/admin/team" onClick={() => setMenuOpen(false)} style={itemStyle('/admin/team')}>
            <ShieldCheck size={14} /> Team &amp; Access
          </Link>
        </div>
      )}
    </>
  );

  if (isMobile) {
    return (
      <div style={{ minHeight: '100vh', background: t.bg, color: t.text, fontFamily: f.body }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60, padding: '0 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: t.bg, position: 'sticky', top: 0, zIndex: 40 }}>
          <AdminWordmark size={20} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button onClick={signOut} title="Sign out" aria-label="Sign out" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: a(p.newsprint, 0.5) }}>
              <LogOut size={17} />
            </button>
            <button onClick={() => setMenuOpen(!menuOpen)} title="Menu" aria-label="Menu" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: t.text }}>
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div style={{ background: t.bg, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            {nav}
          </div>
        )}
        <div style={{ padding: '16px' }}>{children}</div>
      </div>
    );
  }

  return (
    <div style={{ height: '100vh', overflow: 'hidden', background: t.bg, color: t.text, fontFamily: f.body, display: 'flex' }}>
      <div style={{ width: 220, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', background: t.bg, overflow: 'hidden' }}>
        <div style={{ padding: '18px 20px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <AdminWordmark size={15} />
        </div>
        <div style={{ flex: 1, padding: '8px 0', overflowY: 'auto' }}>{nav}</div>
        <div style={{ padding: '12px 20px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 9, letterSpacing: '0.12em', color: a(p.newsprint, 0.3), textTransform: 'uppercase', marginBottom: 10 }}>Scope: {scope}</div>
          <button onClick={signOut} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', color: a(p.newsprint, 0.4), fontSize: 11, fontFamily: f.body, padding: 0 }}>
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '24px', maxWidth: 1200, margin: '0 auto' }}>{children}</div>
    </div>
  );
}
