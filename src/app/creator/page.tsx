'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard, Film, Upload, BarChart3, DollarSign, Settings, LogOut,
  ChevronRight, Eye, EyeOff, AlertTriangle, Check, X, Plus, Search,
  TrendingUp, Award, Users, Globe, Smartphone, Monitor, Tablet, Activity,
  Info, ExternalLink, ArrowLeft, ArrowLeftFromLine, MessageSquare,
  PieChart, Star, Clock, Bookmark, Share2
} from 'lucide-react';
import { ALL_FILMS } from '@/lib/allFilms';
import { useWindowWidth } from '@/lib/data';

type View = 'dashboard' | 'films' | 'upload' | 'analytics' | 'revenue' | 'settings';
type FilmStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'published';
type FilmVisibility = 'public' | 'private' | 'unlisted';

interface CreatorFilm {
  id: number; title: string; year: string; genre: string;
  status: FilmStatus; visibility: FilmVisibility;
  views: number; earnings: number; poster: string;
  uploadDate: string; runtime: string;
  rejection?: { reason: string; notes: string; requiredChanges: string[] };
  appeal?: { type?: 'reupload' | 'message'; message?: string; status: 'pending' | 'approved' | 'denied' };
}

interface FilmRetentionData {
  filmId: number; filmTitle: string;
  retention: { minute: string; pct: number }[];
  avgWatchPct: number; completionRate: number;
  dropOffPoint: string; avgWatchTime: string;
}

interface FilmTimeSeries {
  filmId: number; title: string; views: number[]; earnings: number[];
}

