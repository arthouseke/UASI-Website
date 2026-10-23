'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import FilmWizard from '@/components/wizard/FilmWizard';
import OverviewView from '@/components/studio/OverviewView';
import FilmsView from '@/components/studio/FilmsView';
import AnalyticsView from '@/components/studio/AnalyticsView';
import RevenueView from '@/components/studio/RevenueView';
import SettingsView from '@/components/studio/SettingsView';
import { useBreakpoint } from '@/lib/data';
import { token, font } from '@/lib/tokens';

// Studio shell (spec §1) — five nav destinations, top bar, "← Back to browsing"
// on the far right. Upload is NOT a nav item; it opens via the action buttons
// on Overview / Films / Revenue. No internal tab-switchers duplicating these.
const NAV = [
  { view: 'overview', label: 'Overview' },
  { view: 'films', label: 'Films' },
  { view: 'analytics', label: 'Analytics' },
  { view: 'revenue', label: 'Revenue' },
  { view: 'settings', label: 'Settings' },
] as const;

type View = (typeof NAV)[number]['view'] | 'upload';

export default function StudioPage() {
  const { isMobile } = useBreakpoint();
  const navRef = useRef<HTMLElement>(null);
  const [view, setView] = useState<View>('overview');
  const [refreshKey, setRefreshKey] = useState(0);
  const [resumeFilmId, setResumeFilmId] = useState<number | null>(null);

  const navigate = (v: View) => { setView(v); };

  const afterUpload = () => {
    setResumeFilmId(null);
    navigate('overview');
    setRefreshKey((k) => k + 1);
  };

  const openUpload = () => { setResumeFilmId(null); navigate('upload'); };
  const openResume = (id: number) => { setResumeFilmId(id); navigate('upload'); };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [view]);

  return (
    <div style={{ minHeight: '100vh', background: token.bg, display: 'flex', flexDirection: 'column' }}>
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: token.bg, borderBottom: `1px solid ${token.hairline}`,
        padding: isMobile ? '10px 16px 0' : '0 24px',
        minHeight: 58,
        display: 'flex', flexDirection: isMobile ? 'column' : 'row',
        alignItems: isMobile ? 'stretch' : 'center',
        gap: isMobile ? 8 : 28,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: isMobile ? 40 : undefined }}>
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
            <span style={{ fontFamily: font.mono, fontSize: 8, letterSpacing: '0.22em', color: token.accent, textTransform: 'uppercase', fontWeight: 600, marginBottom: 3 }}>Studio</span>
            <Wordmark size={20} href="/studio" color={token.text} />
          </div>

          {isMobile && (
            <Link href="/profile"
              style={{
                textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 7,
                fontFamily: font.body, fontSize: 12, fontWeight: 500, color: token.muted,
                border: `1px solid ${token.hairline}`, borderRadius: 8, padding: '8px 12px',
                minHeight: 36, boxSizing: 'border-box', whiteSpace: 'nowrap',
              }}>
              <ArrowLeft size={13} aria-hidden /> Browse
            </Link>
          )}
        </div>

        <nav ref={navRef} aria-label="Studio sections" style={{
          display: 'flex', gap: isMobile ? 2 : 4, flex: 1,
          overflowX: 'auto', scrollbarWidth: 'none', minWidth: 0,
          marginLeft: isMobile ? -4 : 0, marginRight: isMobile ? -4 : 0,
        }}>
          {NAV.map((item) => {
            const active = view === item.view;
            return (
              <button key={item.view} type="button" onClick={() => navigate(item.view)}
                aria-current={active ? 'page' : undefined}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0,
                  padding: isMobile ? '8px 10px' : '8px 14px', minHeight: 36, fontFamily: font.body, fontSize: isMobile ? 11 : 12, fontWeight: active ? 700 : 500,
                  letterSpacing: '0.02em', color: active ? token.text : token.muted,
                  borderBottom: active ? `2px solid ${token.apparatus}` : '2px solid transparent',
                }}>
                {item.label}
              </button>
            );
          })}
        </nav>

        {!isMobile && (
          <Link href="/profile"
            style={{
              textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8,
              fontFamily: font.body, fontSize: 12, fontWeight: 500, color: token.muted,
              border: `1px solid ${token.hairline}`, borderRadius: 8, padding: '8px 14px',
              minHeight: 36, boxSizing: 'border-box', whiteSpace: 'nowrap',
            }}>
            <ArrowLeft size={13} aria-hidden /> Back to browsing
          </Link>
        )}
      </header>

      <main id="studio-main" style={{ flex: 1, padding: isMobile ? '28px 16px 64px' : '36px clamp(20px, 5vw, 64px) 72px', minWidth: 0 }}>
        {view === 'overview' && <OverviewView key={refreshKey} onNavigate={navigate} />}
        {view === 'films' && <FilmsView onUpload={openUpload} onResume={openResume} />}
        {view === 'analytics' && <AnalyticsView />}
        {view === 'revenue' && <RevenueView onUpload={openUpload} />}
        {view === 'settings' && <SettingsView />}
        {view === 'upload' && (
          <div style={{ maxWidth: 960 }}>
            <FilmWizard mode="creator" filmId={resumeFilmId ?? undefined} onPublished={afterUpload} onExit={() => { setResumeFilmId(null); navigate('films'); setRefreshKey((k) => k + 1); }} />
          </div>
        )}
      </main>
    </div>
  );
}
