'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import FilmWizard from '@/components/wizard/FilmWizard';
import OverviewView from '@/components/studio/OverviewView';
import FilmsView from '@/components/studio/FilmsView';
import AnalyticsView from '@/components/studio/AnalyticsView';
import RevenueView from '@/components/studio/RevenueView';
import SettingsView from '@/components/studio/SettingsView';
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

  return (
    <div style={{ minHeight: '100vh', background: token.bg, display: 'flex', flexDirection: 'column' }}>
      {/* Top nav */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: token.bg, borderBottom: `1px solid ${token.hairline}`,
        padding: '0 24px', height: 58, display: 'flex', alignItems: 'center', gap: 28,
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1, marginRight: 8 }}>
          <span style={{ fontFamily: font.mono, fontSize: 8, letterSpacing: '0.22em', color: token.accent, textTransform: 'uppercase', fontWeight: 600, marginBottom: 3 }}>Studio</span>
          <Wordmark size={20} href="/studio" color={token.text} />
        </div>

        <nav style={{ display: 'flex', gap: 4, flex: 1 }}>
          {NAV.map((item) => {
            const active = view === item.view;
            return (
              <button key={item.view} onClick={() => navigate(item.view)}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  padding: '8px 14px', fontFamily: font.body, fontSize: 12, fontWeight: active ? 700 : 500,
                  letterSpacing: '0.02em', color: active ? token.text : token.muted,
                  borderBottom: active ? `2px solid ${token.apparatus}` : '2px solid transparent',
                }}>
                {item.label}
              </button>
            );
          })}
        </nav>

        <Link href="/profile"
          style={{
            textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8,
            fontFamily: font.body, fontSize: 12, fontWeight: 500, color: token.muted,
            border: `1px solid ${token.hairline}`, padding: '8px 14px',
          }}>
          <ArrowLeft size={13} /> Back to browsing
        </Link>
      </header>

      {/* Content */}
      <main style={{ flex: 1, padding: '36px clamp(20px, 5vw, 64px) 72px' }}>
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