const NAV_ITEMS: { view: View; label: string; icon: React.ReactNode }[] = [
  { view: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
  { view: 'films', label: 'My Films', icon: <Film size={16} /> },
  { view: 'upload', label: 'Upload', icon: <Upload size={16} /> },
  { view: 'analytics', label: 'Analytics', icon: <BarChart3 size={16} /> },
  { view: 'revenue', label: 'Revenue', icon: <DollarSign size={16} /> },
  { view: 'settings', label: 'Settings', icon: <Settings size={16} /> },
];

const FILMS: CreatorFilm[] = [
  { id: 57, title: 'Oppenheimer', year: '2023', genre: 'Drama, History', status: 'approved', visibility: 'public', views: 28400, earnings: 142000, poster: '/assets/images/portraits/Oppenheimer.webp', uploadDate: 'Jul 2023', runtime: '3h 01m' },
  { id: 123, title: 'Inception', year: '2010', genre: 'Sci-Fi, Action', status: 'approved', visibility: 'public', views: 22100, earnings: 110500, poster: '/assets/images/portraits/Inception.webp', uploadDate: 'Jul 2010', runtime: '2h 28m' },
  { id: 88, title: 'The Dark Knight', year: '2008', genre: 'Action, Crime', status: 'approved', visibility: 'public', views: 31200, earnings: 156000, poster: '/assets/images/portraits/The Dark Knight.webp', uploadDate: 'Jul 2008', runtime: '2h 32m' },
  { id: 42, title: 'Interstellar', year: '2014', genre: 'Sci-Fi, Drama', status: 'submitted', visibility: 'private', views: 0, earnings: 0, poster: '/assets/images/portraits/Interstellar.webp', uploadDate: 'Jun 2025', runtime: '2h 49m' },
  { id: 27, title: 'Dunkirk', year: '2017', genre: 'War, Action', status: 'draft', visibility: 'private', views: 0, earnings: 0, poster: '/assets/images/portraits/Dunkirk.webp', uploadDate: '—', runtime: '1h 47m' },
  { id: 121, title: 'Memento', year: '2000', genre: 'Mystery, Thriller', status: 'submitted', visibility: 'private', views: 0, earnings: 0, poster: '/assets/images/portraits/Memento.webp', uploadDate: 'May 2025', runtime: '1h 53m' },
  { id: 108, title: 'The Prestige', year: '2006', genre: 'Drama, Mystery', status: 'approved', visibility: 'public', views: 18300, earnings: 91500, poster: '/assets/images/portraits/The Prestige.webp', uploadDate: 'Oct 2006', runtime: '2h 10m' },
  { id: 83, title: 'Tenet', year: '2020', genre: 'Action, Sci-Fi', status: 'rejected', visibility: 'private', views: 0, earnings: 0, poster: '/assets/images/portraits/Tenet.webp', uploadDate: '—', runtime: '2h 30m', rejection: { reason: 'Audio levels exceed platform standards.', notes: 'The audio mix peaks above the -16 LUFS standard, particularly during action sequences where dialogue becomes unintelligible.', requiredChanges: ['Normalise audio to -16 LUFS', 'Re-balance centre channel dialogue track', 'Add closed captions for all dialogue'] } },
];

const MONTHLY_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

const FILM_TIME_SERIES: FilmTimeSeries[] = [
  { filmId: 57, title: 'Oppenheimer', views: [3200, 4100, 5200, 6800, 7500, 9300], earnings: [6400, 8200, 10400, 13600, 15000, 18600] },
  { filmId: 123, title: 'Inception', views: [2800, 3500, 3800, 4200, 4800, 5100], earnings: [5600, 7000, 7600, 8400, 9600, 10200] },
  { filmId: 88, title: 'The Dark Knight', views: [3400, 3900, 4400, 5000, 5600, 6200], earnings: [6800, 7800, 8800, 10000, 11200, 12400] },
  { filmId: 42, title: 'Interstellar', views: [1800, 2400, 2900, 3500, 4200, 4800], earnings: [3600, 4800, 5800, 7000, 8400, 9600] },
  { filmId: 27, title: 'Dunkirk', views: [1400, 1700, 2000, 2400, 2900, 3400], earnings: [2800, 3400, 4000, 4800, 5800, 6800] },
  { filmId: 121, title: 'Memento', views: [800, 1100, 1400, 1700, 2000, 2300], earnings: [1600, 2200, 2800, 3400, 4000, 4600] },
  { filmId: 108, title: 'The Prestige', views: [1100, 1400, 1700, 2100, 2500, 2900], earnings: [2200, 2800, 3400, 4200, 5000, 5800] },
];

const AGGREGATE_MONTHLY_VIEWS = MONTHLY_LABELS.map((_, mi) => FILM_TIME_SERIES.reduce((s, f) => s + f.views[mi], 0));
const AGGREGATE_MONTHLY_EARNINGS = MONTHLY_LABELS.map((_, mi) => FILM_TIME_SERIES.reduce((s, f) => s + f.earnings[mi], 0));

const FILM_RETENTION: FilmRetentionData[] = [
  { filmId: 57, filmTitle: 'Oppenheimer', retention: [{ minute: 'Start', pct: 100 }, { minute: '10:00', pct: 94 }, { minute: '20:00', pct: 90 }, { minute: '30:00', pct: 85 }, { minute: '45:00', pct: 80 }, { minute: '60:00', pct: 74 }, { minute: '90:00', pct: 65 }, { minute: '120:00', pct: 58 }, { minute: 'End', pct: 55 }], avgWatchPct: 78, completionRate: 55, dropOffPoint: '25:00', avgWatchTime: '2h 12m' },
  { filmId: 123, filmTitle: 'Inception', retention: [{ minute: 'Start', pct: 100 }, { minute: '5:00', pct: 96 }, { minute: '10:00', pct: 92 }, { minute: '20:00', pct: 85 }, { minute: '30:00', pct: 82 }, { minute: '45:00', pct: 78 }, { minute: '60:00', pct: 72 }, { minute: '90:00', pct: 65 }, { minute: 'End', pct: 62 }], avgWatchPct: 82, completionRate: 62, dropOffPoint: '15:00', avgWatchTime: '2h 05m' },
  { filmId: 88, filmTitle: 'The Dark Knight', retention: [{ minute: 'Start', pct: 100 }, { minute: '5:00', pct: 95 }, { minute: '10:00', pct: 88 }, { minute: '20:00', pct: 80 }, { minute: '30:00', pct: 76 }, { minute: '45:00', pct: 70 }, { minute: '60:00', pct: 65 }, { minute: '90:00', pct: 56 }, { minute: 'End', pct: 50 }], avgWatchPct: 76, completionRate: 50, dropOffPoint: '22:00', avgWatchTime: '2h 08m' },
  { filmId: 108, filmTitle: 'The Prestige', retention: [{ minute: 'Start', pct: 100 }, { minute: '5:00', pct: 94 }, { minute: '10:00', pct: 90 }, { minute: '20:00', pct: 86 }, { minute: '30:00', pct: 82 }, { minute: '45:00', pct: 78 }, { minute: '60:00', pct: 74 }, { minute: '90:00', pct: 68 }, { minute: 'End', pct: 65 }], avgWatchPct: 83, completionRate: 65, dropOffPoint: '14:00', avgWatchTime: '1h 40m' },
];

const COMPLETION_RATES = [
  { film: 'Oppenheimer', rate: 78 }, { film: 'Inception', rate: 82 }, { film: 'The Dark Knight', rate: 76 },
  { film: 'Interstellar', rate: 71 }, { film: 'Dunkirk', rate: 85 }, { film: 'Memento', rate: 80 },
  { film: 'Batman Begins', rate: 74 }, { film: 'The Prestige', rate: 83 },
  { film: 'The Dark Knight Rises', rate: 0 }, { film: 'Insomnia', rate: 0 },
  { film: 'Following', rate: 0 }, { film: 'Tenet', rate: 0 },
];

const GEO_DATA = [
  { country: 'Kenya', pct: 42, viewers: 11928 }, { country: 'Nigeria', pct: 28, viewers: 7952 },
  { country: 'South Africa', pct: 15, viewers: 4260 }, { country: 'Ghana', pct: 8, viewers: 2272 },
  { country: 'Tanzania', pct: 4, viewers: 1136 }, { country: 'Other', pct: 3, viewers: 852 },
];

const DEMO_DATA = [
  { label: '18\u201324', pct: 38 }, { label: '25\u201334', pct: 42 }, { label: '35\u201344', pct: 15 }, { label: '45+', pct: 5 },
];

const DEVICE_DATA = [
  { label: 'Mobile', pct: 58, icon: Smartphone }, { label: 'Web', pct: 28, icon: Monitor },
  { label: 'Tablet', pct: 10, icon: Tablet }, { label: 'TV', pct: 4, icon: Monitor },
];

const INSIGHTS = [
  { text: 'Writing: Non-linear narratives in Memento and Inception show 23% higher re-watch rates.', type: 'positive' as const },
  { text: 'Cinematography: Oppenheimer\'s IMAX black-and-white sequences achieved 94% retention.', type: 'positive' as const },
  { text: 'Audio: Tenet\'s sound mix was flagged for dialogue intelligibility. Centre-channel clarity must meet -16 LUFS standard.', type: 'warning' as const },
  { text: 'Writing: The Dark Knight\'s structured three-act screenplay maintains 81% completion rate.', type: 'info' as const },
];

const PAYOUT_BREAKDOWN = { poolEarnings: 63000, rentalRevenue: 8400, refundAdjustments: -450, platformFees: -800, expectedDate: '15 July 2026' };
const REVENUE_SHARE_DATA = { subscriptionCreator: 60, subscriptionPlatform: 40, rentalCreator: 90, rentalPlatform: 10 };
const CALCULATOR_DEFAULTS = { monthlyPool: 2000000, totalPoints: 150000, yourPoints: 4720 };
const POINTS_HISTORY = [{ month: 'Jan', points: 2120 }, { month: 'Feb', points: 2780 }, { month: 'Mar', points: 4120 }, { month: 'Apr', points: 3410 }, { month: 'May', points: 3890 }, { month: 'Jun', points: 4720 }];
const CREATOR_POOL_DATA = { currentPool: 2000000, totalPlatformPoints: 150000, yourPoints: 4720 };
const STATUS_COLORS: Record<string, string> = { approved: '#6d001a', published: '#6d001a', submitted: '#6d001a', draft: '#666', rejected: '#c0392b' };
const CLIP = { clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' } as const;

const QUICK_ACTIONS = [
  { id: 'upload' as View, label: 'Upload Film', icon: Upload, desc: 'Submit your film for distribution' },
  { id: 'films' as View, label: 'My Films', icon: Film, desc: 'Manage your film library' },
  { id: 'analytics' as View, label: 'Analytics', icon: BarChart3, desc: 'View performance metrics' },
  { id: 'revenue' as View, label: 'Revenue', icon: DollarSign, desc: 'Track earnings and points' },
];

// ─── Shared Components ─────────────────────────────────────────────────────────

function GhostText({ text, top = -30, right = 20, fontSize = 80 }: { text: string; top?: number; right?: number; fontSize?: number }) {
  return (
    <div style={{ position: 'absolute', top, right, fontSize, fontFamily: "'Syne', sans-serif", fontWeight: 900, letterSpacing: '0.15em', color: 'rgba(109,0,26,0.06)', pointerEvents: 'none', userSelect: 'none', lineHeight: 1 }}>
      {text}
    </div>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
      <div style={{ width: 4, height: 28, background: '#6d001a', flexShrink: 0 }} />
      <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(109,0,26,0.3), transparent)' }} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLORS[status] || '#666';
  return (
    <span style={{ fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600, padding: '3px 8px', color, background: `${color}15`, border: `1px solid ${color}30` }}>{status}</span>
  );
}

function ProgressBar({ pct, color = '#6d001a' }: { pct: number; color?: string }) {
  return (
    <div style={{ width: '100%', height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 2, overflow: 'hidden' }}>
      <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 2, transition: 'width 0.6s ease' }} />
    </div>
  );
}

function StatCard({ icon: Icon, value, label, sub, accent }: { icon: React.ComponentType<{ size?: number; color?: string }>; value: string; label: string; sub?: string; accent?: string }) {
  return (
    <div style={{ flex: 1, minWidth: 160, padding: '22px 24px', background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', transition: 'border 0.2s, transform 0.2s' }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(109,0,26,0.3)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; e.currentTarget.style.transform = 'none'; }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <div style={{ width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', background: accent ? `${accent}15` : 'rgba(109,0,26,0.08)', border: accent ? `1px solid ${accent}30` : '1px solid rgba(109,0,26,0.15)' }}>
          <Icon size={15} color={accent || '#6d001a'} />
        </div>
        <span style={{ fontSize: 9, letterSpacing: '0.12em', color: '#555', textTransform: 'uppercase', fontWeight: 600 }}>{label}</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: '#555', marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

function MetricCard({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', textAlign: 'center' }}>
      <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 800, color: accent || '#F4EFE7' }}>{value}</div>
    </div>
  );
}

// ─── Dashboard ─────────────────────────────────────────────────────────────────

function DashboardView({ onNavigate, onFilmSelect }: { onNavigate: (v: View) => void; onFilmSelect?: (f: CreatorFilm) => void }) {
  const [showCalc, setShowCalc] = useState(false);
  const yourShare = CREATOR_POOL_DATA.yourPoints / CREATOR_POOL_DATA.totalPlatformPoints;
  const estimatedEarnings = Math.round(yourShare * CREATOR_POOL_DATA.currentPool);
  const totalPayout = PAYOUT_BREAKDOWN.poolEarnings + PAYOUT_BREAKDOWN.rentalRevenue + PAYOUT_BREAKDOWN.refundAdjustments + PAYOUT_BREAKDOWN.platformFees;

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="CREATOR" right={-10} fontSize={100} />
      <div style={{ marginBottom: 36 }}>
        <SectionHeader label="Overview" />
        <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Creator Dashboard</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'rgba(244,239,231,0.5)' }}>Your performance at a glance for June 2025</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 40 }}>
        {QUICK_ACTIONS.map(a => {
          const Icon = a.icon;
          return (
            <button key={a.id} onClick={() => onNavigate(a.id)}
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', padding: '24px 20px', cursor: 'pointer', fontFamily: "'Inter', sans-serif", textAlign: 'left', transition: 'background 0.2s, border 0.2s', display: 'flex', flexDirection: 'column', gap: 10, ...CLIP }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(109,0,26,0.08)'; e.currentTarget.style.border = '1px solid rgba(109,0,26,0.2)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.border = '1px solid rgba(255,255,255,0.08)'; }}>
              <Icon size={20} color="#6d001a" />
              <div style={{ fontSize: 13, fontWeight: 700, color: '#F4EFE7', letterSpacing: '0.04em' }}>{a.label}</div>
              <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.4)', lineHeight: 1.4 }}>{a.desc}</div>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, marginBottom: 40 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Award size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Creator Score &amp; Earnings</span>
          </div>
          <div style={{ padding: '16px', background: 'rgba(109,0,26,0.06)', border: '1px solid rgba(109,0,26,0.15)', marginBottom: 20, textAlign: 'center' }}>
            <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase', marginBottom: 4 }}>Creator Score</div>
            <div style={{ fontSize: 36, fontWeight: 800, color: '#6d001a', letterSpacing: '-0.02em' }}>{CREATOR_POOL_DATA.yourPoints.toLocaleString()}</div>
            <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.4)' }}>points this period</div>
            <div style={{ marginTop: 8, padding: '5px 10px', background: 'rgba(109,0,26,0.08)', display: 'inline-block', fontSize: 10, color: '#B0C090', fontWeight: 600 }}>Top 12% of creators</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
            {[
              { label: 'Current Creator Pool', value: `KSh ${CREATOR_POOL_DATA.currentPool.toLocaleString()}` },
              { label: 'Total Platform Points', value: CREATOR_POOL_DATA.totalPlatformPoints.toLocaleString() },
              { label: 'Your Share', value: `${(yourShare * 100).toFixed(2)}%`, accent: true },
              { label: 'Estimated Pool Earnings', value: `KSh ${estimatedEarnings.toLocaleString()}`, bold: true },
            ].map(r => (
              <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                <span style={{ fontSize: 12, color: '#C0C0C0' }}>{r.label}</span>
                <span style={{ fontSize: 12, fontWeight: r.bold ? 800 : 600, color: r.accent ? '#6d001a' : '#F4EFE7' }}>{r.value}</span>
              </div>
            ))}
          </div>
          <button onClick={() => setShowCalc(!showCalc)}
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(109,0,26,0.7)', fontSize: 11, fontFamily: "'Inter', sans-serif", padding: 0 }}>
            <Info size={12} /> How is this calculated?
          </button>
          {showCalc && (
            <div style={{ marginTop: 12, padding: '16px 18px', background: 'rgba(109,0,26,0.04)', border: '1px solid rgba(109,0,26,0.1)', fontSize: 11, color: 'rgba(244,239,231,0.6)', lineHeight: 1.8 }}>
              <strong>How Creator Score is Earned</strong><br />Points are awarded for verified audience engagement: feature completions, watchlist adds, ratings, reviews, and shares.<br /><br />
              <strong>How Your Share is Calculated</strong><br />
              <div style={{ margin: '8px 0', padding: '10px 14px', background: 'rgba(0,0,0,0.2)', fontFamily: 'monospace', fontSize: 11 }}>
                Your Points &divide; Total Platform Points &times; Creator Pool = Your Earnings
              </div>
              <div style={{ color: '#C0C0C0' }}>
                {CREATOR_POOL_DATA.yourPoints.toLocaleString()} &divide; {CREATOR_POOL_DATA.totalPlatformPoints.toLocaleString()} &times; KSh {CREATOR_POOL_DATA.currentPool.toLocaleString()} = <strong style={{ color: '#F4EFE7' }}>KSh {estimatedEarnings.toLocaleString()}</strong>
              </div>
            </div>
          )}
        </div>

        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <DollarSign size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Revenue Share &amp; Payout</span>
          </div>
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase', marginBottom: 12 }}>Revenue Share</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                { title: 'Subscription', you: `${REVENUE_SHARE_DATA.subscriptionCreator}%`, platform: `${REVENUE_SHARE_DATA.subscriptionPlatform}%` },
                { title: 'Rental', you: `${REVENUE_SHARE_DATA.rentalCreator}%`, platform: `${REVENUE_SHARE_DATA.rentalPlatform}%` },
              ].map(r => (
                <div key={r.title} style={{ padding: '14px', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <div style={{ fontSize: 8, letterSpacing: '0.08em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', marginBottom: 6 }}>{r.title}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}><span style={{ fontSize: 12, color: '#C0C0C0' }}>You</span><span style={{ fontSize: 13, fontWeight: 700, color: '#6d001a' }}>{r.you}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ fontSize: 12, color: '#C0C0C0' }}>Arthouse</span><span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(244,239,231,0.3)' }}>{r.platform}</span></div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase', marginBottom: 12 }}>Upcoming Payout</div>
            <div style={{ padding: '14px 16px', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span style={{ fontSize: 11, color: 'rgba(244,239,231,0.5)' }}>Creator Pool Earnings</span><span style={{ fontSize: 11, color: '#C0C0C0' }}>KSh {PAYOUT_BREAKDOWN.poolEarnings.toLocaleString()}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span style={{ fontSize: 11, color: 'rgba(244,239,231,0.5)' }}>Rental Revenue</span><span style={{ fontSize: 11, color: '#C0C0C0' }}>KSh {PAYOUT_BREAKDOWN.rentalRevenue.toLocaleString()}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span style={{ fontSize: 11, color: 'rgba(244,239,231,0.5)' }}>Refund Adjustments</span><span style={{ fontSize: 11, color: '#c0392b' }}>- KSh {Math.abs(PAYOUT_BREAKDOWN.refundAdjustments).toLocaleString()}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}><span style={{ fontSize: 11, color: 'rgba(244,239,231,0.5)' }}>Platform Fees</span><span style={{ fontSize: 11, color: '#c0392b' }}>- KSh {Math.abs(PAYOUT_BREAKDOWN.platformFees).toLocaleString()}</span></div>
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: '#F4EFE7', fontWeight: 600 }}>Estimated Payout</span>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: 16, fontWeight: 800, color: '#6d001a' }}>KSh {totalPayout.toLocaleString()}</span>
                  <div style={{ fontSize: 9, color: 'rgba(244,239,231,0.3)' }}>{PAYOUT_BREAKDOWN.expectedDate}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <SectionHeader label="Recent Films" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 1, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden' }}>
        {FILMS.map((film, i) => (
          <div key={film.id} onClick={() => onFilmSelect?.(film)}
            style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 20px', background: '#1a1a1a', borderBottom: i < FILMS.length - 1 ? '1px solid rgba(255,255,255,0.03)' : 'none', cursor: 'pointer', transition: 'background 0.15s' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(109,0,26,0.04)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = '#1a1a1a'; }}>
            <div style={{ width: 36, height: 50, overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.06)' }}>
              <img src={film.poster} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#E0E0E0' }}>{film.title}</div>
              <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.3)', marginTop: 2 }}>{film.year} &middot; {film.genre} &middot; {film.runtime}</div>
            </div>
            <StatusBadge status={film.status} />
            {film.status === 'approved' && <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.4)' }}>{film.views.toLocaleString()} views</div>}
            <ChevronRight size={14} color="rgba(244,239,231,0.2)" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Films ─────────────────────────────────────────────────────────────────────

function FilmsView({ onUploadClick, onFilmSelect }: { onUploadClick: () => void; onFilmSelect?: (f: CreatorFilm) => void }) {
  const [search, setSearch] = useState('');
  const filtered = FILMS.filter(f => !search || f.title.toLowerCase().includes(search.toLowerCase()) || f.genre.toLowerCase().includes(search.toLowerCase()));
  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="LIBRARY" right={-10} fontSize={100} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 36 }}>
        <div>
          <SectionHeader label="Library" />
          <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>My Films</h1>
          <p style={{ margin: 0, fontSize: 13, color: 'rgba(244,239,231,0.5)' }}>{FILMS.length} films uploaded</p>
        </div>
        <button onClick={onUploadClick} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: '#6d001a', border: '1px solid #6d001a', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Inter', sans-serif", ...CLIP }}>
          <Plus size={14} /> Upload New Film
        </button>
      </div>
      <div style={{ marginBottom: 24, display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', padding: '8px 14px', flex: 1, maxWidth: 360 }}>
          <Search size={14} color="rgba(244,239,231,0.4)" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search films..." style={{ background: 'none', border: 'none', outline: 'none', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", width: '100%' }} />
        </div>
        <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.3)' }}>{filtered.length} of {FILMS.length}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 1, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden' }}>
        {filtered.map((film, i) => (
          <div key={film.id}>
            <div onClick={() => onFilmSelect?.(film)}
              style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '16px 20px', background: '#1a1a1a', borderBottom: i < filtered.length - 1 ? '1px solid rgba(255,255,255,0.03)' : 'none', cursor: 'pointer', transition: 'background 0.15s' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(109,0,26,0.03)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = '#1a1a1a'; }}>
              <div style={{ width: 40, height: 56, overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.06)' }}>
                <img src={film.poster} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#E0E0E0' }}>{film.title}</div>
                <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.3)', marginTop: 2 }}>{film.year} &middot; {film.genre} &middot; {film.runtime}</div>
              </div>
              <StatusBadge status={film.status} />
              {film.status === 'approved' && (
                <div style={{ display: 'flex', gap: 20, textAlign: 'right' }}>
                  <div><div style={{ fontSize: 9, letterSpacing: '0.08em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase' }}>Views</div><div style={{ fontSize: 13, fontWeight: 600, color: '#C0C0C0' }}>{film.views.toLocaleString()}</div></div>
                  <div><div style={{ fontSize: 9, letterSpacing: '0.08em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase' }}>Earnings</div><div style={{ fontSize: 13, fontWeight: 600, color: '#6d001a' }}>KSh {film.earnings.toLocaleString()}</div></div>
                </div>
              )}
              <ChevronRight size={14} color="rgba(244,239,231,0.2)" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Film Detail ───────────────────────────────────────────────────────────────

function FilmDetailView({ film, onBack, onFilmUpdate }: { film: CreatorFilm; onBack: () => void; onFilmUpdate?: (id: number, updates: Partial<CreatorFilm>) => void }) {
  const [tab, setTab] = useState<'performance' | 'edit'>('performance');
  const [appealMode, setAppealMode] = useState<'reupload' | 'message' | null>(null);
  const [appealMessage, setAppealMessage] = useState('');
  const ts = FILM_TIME_SERIES.find(f => f.filmId === film.id);
  const retention = FILM_RETENTION.find(r => r.filmId === film.id);
  const completion = COMPLETION_RATES.find(c => c.film === film.title);
  const viewsData = ts ? ts.views : [];
  const earningsData = ts ? ts.earnings : [];
  const maxV = Math.max(...viewsData, 1);
  const maxE = Math.max(...earningsData, 1);
  const showTabs = film.status !== 'draft' && film.status !== 'rejected';

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text={film.title.toUpperCase()} right={-10} fontSize={80} />
      <button onClick={onBack} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(109,0,26,0.7)', fontSize: 11, fontFamily: "'Inter', sans-serif", padding: 0, marginBottom: 24 }}>
        <ArrowLeft size={13} /> Back
      </button>
      <div style={{ display: 'flex', gap: 24, marginBottom: 28 }}>
        <div style={{ width: 72, height: 100, overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.08)' }}>
          <img src={film.poster} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>{film.title}</h1>
            <span style={{ fontSize: 12, color: 'rgba(244,239,231,0.3)' }}>{film.year}</span>
          </div>
          <div style={{ fontSize: 12, color: 'rgba(244,239,231,0.4)', marginBottom: 8 }}>{film.genre} &middot; {film.runtime}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <StatusBadge status={film.status} />
            <select value={film.visibility} onChange={e => onFilmUpdate?.(film.id, { visibility: e.target.value as FilmVisibility })}
              style={{ padding: '4px 8px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#F4EFE7', fontSize: 10, fontFamily: "'Inter', sans-serif", cursor: 'pointer', outline: 'none' }}>
              <option value="public" style={{ color: '#111' }}>Public</option>
              <option value="private" style={{ color: '#111' }}>Private</option>
              <option value="unlisted" style={{ color: '#111' }}>Unlisted</option>
            </select>
            {film.appeal && <span style={{ fontSize: 10, color: 'rgba(243,156,18,0.8)', letterSpacing: '0.05em' }}>Appeal {film.appeal.status}</span>}
            {film.status === 'approved' && (
              <><span style={{ fontSize: 11, color: 'rgba(244,239,231,0.4)' }}>{film.views.toLocaleString()} views</span><span style={{ fontSize: 11, fontWeight: 700, color: '#6d001a' }}>KSh {film.earnings.toLocaleString()}</span></>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {(['performance', 'edit'] as const).map(t => {
          if (t === 'performance' && !showTabs) return null;
          return (
            <button key={t} onClick={() => setTab(t)}
              style={{ padding: '10px 20px', background: 'none', border: 'none', borderBottom: tab === t ? '2px solid #6d001a' : '2px solid transparent', color: tab === t ? '#F4EFE7' : 'rgba(244,239,231,0.4)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Inter', sans-serif", transition: 'all 0.15s' }}
              onMouseEnter={e => { if (tab !== t) e.currentTarget.style.color = '#F4EFE7'; }}
              onMouseLeave={e => { if (tab !== t) e.currentTarget.style.color = 'rgba(244,239,231,0.4)'; }}>
              {t === 'performance' ? 'Performance' : 'Edit Film'}
            </button>
          );
        })}
        {!showTabs && <span style={{ padding: '10px 0', fontSize: 10, color: 'rgba(244,239,231,0.2)', fontStyle: 'italic' }}>{film.status === 'draft' ? 'Complete your film details below before submitting' : 'Review rejection details below'}</span>}
      </div>

      {film.status === 'rejected' && film.rejection && !showTabs && (
        <div style={{ background: 'rgba(192,57,43,0.06)', border: '1px solid rgba(192,57,43,0.15)', padding: '20px', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <AlertTriangle size={14} color="#c0392b" />
            <span style={{ fontSize: 11, fontWeight: 700, color: '#c0392b', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Rejected</span>
          </div>
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.4)', marginBottom: 4 }}>Reason</div>
            <div style={{ fontSize: 13, color: '#E0E0E0' }}>{film.rejection.reason}</div>
          </div>
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.4)', marginBottom: 4 }}>Moderation Notes</div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,231,0.6)', lineHeight: 1.6 }}>{film.rejection.notes}</div>
          </div>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.4)', marginBottom: 6 }}>Required Changes</div>
            {film.rejection.requiredChanges.map((ch, ci) => (
              <div key={ci} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#c0392b', flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: 'rgba(244,239,231,0.7)' }}>{ch}</span>
              </div>
            ))}
          </div>
          {!appealMode && !film.appeal && (
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setAppealMode('reupload')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', background: '#6d001a', border: '1px solid #6d001a', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Inter', sans-serif", ...CLIP }}>
                <Upload size={12} /> Reupload
              </button>
              <button onClick={() => setAppealMode('message')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', background: 'transparent', border: '1px solid rgba(192,57,43,0.3)', color: '#c0392b', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Inter', sans-serif" }}>
                <MessageSquare size={12} /> Write Appeal
              </button>
            </div>
          )}
          {appealMode === 'reupload' && (
            <div style={{ marginTop: 12, padding: '12px 16px', background: 'rgba(255,255,255,0.03)' }}>
              <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.6)', marginBottom: 8 }}>Upload a corrected version of your film for re-review.</div>
              <input type="file" accept="video/*" style={{ fontSize: 11, color: '#F4EFE7' }} onChange={() => { onFilmUpdate?.(film.id, { status: 'submitted', appeal: undefined }); setAppealMode(null); }} />
            </div>
          )}
          {appealMode === 'message' && (
            <div style={{ marginTop: 12 }}>
              <textarea value={appealMessage} onChange={e => setAppealMessage(e.target.value)} placeholder="Write your appeal message explaining why this decision should be reconsidered..." rows={3} style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', resize: 'vertical', lineHeight: 1.5, marginBottom: 8 }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => { if (appealMessage.trim()) { onFilmUpdate?.(film.id, { appeal: { type: 'message', message: appealMessage, status: 'pending' } as any }); setAppealMode(null); } }} style={{ padding: '8px 16px', background: '#6d001a', border: '1px solid #6d001a', color: '#F4EFE7', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: "'Inter', sans-serif", ...CLIP }}>Submit Appeal</button>
                <button onClick={() => setAppealMode(null)} style={{ padding: '8px 16px', background: 'transparent', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(244,239,231,0.5)', fontSize: 11, cursor: 'pointer', fontFamily: "'Inter', sans-serif" }}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'performance' && showTabs && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }}>
            <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '20px' }}>
              <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', marginBottom: 14 }}>Views Over Time</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 90 }}>
                {viewsData.map((v, i) => (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <div style={{ width: '100%', height: `${(v / maxV) * 100}%`, background: 'rgba(109,0,26,0.25)', borderRadius: '2px 2px 0 0', transition: 'height 0.5s', minHeight: 3 }} />
                    <span style={{ fontSize: 7, color: 'rgba(244,239,231,0.3)' }}>{MONTHLY_LABELS[i]}</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '20px' }}>
              <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', marginBottom: 14 }}>Earnings Over Time</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 90 }}>
                {earningsData.map((v, i) => (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <div style={{ width: '100%', height: `${(v / maxE) * 100}%`, background: 'rgba(109,127,181,0.25)', borderRadius: '2px 2px 0 0', transition: 'height 0.5s', minHeight: 3 }} />
                    <span style={{ fontSize: 7, color: 'rgba(244,239,231,0.3)' }}>{MONTHLY_LABELS[i]}</span>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 10, fontSize: 10, color: 'rgba(244,239,231,0.4)' }}>Total: <strong style={{ color: '#F4EFE7' }}>KSh {earningsData.reduce((a, b) => a + b, 0).toLocaleString()}</strong></div>
            </div>
          </div>
          {retention && (
            <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '20px', marginBottom: 24 }}>
              <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', marginBottom: 14 }}>Audience Retention</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 80, paddingTop: 4 }}>
                {retention.retention.map((r, i) => (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <div style={{ width: '100%', height: `${r.pct}%`, background: r.pct >= 50 ? 'rgba(109,0,26,0.2)' : 'rgba(109,127,181,0.15)', borderRadius: '2px 2px 0 0', transition: 'height 0.5s', minHeight: 3 }} />
                  </div>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 14 }}>
                <MetricCard label="Avg Watch" value={`${retention.avgWatchPct}%`} />
                <MetricCard label="Completion" value={`${retention.completionRate}%`} />
                <MetricCard label="Drop-off" value={retention.dropOffPoint} accent="#c0392b" />
                <MetricCard label="Watch Time" value={retention.avgWatchTime} />
              </div>
            </div>
          )}
          {completion && completion.rate > 0 && (
            <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '20px' }}>
              <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', marginBottom: 10 }}>Completion Rate</div>
              <ProgressBar pct={completion.rate} />
              <div style={{ marginTop: 6, fontSize: 11, color: 'rgba(244,239,231,0.4)' }}>{completion.rate}% &mdash; {completion.rate >= 80 ? 'Strong' : completion.rate >= 70 ? 'Good' : 'Average'} engagement</div>
            </div>
          )}
        </div>
      )}

      {(!showTabs || tab === 'edit') && (
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ fontSize: 12, color: 'rgba(244,239,231,0.6)', lineHeight: 1.7 }}>
            <strong style={{ color: '#F4EFE7' }}>Film Details</strong><br />
            Title: {film.title}<br />
            Year: {film.year} &middot; Genre: {film.genre} &middot; Runtime: {film.runtime}<br />
            Status: {film.status} &middot; Visibility: {film.visibility}<br />
            {film.uploadDate !== '\u2014' && <>Uploaded: {film.uploadDate}</>}
            {film.status === 'approved' && <><br />Views: {film.views.toLocaleString()} &middot; Earnings: KSh {film.earnings.toLocaleString()}</>}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Upload ────────────────────────────────────────────────────────────────────

function UploadView({ onBack }: { onBack: () => void }) {
  const [title, setTitle] = useState('');
  const [year, setYear] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [synopsisTouched, setSynopsisTouched] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  if (uploaded) {
    return (
      <div style={{ maxWidth: 600, margin: '80px auto', textAlign: 'center' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#6d001a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
          <Check size={28} color="#fff" strokeWidth={2.5} />
        </div>
        <h2 style={{ fontSize: 24, fontWeight: 800, color: '#F4EFE7', marginBottom: 12 }}>Film Submitted for Review</h2>
        <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.5)', lineHeight: 1.7, marginBottom: 32, maxWidth: 400, margin: '0 auto' }}>
          <strong style={{ color: '#C0C0C0' }}>{title}</strong> is now in the moderation queue. The editorial team will review it within 14 working days.
        </p>
        <button onClick={onBack} style={{ padding: '12px 28px', background: 'transparent', border: '1px solid rgba(109,0,26,0.4)', color: '#6d001a', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', ...CLIP }}>
          Back to Dashboard
        </button>
      </div>
    );
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected && selected.size > 10 * 1024 * 1024 * 1024) { setError('File exceeds 10GB limit'); return; }
    setFile(selected || null);
    setError('');
  };

  const handleSubmit = async () => {
    if (!title || !file) return;
    setUploading(true);
    setError('');
    try {
      const supabase = (await import('@/lib/supabase/client')).createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setError('You must be logged in'); setUploading(false); return; }

      // 1. Upload video to storage
      const ext = file.name.split('.').pop();
      const filePath = `${user.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('films').upload(filePath, file);
      if (uploadError) { setError(uploadError.message); setUploading(false); return; }

      const { data: { publicUrl } } = supabase.storage.from('films').getPublicUrl(filePath);

      // 2. Create film record
      const { data: film, error: filmError } = await (supabase.from('films') as any).insert({
        title, year, synopsis: synopsis || null,
        video_url: publicUrl,
        status: 'pending',
      }).select('id').single();

      if (filmError || !film) { setError(filmError?.message || 'Failed to create film'); setUploading(false); return; }

      // 3. Create submission record
      const { error: subError } = await (supabase.from('submissions') as any).insert({
        film_id: film.id,
        submitter_id: user.id,
        status: 'pending',
      });

      if (subError) { setError(subError.message); setUploading(false); return; }

      setUploaded(true);
    } catch (err: any) {
      setError(err?.message || 'Upload failed');
    }
    setUploading(false);
  };

  const ready = title && file;

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="SUBMIT" right={-20} fontSize={90} />
      <div style={{ marginBottom: 36 }}>
        <SectionHeader label="Distribution" />
        <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Upload Film</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'rgba(244,239,231,0.5)' }}>Submit your film for distribution</p>
      </div>
      <input ref={fileRef} type="file" accept="video/mp4,video/webm,video/quicktime" style={{ display: 'none' }} onChange={handleFileChange} />
      <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${file ? 'rgba(109,0,26,0.5)' : 'rgba(109,0,26,0.25)'}`, padding: '60px 40px', textAlign: 'center', marginBottom: 24, cursor: 'pointer' }}>
        <Upload size={32} color="rgba(109,0,26,0.4)" style={{ marginBottom: 12 }} />
        {file ? (
          <div>
            <div style={{ fontSize: 13, color: '#C0C0C0', marginBottom: 4 }}>{file.name}</div>
            <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)' }}>{(file.size / (1024 * 1024 * 1024)).toFixed(2)} GB</div>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 14, color: 'rgba(244,239,231,0.5)', marginBottom: 8 }}>Drop your film file here or click to browse</div>
            <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.2)' }}>Supports MP4, WebM, MOV &middot; Max 10GB</div>
          </>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Film Title</label>
          <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Enter film title" style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none' }} />
        </div>
        <div>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Release Year</label>
          <input type="text" value={year} onChange={e => setYear(e.target.value)} placeholder="2025" style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none' }} />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Synopsis</label>
          <textarea rows={4} value={synopsisTouched ? synopsis : ''} onChange={e => { setSynopsis(e.target.value); setSynopsisTouched(true); }} placeholder="Enter synopsis" style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', resize: 'vertical' }} />
        </div>
      </div>
      {error && (
        <div style={{ marginTop: 12, fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>
          {error}
        </div>
      )}
      <button onClick={handleSubmit} disabled={!ready || uploading}
        style={{ marginTop: 24, padding: '12px 32px', background: ready && !uploading ? '#6d001a' : 'rgba(255,255,255,0.06)', border: 'none', cursor: ready && !uploading ? 'pointer' : 'not-allowed', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: ready && !uploading ? '#F4EFE7' : 'rgba(244,239,231,0.2)', textTransform: 'uppercase' }}>
        {uploading ? 'Uploading...' : 'Submit for Review'}
      </button>
    </div>
  );
}

// ─── Analytics ─────────────────────────────────────────────────────────────────

function AnalyticsView({ onFilmSelect }: { onFilmSelect?: (f: CreatorFilm) => void }) {
  const [selectedFilmId, setSelectedFilmId] = useState(FILM_RETENTION[0].filmId);
  const selected = FILM_RETENTION.find(r => r.filmId === selectedFilmId)!;

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="DATA" right={-30} fontSize={90} />
      <div style={{ marginBottom: 36 }}>
        <SectionHeader label="Performance" />
        <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Analytics</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'rgba(244,239,231,0.5)' }}>Detailed performance metrics across all films</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, marginBottom: 32 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Eye size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Views Over Time</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 140, paddingTop: 8 }}>
            {AGGREGATE_MONTHLY_VIEWS.map((v, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ width: '100%', height: `${(v / Math.max(...AGGREGATE_MONTHLY_VIEWS, 1)) * 100}%`, background: i === AGGREGATE_MONTHLY_VIEWS.length - 1 ? '#6d001a' : 'rgba(109,0,26,0.2)', borderRadius: '3px 3px 0 0', transition: 'height 0.5s', minHeight: 4 }} />
                <span style={{ fontSize: 8, color: 'rgba(244,239,231,0.3)' }}>{MONTHLY_LABELS[i]}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Activity size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Earnings Over Time</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 140, paddingTop: 8 }}>
            {AGGREGATE_MONTHLY_EARNINGS.map((v, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ width: '100%', height: `${(v / Math.max(...AGGREGATE_MONTHLY_EARNINGS, 1)) * 100}%`, background: 'rgba(109,127,181,0.2)', borderRadius: '3px 3px 0 0', transition: 'height 0.5s', minHeight: 4 }} />
                <span style={{ fontSize: 8, color: 'rgba(244,239,231,0.3)' }}>{MONTHLY_LABELS[i]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px', marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
          <TrendingUp size={14} color="#6d001a" />
          <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Audience Retention</span>
        </div>
        <select value={selectedFilmId} onChange={e => setSelectedFilmId(Number(e.target.value))}
          style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', cursor: 'pointer', marginBottom: 20 }}>
          {FILM_RETENTION.map(r => <option key={r.filmId} value={r.filmId} style={{ color: '#111' }}>{r.filmTitle}</option>)}
        </select>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 100, paddingTop: 8 }}>
          {selected.retention.map((r, i) => (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
              <div style={{ width: '100%', height: `${r.pct}%`, background: r.pct >= 50 ? 'rgba(109,0,26,0.2)' : 'rgba(109,127,181,0.15)', borderRadius: '2px 2px 0 0', transition: 'height 0.5s', minHeight: 3 }} />
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 16 }}>
          <MetricCard label="Avg Watch" value={`${selected.avgWatchPct}%`} />
          <MetricCard label="Completion" value={`${selected.completionRate}%`} />
          <MetricCard label="Drop-off" value={selected.dropOffPoint} accent="#c0392b" />
          <MetricCard label="Watch Time" value={selected.avgWatchTime} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, marginBottom: 32 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <BarChart3 size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Completion Rate by Film</span>
          </div>
          {COMPLETION_RATES.filter(c => c.rate > 0).slice(0, 6).map(c => (
            <div key={c.film} style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ fontSize: 12, color: '#C0C0C0' }}>{c.film}</span><span style={{ fontSize: 12, color: '#6d001a' }}>{c.rate}%</span></div>
              <ProgressBar pct={c.rate} />
            </div>
          ))}
        </div>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Activity size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Film Insights</span>
          </div>
          {INSIGHTS.map((insight, i) => (
            <div key={i} style={{ padding: '14px 16px', marginBottom: 10, fontSize: 12, lineHeight: 1.6,
              background: insight.type === 'positive' ? 'rgba(109,0,26,0.06)' : insight.type === 'warning' ? 'rgba(109,0,26,0.06)' : 'rgba(109,127,181,0.06)',
              border: insight.type === 'positive' ? '1px solid rgba(109,0,26,0.15)' : insight.type === 'warning' ? '1px solid rgba(109,0,26,0.15)' : '1px solid rgba(109,127,181,0.15)',
              color: insight.type === 'positive' ? '#B0C090' : insight.type === 'warning' ? '#C0A050' : '#90A0C0' }}>
              {insight.text}
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 32, marginBottom: 48 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Globe size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Audience Geography</span>
          </div>
          {GEO_DATA.map(g => (
            <div key={g.country} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ fontSize: 12, color: '#C0C0C0' }}>{g.country}</span><span style={{ fontSize: 12, color: 'rgba(244,239,231,0.4)' }}>{g.pct}% &middot; {g.viewers.toLocaleString()}</span></div>
              <ProgressBar pct={g.pct} />
            </div>
          ))}
        </div>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Users size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Audience Demographics</span>
          </div>
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <PieChart size={13} color="#6d001a" />
              <span style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase' }}>Age</span>
            </div>
            {DEMO_DATA.map(d => (
              <div key={d.label} style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ fontSize: 12, color: '#C0C0C0' }}>{d.label}</span><span style={{ fontSize: 12, color: 'rgba(244,239,231,0.4)' }}>{d.pct}%</span></div>
                <ProgressBar pct={d.pct} />
              </div>
            ))}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Smartphone size={13} color="#6d001a" />
              <span style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase' }}>Devices</span>
            </div>
            {DEVICE_DATA.map(d => {
              const Icon = d.icon;
              return (
                <div key={d.label} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                  <Icon size={14} color="rgba(244,239,231,0.3)" />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ fontSize: 12, color: '#C0C0C0' }}>{d.label}</span><span style={{ fontSize: 12, color: 'rgba(244,239,231,0.4)' }}>{d.pct}%</span></div>
                    <ProgressBar pct={d.pct} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Revenue ───────────────────────────────────────────────────────────────────

function RevenueView() {
  const calcShare = CALCULATOR_DEFAULTS.yourPoints / CALCULATOR_DEFAULTS.totalPoints;
  const calcEstimated = Math.round(calcShare * CALCULATOR_DEFAULTS.monthlyPool);
  const calcWith500More = Math.round(((CALCULATOR_DEFAULTS.yourPoints + 500) / CALCULATOR_DEFAULTS.totalPoints) * CALCULATOR_DEFAULTS.monthlyPool);
  const calcWithGrowth = Math.round((CALCULATOR_DEFAULTS.yourPoints / CALCULATOR_DEFAULTS.totalPoints) * 2500000);
  const maxPoints = Math.max(...POINTS_HISTORY.map(p => p.points));
  const maxEarnings = Math.max(...AGGREGATE_MONTHLY_EARNINGS, 1);

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="ROYALTIES" right={-30} fontSize={85} />
      <div style={{ marginBottom: 36 }}>
        <SectionHeader label="Revenue" />
        <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Revenue &amp; Creator Points</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'rgba(244,239,231,0.5)' }}>Track your earnings, points, and payout history</p>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 40 }}>
        <StatCard icon={DollarSign} value={`KSh ${AGGREGATE_MONTHLY_EARNINGS[5].toLocaleString()}`} label="Current Month" sub="June 2025" accent="#6d001a" />
        <StatCard icon={DollarSign} value={`KSh ${(AGGREGATE_MONTHLY_EARNINGS[5] - 1250).toLocaleString()}`} label="Upcoming Payout" sub="15 July 2026" accent="#6D7FB5" />
        <StatCard icon={Award} value={`KSh ${(AGGREGATE_MONTHLY_EARNINGS.reduce((a, b) => a + b, 0) + 150000).toLocaleString()}`} label="Lifetime Earnings" sub="All time" />
        <StatCard icon={TrendingUp} value="60/40" label="Revenue Share" sub="Subscription: Creator/Platform" accent="#6d001a" />
      </div>

      <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px', marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
          <Activity size={14} color="#6d001a" />
          <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Revenue Calculator</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32 }}>
          <div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase', marginBottom: 6 }}>Current Creator Pool</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#F4EFE7', letterSpacing: '-0.01em' }}>KSh {CALCULATOR_DEFAULTS.monthlyPool.toLocaleString()}</div>
              </div>
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase', marginBottom: 6 }}>Total Platform Points</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#F4EFE7', letterSpacing: '-0.01em' }}>{CALCULATOR_DEFAULTS.totalPoints.toLocaleString()}</div>
              </div>
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase', marginBottom: 6 }}>Your Current Points</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#6d001a', letterSpacing: '-0.01em' }}>{CALCULATOR_DEFAULTS.yourPoints.toLocaleString()}</div>
              </div>
            </div>
          </div>
          <div style={{ borderLeft: '1px solid rgba(255,255,255,0.06)', paddingLeft: 32 }}>
            <div style={{ padding: '16px', background: 'rgba(109,0,26,0.06)', border: '1px solid rgba(109,0,26,0.15)', marginBottom: 16 }}>
              <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase', marginBottom: 8 }}>Estimated Earnings</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#6d001a', letterSpacing: '-0.02em' }}>KSh {calcEstimated.toLocaleString()}</div>
              <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.4)' }}>Your share: {(calcShare * 100).toFixed(2)}%</div>
            </div>
            <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.4)', textTransform: 'uppercase', marginBottom: 8 }}>What If</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 12, color: '#C0C0C0' }}>+500 more points</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#F4EFE7' }}>KSh {calcWith500More.toLocaleString()}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 12, color: '#C0C0C0' }}>Pool grows to KSh 2,500,000</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#F4EFE7' }}>KSh {calcWithGrowth.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <DollarSign size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Earnings History</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 120, paddingTop: 8 }}>
            {AGGREGATE_MONTHLY_EARNINGS.map((v, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ width: '100%', height: `${(v / maxEarnings) * 100}%`, background: i === AGGREGATE_MONTHLY_EARNINGS.length - 1 ? '#6d001a' : 'rgba(109,0,26,0.2)', borderRadius: '3px 3px 0 0', transition: 'height 0.5s', minHeight: 4 }} />
                <span style={{ fontSize: 8, color: 'rgba(244,239,231,0.3)' }}>{MONTHLY_LABELS[i]}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Award size={14} color="#6d001a" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Points History</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 120, paddingTop: 8 }}>
            {POINTS_HISTORY.map((p, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ width: '100%', height: `${(p.points / maxPoints) * 100}%`, background: 'rgba(109,127,181,0.25)', borderRadius: '3px 3px 0 0', transition: 'height 0.5s', minHeight: 4 }} />
                <span style={{ fontSize: 8, color: 'rgba(244,239,231,0.3)' }}>{p.month}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Settings ───────────────────────────────────────────────────────────────────

function SettingsView() {
  return (
    <div>
      <SectionHeader label="Preferences" />
      <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Settings</h1>
      <p style={{ margin: '0 0 24px', fontSize: 13, color: 'rgba(244,239,231,0.5)' }}>Manage your creator account</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 480 }}>
        <div>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Display Name</label>
          <input type="text" defaultValue="Jordan Blake" style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none' }} />
        </div>
        <div>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Payout Method</label>
          <select style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none' }}>
            <option>M-Pesa (254712345678)</option>
            <option>Bank Transfer</option>
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Bio</label>
          <textarea rows={3} defaultValue="Independent filmmaker based in Nairobi." style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', resize: 'vertical' }} />
        </div>
        <button style={{ padding: '10px 24px', background: '#6d001a', border: '1px solid #6d001a', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: '#F4EFE7', textTransform: 'uppercase', alignSelf: 'flex-start' }}>
          Save Settings
        </button>
      </div>
    </div>
  );
}

// ─── Main ──────────────────────────────────────────────────────────────────────

export default function CreatorPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    (async () => {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/auth'); return; }
      const { data: profile } = await (supabase.from('profiles') as any).select('role').eq('id', user.id).single();
      if (profile?.role !== 'creator' && profile?.role !== 'admin') { router.push('/dashboard'); return; }
      setAuthorized(true);
    })();
  }, [router]);

  if (!authorized) {
    return <div style={{ minHeight: '100vh', background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.7s linear infinite' }} />
    </div>;
  }

  const w = useWindowWidth();
  const isMobile = w < 1024;
  const [view, setView] = useState<View>('dashboard');
  const [selectedFilm, setSelectedFilm] = useState<CreatorFilm | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleNavigate = (v: View) => { setView(v); setSelectedFilm(null); if (isMobile) setSidebarOpen(false); };

  const handleFilmSelect = (film: CreatorFilm) => setSelectedFilm(film);

  const handleFilmUpdate = useCallback((id: number, updates: Partial<CreatorFilm>) => {
    const idx = FILMS.findIndex(f => f.id === id);
    if (idx >= 0) Object.assign(FILMS[idx], updates);
  }, []);

  const handleSignOut = async () => {
    const { createClient } = await import('@/lib/supabase/client');
    await createClient().auth.signOut();
    router.push('/');
  };

  return (
    <div className="page-fade" style={{ minHeight: '100vh', display: 'flex', fontFamily: "'Inter', sans-serif", background: '#111111' }}>
      {isMobile && sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} />
      )}
      <div style={{ width: 280, flexShrink: 0, position: isMobile ? 'fixed' : 'sticky', top: 0, left: 0, height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#111111', borderRight: '1px solid rgba(109,0,26,0.1)', zIndex: isMobile ? 100 : 'auto', transform: isMobile ? (sidebarOpen ? 'translateX(0)' : 'translateX(-100%)') : 'none', transition: 'transform 0.3s ease' }}>
        <div style={{ padding: '16px 28px 8px' }}>
          <Link href="/dashboard"><img src="/assets/icons/WORDMARK.png" alt="Arthouse" style={{ height: 120, objectFit: 'contain' }} /></Link>
        </div>
        <div style={{ padding: '0 28px', marginBottom: 8 }}>
          <div style={{ fontSize: 9, letterSpacing: '0.2em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Creator Dashboard</div>
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, padding: '0 12px' }}>
          {NAV_ITEMS.map(item => {
            const active = view === item.view && !selectedFilm;
            return (
              <button key={item.view} onClick={() => handleNavigate(item.view)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px', background: active ? 'rgba(109,0,26,0.1)' : 'transparent', border: active ? '1px solid rgba(109,0,26,0.25)' : '1px solid transparent', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 13, fontWeight: active ? 600 : 400, color: active ? '#F4EFE7' : 'rgba(244,239,231,0.5)', textAlign: 'left', width: '100%', transition: 'all 0.15s' }}
                onMouseEnter={e => { if (!active) e.currentTarget.style.color = '#F4EFE7'; }}
                onMouseLeave={e => { if (!active) e.currentTarget.style.color = 'rgba(244,239,231,0.5)'; }}>
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </div>
        <div style={{ padding: '20px 28px 28px', borderTop: '1px solid rgba(255,255,255,0.07)' }}>
          <Link href="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '11px 16px', textDecoration: 'none', border: '1px solid rgba(255,255,255,0.08)', fontFamily: "'Inter', sans-serif", fontSize: 12, fontWeight: 500, color: 'rgba(244,239,231,0.5)', textAlign: 'left', transition: 'all 0.15s' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#F4EFE7'; e.currentTarget.style.borderColor = 'rgba(109,0,26,0.3)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = 'rgba(244,239,231,0.5)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }}>
            <ArrowLeftFromLine size={14} />
            Back to Arthouse
          </Link>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {isMobile && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#111111' }}>
            <button onClick={() => setSidebarOpen(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex', color: 'rgba(244,239,231,0.7)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </button>
            <img src="/assets/icons/WORDMARK.png" alt="Arthouse" style={{ height: 120, objectFit: 'contain' }} />
          </div>
        )}
        <div style={{ flex: 1, padding: isMobile ? '24px 20px 48px' : '40px 48px 64px', maxWidth: 1280, width: '100%', margin: '0 auto' }}>
          {selectedFilm ? (
            <FilmDetailView film={selectedFilm} onBack={() => setSelectedFilm(null)} onFilmUpdate={handleFilmUpdate} />
          ) : (
            <>
              {view === 'dashboard' && <DashboardView onNavigate={handleNavigate} onFilmSelect={handleFilmSelect} />}
              {view === 'films' && <FilmsView onUploadClick={() => handleNavigate('upload')} onFilmSelect={handleFilmSelect} />}
              {view === 'upload' && <UploadView onBack={() => handleNavigate('dashboard')} />}
              {view === 'analytics' && <AnalyticsView />}
              {view === 'revenue' && <RevenueView />}
              {view === 'settings' && <SettingsView />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
