'use client';

import { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard, Film, Upload, BarChart3, DollarSign, Settings, LogOut,
  ChevronRight, Eye, EyeOff, AlertTriangle, Check, X, Plus, Search,
  TrendingUp, Award, Users, Globe, Smartphone, Activity,
  Info, ExternalLink, ArrowLeft, ArrowLeftFromLine, MessageSquare,
  PieChart, Star, Clock, Bookmark, Share2, Trash2
} from 'lucide-react';
import { ALL_FILMS } from '@/lib/allFilms';
import { useWindowWidth } from '@/lib/data';
import FilmWizard from '@/components/wizard/FilmWizard';
import { createClient } from '@/lib/supabase/client';
import { deleteFilm } from '@/lib/deleteFilm';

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

interface FilmRow {
  id: number; title: string; year: string; genres: string[];
  status: FilmStatus; visibility: FilmVisibility;
  views: number; earnings: number; poster_url: string | null;
  runtime: number | null; creator_id: string | null;
  published_at: string | null; created_at: string;
}

const NAV_ITEMS: { view: View; label: string; icon: React.ReactNode }[] = [
  { view: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
  { view: 'films', label: 'My Films', icon: <Film size={16} /> },
  { view: 'upload', label: 'Upload', icon: <Upload size={16} /> },
  { view: 'analytics', label: 'Analytics', icon: <BarChart3 size={16} /> },
  { view: 'revenue', label: 'Revenue', icon: <DollarSign size={16} /> },
  { view: 'settings', label: 'Settings', icon: <Settings size={16} /> },
];

const MONTHLY_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

let FILMS: CreatorFilm[] = [];
const FILM_TIME_SERIES: FilmTimeSeries[] = [];
const FILM_RETENTION: FilmRetentionData[] = [];
let AGGREGATE_MONTHLY_VIEWS: number[] = [0, 0, 0, 0, 0, 0];
let AGGREGATE_MONTHLY_EARNINGS: number[] = [0, 0, 0, 0, 0, 0];
const COMPLETION_RATES: { film: string; rate: number }[] = [];
const GEO_DATA: { country: string; pct: number; viewers: number }[] = [];
const DEMO_DATA: { label: string; pct: number }[] = [];
const DEVICE_DATA: { label: string; pct: number; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [];
const INSIGHTS: { text: string; type: 'positive' | 'warning' | 'info' }[] = [];
let PAYOUT_BREAKDOWN = { poolEarnings: 0, rentalRevenue: 0, refundAdjustments: 0, platformFees: 0, expectedDate: '—' };
const REVENUE_SHARE_DATA = { subscriptionCreator: 60, subscriptionPlatform: 40, rentalCreator: 90, rentalPlatform: 10 };
const CREATOR_POOL_DATA = { currentPool: 0, totalPlatformPoints: 0, yourPoints: 0 };
const STATUS_COLORS: Record<string, string> = { approved: '#2D5FE8', published: '#2D5FE8', submitted: '#2D5FE8', draft: '#9BA0AC', rejected: '#2D5FE8' };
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
    <div style={{ position: 'absolute', top, right, fontSize, fontFamily: "'Syne', sans-serif", fontWeight: 900, letterSpacing: '0.15em', color: 'rgba(155,160,172,0.06)', pointerEvents: 'none', userSelect: 'none', lineHeight: 1 }}>
      {text}
    </div>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
      <div style={{ width: 4, height: 28, background: '#E8362F', flexShrink: 0 }} />
      <span style={{ fontSize: 13, letterSpacing: '0.18em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, rgba(155,160,172,0.3), transparent)' }} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLORS[status] || '#9BA0AC';
  return (
    <span style={{ fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600, padding: '3px 8px', color, background: `${color}15`, border: `1px solid ${color}30`, fontFamily: "'IBM Plex Mono', monospace" }}>{status}</span>
  );
}

function ProgressBar({ pct, color = '#E8362F' }: { pct: number; color?: string }) {
  return (
    <div style={{ width: '100%', height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 2, overflow: 'hidden' }}>
      <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 2, transition: 'width 0.6s ease' }} />
    </div>
  );
}

function StatCard({ icon: Icon, value, label, sub, accent }: { icon: React.ComponentType<{ size?: number; color?: string }>; value: string; label: string; sub?: string; accent?: string }) {
  return (
    <div style={{ flex: 1, minWidth: 160, padding: '22px 24px', background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', transition: 'border 0.2s, transform 0.2s' }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(45,95,232,0.35)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; e.currentTarget.style.transform = 'none'; }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <div style={{ width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', background: accent ? `${accent}15` : 'rgba(155,160,172,0.08)', border: accent ? `1px solid ${accent}30` : '1px solid rgba(155,160,172,0.15)' }}>
          <Icon size={15} color={accent || '#E8362F'} />
        </div>
        <span style={{ fontSize: 9, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', fontWeight: 600 }}>{label}</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.02em', lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: '#9BA0AC', marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

function MetricCard({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', textAlign: 'center' }}>
      <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 800, color: accent || '#EDE6D6' }}>{value}</div>
    </div>
  );
}

// ─── Dashboard ─────────────────────────────────────────────────────────────────

function DashboardView({ films, onNavigate, onFilmSelect }: { films: CreatorFilm[]; onNavigate: (v: View) => void; onFilmSelect?: (f: CreatorFilm) => void }) {
  const [showCalc, setShowCalc] = useState(false);
  const poolAvailable = CREATOR_POOL_DATA.totalPlatformPoints > 0;
  const yourShare = poolAvailable ? CREATOR_POOL_DATA.yourPoints / CREATOR_POOL_DATA.totalPlatformPoints : 0;
  const estimatedEarnings = poolAvailable ? Math.round(yourShare * CREATOR_POOL_DATA.currentPool) : 0;
  const totalPayout = PAYOUT_BREAKDOWN.poolEarnings + PAYOUT_BREAKDOWN.rentalRevenue + PAYOUT_BREAKDOWN.refundAdjustments + PAYOUT_BREAKDOWN.platformFees;
  const noPayout = totalPayout === 0 && PAYOUT_BREAKDOWN.expectedDate === '—';

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="CREATOR" right={-10} fontSize={100} />
      <div style={{ marginBottom: 36 }}>
        <SectionHeader label="Overview" />
        <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Creator Dashboard</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'rgba(237,230,214,0.5)' }}>Your performance at a glance for June 2025</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 40 }}>
        {QUICK_ACTIONS.map(a => {
          const Icon = a.icon;
          return (
            <button key={a.id} onClick={() => onNavigate(a.id)}
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', padding: '24px 20px', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", textAlign: 'left', transition: 'background 0.2s, border 0.2s', display: 'flex', flexDirection: 'column', gap: 10, ...CLIP }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(45,95,232,0.08)'; e.currentTarget.style.border = '1px solid rgba(45,95,232,0.3)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.border = '1px solid rgba(255,255,255,0.08)'; }}>
              <Icon size={20} color="#E8362F" />
              <div style={{ fontSize: 13, fontWeight: 700, color: '#EDE6D6', letterSpacing: '0.04em' }}>{a.label}</div>
              <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.4)', lineHeight: 1.4 }}>{a.desc}</div>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, marginBottom: 40 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Award size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Creator Score &amp; Earnings</span>
          </div>
          {poolAvailable ? (
            <>
              <div style={{ padding: '16px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.15)', marginBottom: 20, textAlign: 'center' }}>
                <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase', marginBottom: 4 }}>Creator Score</div>
                <div style={{ fontSize: 36, fontWeight: 800, color: '#E8362F', letterSpacing: '-0.02em' }}>{CREATOR_POOL_DATA.yourPoints.toLocaleString()}</div>
                <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.4)' }}>points this period</div>
                <div style={{ marginTop: 8, padding: '5px 10px', background: 'rgba(155,160,172,0.08)', display: 'inline-block', fontSize: 10, color: '#B0C090', fontWeight: 600 }}>Top 12% of creators</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                {[
                  { label: 'Current Creator Pool', value: `KSh ${CREATOR_POOL_DATA.currentPool.toLocaleString()}` },
                  { label: 'Total Platform Points', value: CREATOR_POOL_DATA.totalPlatformPoints.toLocaleString() },
                  { label: 'Your Share', value: `${(yourShare * 100).toFixed(2)}%`, accent: true },
                  { label: 'Estimated Pool Earnings', value: `KSh ${estimatedEarnings.toLocaleString()}`, bold: true },
                ].map(r => (
                  <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                    <span style={{ fontSize: 12, color: '#9BA0AC' }}>{r.label}</span>
                    <span style={{ fontSize: 12, fontWeight: r.bold ? 800 : 600, color: r.accent ? '#E8362F' : '#EDE6D6' }}>{r.value}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ padding: '16px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.15)', marginBottom: 20, textAlign: 'center' }}>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)', lineHeight: 1.6 }}>Creator Score pool calculations become available once your films are published and streaming.</div>
            </div>
          )}
          <button onClick={() => setShowCalc(!showCalc)}
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(155,160,172,0.7)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0 }}>
            <Info size={12} /> How is this calculated?
          </button>
          {showCalc && (
            <div style={{ marginTop: 12, padding: '16px 18px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.15)', fontSize: 11, color: 'rgba(237,230,214,0.6)', lineHeight: 1.8 }}>
              <strong>How Creator Score is Earned</strong><br />Points are awarded for verified audience engagement: feature completions, watchlist adds, ratings, reviews, and shares.<br /><br />
              <strong>How Your Share is Calculated</strong><br />
              <div style={{ margin: '8px 0', padding: '10px 14px', background: 'rgba(0,0,0,0.2)', fontFamily: 'monospace', fontSize: 11 }}>
                Your Points &divide; Total Platform Points &times; Creator Pool = Your Earnings
              </div>
              <div style={{ color: '#9BA0AC' }}>
                {poolAvailable ? (
                  <>
                    {CREATOR_POOL_DATA.yourPoints.toLocaleString()} &divide; {CREATOR_POOL_DATA.totalPlatformPoints.toLocaleString()} &times; KSh {CREATOR_POOL_DATA.currentPool.toLocaleString()} = <strong style={{ color: '#EDE6D6' }}>KSh {estimatedEarnings.toLocaleString()}</strong>
                  </>
                ) : (
                  'Your points and the creator pool will appear here once your films are published and streaming.'
                )}
              </div>
            </div>
          )}
        </div>

        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <DollarSign size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Revenue Share &amp; Payout</span>
          </div>
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase', marginBottom: 12 }}>Revenue Share</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                { title: 'Subscription', you: `${REVENUE_SHARE_DATA.subscriptionCreator}%`, platform: `${REVENUE_SHARE_DATA.subscriptionPlatform}%` },
                { title: 'Rental', you: `${REVENUE_SHARE_DATA.rentalCreator}%`, platform: `${REVENUE_SHARE_DATA.rentalPlatform}%` },
              ].map(r => (
                <div key={r.title} style={{ padding: '14px', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <div style={{ fontSize: 8, letterSpacing: '0.08em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase', marginBottom: 6 }}>{r.title}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}><span style={{ fontSize: 12, color: '#9BA0AC' }}>You</span><span style={{ fontSize: 13, fontWeight: 700, color: '#E8362F' }}>{r.you}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ fontSize: 12, color: '#9BA0AC' }}>Arthouse</span><span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(237,230,214,0.3)' }}>{r.platform}</span></div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase', marginBottom: 12 }}>Upcoming Payout</div>
            {noPayout ? (
              <div style={{ padding: '14px 16px', border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#E8362F' }}>KSh 0</div>
                <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.4)', marginTop: 4 }}>No pending payout</div>
              </div>
            ) : (
              <div style={{ padding: '14px 16px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)' }}>Creator Pool Earnings</span><span style={{ fontSize: 11, color: '#9BA0AC' }}>KSh {PAYOUT_BREAKDOWN.poolEarnings.toLocaleString()}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)' }}>Rental Revenue</span><span style={{ fontSize: 11, color: '#9BA0AC' }}>KSh {PAYOUT_BREAKDOWN.rentalRevenue.toLocaleString()}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)' }}>Refund Adjustments</span><span style={{ fontSize: 11, color: '#c0392b' }}>- KSh {Math.abs(PAYOUT_BREAKDOWN.refundAdjustments).toLocaleString()}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}><span style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)' }}>Platform Fees</span><span style={{ fontSize: 11, color: '#c0392b' }}>- KSh {Math.abs(PAYOUT_BREAKDOWN.platformFees).toLocaleString()}</span></div>
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: '#EDE6D6', fontWeight: 600 }}>Estimated Payout</span>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: 16, fontWeight: 800, color: '#E8362F' }}>KSh {totalPayout.toLocaleString()}</span>
                    <div style={{ fontSize: 9, color: 'rgba(237,230,214,0.3)' }}>{PAYOUT_BREAKDOWN.expectedDate}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <SectionHeader label="Recent Films" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 1, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden' }}>
        {films.length === 0 ? (
          <div style={{ padding: '28px 20px', background: '#1a1a1a', textAlign: 'center', fontSize: 12, color: 'rgba(237,230,214,0.5)' }}>
            No films yet &mdash; upload your first film to see it here.
          </div>
        ) : films.map((film, i) => (
          <div key={film.id} onClick={() => onFilmSelect?.(film)}
            style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 20px', background: '#1a1a1a', borderBottom: i < films.length - 1 ? '1px solid rgba(255,255,255,0.03)' : 'none', cursor: 'pointer', transition: 'background 0.15s' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(45,95,232,0.06)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = '#1a1a1a'; }}>
            <div style={{ width: 36, height: 50, overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.06)' }}>
              <img src={film.poster} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#EDE6D6' }}>{film.title}</div>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)', marginTop: 2 }}>{film.year} &middot; {film.genre} &middot; {film.runtime}</div>
            </div>
            <StatusBadge status={film.status} />
            {film.status === 'approved' && <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.4)' }}>{film.views.toLocaleString()} views</div>}
            <ChevronRight size={14} color="rgba(237,230,214,0.2)" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Films ─────────────────────────────────────────────────────────────────────

function FilmsView({ films, onUploadClick, onFilmSelect }: { films: CreatorFilm[]; onUploadClick: () => void; onFilmSelect?: (f: CreatorFilm) => void }) {
  const [search, setSearch] = useState('');
  const [deleting, setDeleting] = useState<number | null>(null);
  const filtered = films.filter(f => !search || f.title.toLowerCase().includes(search.toLowerCase()) || f.genre.toLowerCase().includes(search.toLowerCase()));

  const handleDelete = async (filmId: number, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;
    setDeleting(filmId);
    const { error } = await deleteFilm(filmId);
    setDeleting(null);
    if (error) {
      alert(`Failed to delete film: ${error}`);
    } else {
      window.location.reload();
    }
  };

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="LIBRARY" right={-10} fontSize={100} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 36 }}>
        <div>
          <SectionHeader label="Library" />
          <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>My Films</h1>
          <p style={{ margin: 0, fontSize: 13, color: 'rgba(237,230,214,0.5)' }}>{films.length} films uploaded</p>
        </div>
        <button onClick={onUploadClick} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: '#E8362F', border: '1px solid #E8362F', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", ...CLIP }}>
          <Plus size={14} /> Upload New Film
        </button>
      </div>
      {films.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden' }}>
          <div style={{ padding: '48px 24px', background: '#1a1a1a', textAlign: 'center' }}>
            <div style={{ fontSize: 13, color: '#9BA0AC', marginBottom: 6 }}>No films yet. Upload your first film to get started.</div>
            <button onClick={onUploadClick} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: '#E8362F', border: '1px solid #E8362F', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", ...CLIP }}>
              <Plus size={14} /> Upload New Film
            </button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ marginBottom: 24, display: 'flex', gap: 12, alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', padding: '8px 14px', flex: 1, maxWidth: 360 }}>
              <Search size={14} color="rgba(237,230,214,0.4)" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search films..." style={{ background: 'none', border: 'none',  color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif", width: '100%' }} />
            </div>
            <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)' }}>{filtered.length} of {films.length}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden' }}>
            {filtered.map((film, i) => (
              <div key={film.id}>
                <div onClick={() => onFilmSelect?.(film)}
                  style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '16px 20px', background: '#1a1a1a', borderBottom: i < filtered.length - 1 ? '1px solid rgba(255,255,255,0.03)' : 'none', cursor: 'pointer', transition: 'background 0.15s' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(45,95,232,0.04)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = '#1a1a1a'; }}>
                  <div style={{ width: 40, height: 56, overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.06)' }}>
                    <img src={film.poster} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#EDE6D6' }}>{film.title}</div>
                    <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)', marginTop: 2 }}>{film.year} &middot; {film.genre} &middot; {film.runtime}</div>
                  </div>
                  <StatusBadge status={film.status} />
                  {film.status === 'approved' && (
                    <div style={{ display: 'flex', gap: 20, textAlign: 'right' }}>
                      <div><div style={{ fontSize: 9, letterSpacing: '0.08em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase' }}>Views</div><div style={{ fontSize: 13, fontWeight: 600, color: '#9BA0AC' }}>{film.views.toLocaleString()}</div></div>
                      <div><div style={{ fontSize: 9, letterSpacing: '0.08em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase' }}>Earnings</div><div style={{ fontSize: 13, fontWeight: 600, color: '#E8362F' }}>KSh {film.earnings.toLocaleString()}</div></div>
                    </div>
                  )}
                  <button
                    onClick={(e) => handleDelete(film.id, film.title, e)}
                    disabled={deleting === film.id}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: deleting === film.id ? 'not-allowed' : 'pointer',
                      padding: '8px',
                      marginRight: 4,
                      opacity: deleting === film.id ? 0.5 : 0.7,
                      transition: 'opacity 0.15s'
                    }}
                    onMouseEnter={e => { if (deleting !== film.id) e.currentTarget.style.opacity = '1'; }}
                    onMouseLeave={e => { e.currentTarget.style.opacity = '0.7'; }}
                    title="Delete film"
                  >
                    <Trash2 size={14} color="rgba(224,85,85,0.8)" />
                  </button>
                  <ChevronRight size={14} color="rgba(237,230,214,0.2)" />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Film Detail ───────────────────────────────────────────────────────────────

function FilmDetailView({ film, onBack, onFilmUpdate, onFilmSaved, onVisibilityChange }: {
  film: CreatorFilm; onBack: () => void; onFilmUpdate?: (id: number, updates: Partial<CreatorFilm>) => void;
  onFilmSaved: (id: number, title: string) => void; onVisibilityChange: (id: number, visibility: FilmVisibility) => void;
}) {
  const [tab, setTab] = useState<'performance' | 'edit'>(film.status !== 'draft' && film.status !== 'rejected' ? 'performance' : 'edit');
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
      <button onClick={onBack} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(155,160,172,0.7)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0, marginBottom: 24 }}>
        <ArrowLeft size={13} /> Back
      </button>
      <div style={{ display: 'flex', gap: 24, marginBottom: 28 }}>
        <div style={{ width: 72, height: 100, overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.08)' }}>
          <img src={film.poster} alt={film.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>{film.title}</h1>
            <span style={{ fontSize: 12, color: 'rgba(237,230,214,0.3)' }}>{film.year}</span>
          </div>
          <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.4)', marginBottom: 8 }}>{film.genre} &middot; {film.runtime}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <StatusBadge status={film.status} />
            <select value={film.visibility} onChange={e => onVisibilityChange(film.id, e.target.value as FilmVisibility)}
              style={{ padding: '4px 8px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#EDE6D6', fontSize: 10, fontFamily: "'Hanken Grotesk', sans-serif", cursor: 'pointer',  }}>
              <option value="public" style={{ color: '#050505' }}>Public</option>
              <option value="private" style={{ color: '#050505' }}>Private</option>
              <option value="unlisted" style={{ color: '#050505' }}>Unlisted</option>
            </select>
            {film.appeal && <span style={{ fontSize: 10, color: 'rgba(243,156,18,0.8)', letterSpacing: '0.05em' }}>Appeal {film.appeal.status}</span>}
            {film.status === 'approved' && (
              <><span style={{ fontSize: 11, color: 'rgba(237,230,214,0.4)' }}>{film.views.toLocaleString()} views</span><span style={{ fontSize: 11, fontWeight: 700, color: '#E8362F' }}>KSh {film.earnings.toLocaleString()}</span></>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {(['performance', 'edit'] as const).map(t => {
          if (t === 'performance' && !showTabs) return null;
          return (
            <button key={t} onClick={() => setTab(t)}
              style={{ padding: '10px 20px', background: 'none', border: 'none', borderBottom: tab === t ? '2px solid #E8362F' : '2px solid transparent', color: tab === t ? '#EDE6D6' : 'rgba(237,230,214,0.4)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", transition: 'all 0.15s' }}
              onMouseEnter={e => { if (tab !== t) e.currentTarget.style.color = '#EDE6D6'; }}
              onMouseLeave={e => { if (tab !== t) e.currentTarget.style.color = 'rgba(237,230,214,0.4)'; }}>
              {t === 'performance' ? 'Performance' : 'Edit Film'}
            </button>
          );
        })}
        {!showTabs && <span style={{ padding: '10px 0', fontSize: 10, color: 'rgba(237,230,214,0.2)', fontStyle: 'italic' }}>{film.status === 'draft' ? 'Complete your film details below before submitting' : 'Review rejection details below'}</span>}
      </div>

      {film.status === 'rejected' && film.rejection && !showTabs && (
        <div style={{ background: 'rgba(192,57,43,0.06)', border: '1px solid rgba(192,57,43,0.15)', padding: '20px', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <AlertTriangle size={14} color="#c0392b" />
            <span style={{ fontSize: 11, fontWeight: 700, color: '#c0392b', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Rejected</span>
          </div>
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.4)', marginBottom: 4 }}>Reason</div>
            <div style={{ fontSize: 13, color: '#EDE6D6' }}>{film.rejection.reason}</div>
          </div>
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.4)', marginBottom: 4 }}>Moderation Notes</div>
            <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.6)', lineHeight: 1.6 }}>{film.rejection.notes}</div>
          </div>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.4)', marginBottom: 6 }}>Required Changes</div>
            {film.rejection.requiredChanges.map((ch, ci) => (
              <div key={ci} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#c0392b', flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: 'rgba(237,230,214,0.7)' }}>{ch}</span>
              </div>
            ))}
          </div>
          {!appealMode && !film.appeal && (
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setAppealMode('reupload')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', background: '#E8362F', border: '1px solid #E8362F', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", ...CLIP }}>
                <Upload size={12} /> Reupload
              </button>
              <button onClick={() => setAppealMode('message')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', background: 'transparent', border: '1px solid rgba(192,57,43,0.3)', color: '#c0392b', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif" }}>
                <MessageSquare size={12} /> Write Appeal
              </button>
            </div>
          )}
          {appealMode === 'reupload' && (
            <div style={{ marginTop: 12, padding: '12px 16px', background: 'rgba(255,255,255,0.03)' }}>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.6)', marginBottom: 8 }}>Upload a corrected version of your film for re-review.</div>
              <input type="file" accept="video/*" style={{ fontSize: 11, color: '#EDE6D6' }} onChange={() => { onFilmUpdate?.(film.id, { status: 'submitted', appeal: undefined }); setAppealMode(null); }} />
            </div>
          )}
          {appealMode === 'message' && (
            <div style={{ marginTop: 12 }}>
              <textarea value={appealMessage} onChange={e => setAppealMessage(e.target.value)} placeholder="Write your appeal message explaining why this decision should be reconsidered..." rows={3} style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  resize: 'vertical', lineHeight: 1.5, marginBottom: 8 }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => { if (appealMessage.trim()) { onFilmUpdate?.(film.id, { appeal: { type: 'message', message: appealMessage, status: 'pending' } as any }); setAppealMode(null); } }} style={{ padding: '8px 16px', background: '#E8362F', border: '1px solid #E8362F', color: '#050505', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", ...CLIP }}>Submit Appeal</button>
                <button onClick={() => setAppealMode(null)} style={{ padding: '8px 16px', background: 'transparent', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(237,230,214,0.5)', fontSize: 11, cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif" }}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'performance' && showTabs && (
        ts ? (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }}>
            <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '20px' }}>
              <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase', marginBottom: 14 }}>Views Over Time</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 90 }}>
                {viewsData.map((v, i) => (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <div style={{ width: '100%', height: `${(v / maxV) * 100}%`, background: 'rgba(155,160,172,0.25)', borderRadius: '2px 2px 0 0', transition: 'height 0.5s', minHeight: 3 }} />
                    <span style={{ fontSize: 7, color: 'rgba(237,230,214,0.3)' }}>{MONTHLY_LABELS[i]}</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '20px' }}>
              <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase', marginBottom: 14 }}>Earnings Over Time</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 90 }}>
                {earningsData.map((v, i) => (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <div style={{ width: '100%', height: `${(v / maxE) * 100}%`, background: 'rgba(109,127,181,0.25)', borderRadius: '2px 2px 0 0', transition: 'height 0.5s', minHeight: 3 }} />
                    <span style={{ fontSize: 7, color: 'rgba(237,230,214,0.3)' }}>{MONTHLY_LABELS[i]}</span>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 10, fontSize: 10, color: 'rgba(237,230,214,0.4)' }}>Total: <strong style={{ color: '#EDE6D6' }}>KSh {earningsData.reduce((a, b) => a + b, 0).toLocaleString()}</strong></div>
            </div>
          </div>
          {retention && (
            <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '20px', marginBottom: 24 }}>
              <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase', marginBottom: 14 }}>Audience Retention</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 80, paddingTop: 4 }}>
                {retention.retention.map((r, i) => (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <div style={{ width: '100%', height: `${r.pct}%`, background: r.pct >= 50 ? 'rgba(45,95,232,0.25)' : 'rgba(109,127,181,0.15)', borderRadius: '2px 2px 0 0', transition: 'height 0.5s', minHeight: 3 }} />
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
              <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase', marginBottom: 10 }}>Completion Rate</div>
              <ProgressBar pct={completion.rate} />
              <div style={{ marginTop: 6, fontSize: 11, color: 'rgba(237,230,214,0.4)' }}>{completion.rate}% &mdash; {completion.rate >= 80 ? 'Strong' : completion.rate >= 70 ? 'Good' : 'Average'} engagement</div>
            </div>
          )}
        </div>
        ) : (
        <div style={{ padding: '40px 24px', background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 13, color: '#9BA0AC', marginBottom: 6 }}>No viewing analytics available yet</div>
          <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.4)' }}>Analytics will appear once your film is published and being watched.</div>
        </div>
        ))}
      {tab === 'edit' && (
        <FilmWizard mode="creator" filmId={film.id} onPublished={onFilmSaved} />
      )}
    </div>
  );
}

// ─── Upload ────────────────────────────────────────────────────────────────────

function UploadView({ onBack }: { onBack: () => void }) {
  return <FilmWizard mode="creator" onPublished={() => undefined} />;
}

// ─── Analytics ─────────────────────────────────────────────────────────────────

function AnalyticsView({ onFilmSelect }: { onFilmSelect?: (f: CreatorFilm) => void }) {
  const [selectedFilmId, setSelectedFilmId] = useState<number | null>(FILM_RETENTION.length > 0 ? FILM_RETENTION[0].filmId : null);
  const selected = selectedFilmId !== null ? FILM_RETENTION.find(r => r.filmId === selectedFilmId) : undefined;
  const hasRetention = FILM_RETENTION.length > 0;
  const hasAggregates = AGGREGATE_MONTHLY_VIEWS.some(v => v > 0) || AGGREGATE_MONTHLY_EARNINGS.some(v => v > 0);
  const empty = !hasRetention && !hasAggregates;

  if (empty) {
    return (
      <div style={{ position: 'relative', overflow: 'hidden' }}>
        <GhostText text="DATA" right={-30} fontSize={90} />
        <div style={{ marginBottom: 36 }}>
          <SectionHeader label="Performance" />
          <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Analytics</h1>
          <p style={{ margin: 0, fontSize: 13, color: 'rgba(237,230,214,0.5)' }}>Detailed performance metrics across all films</p>
        </div>
        <div style={{ padding: '56px 24px', background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 13, color: '#9BA0AC', lineHeight: 1.6 }}>No analytics yet &mdash; data appears once your films are streaming and being watched.</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="DATA" right={-30} fontSize={90} />
      <div style={{ marginBottom: 36 }}>
        <SectionHeader label="Performance" />
        <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Analytics</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'rgba(237,230,214,0.5)' }}>Detailed performance metrics across all films</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, marginBottom: 32 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Eye size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Views Over Time</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 140, paddingTop: 8 }}>
            {AGGREGATE_MONTHLY_VIEWS.map((v, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ width: '100%', height: `${(v / Math.max(...AGGREGATE_MONTHLY_VIEWS, 1)) * 100}%`, background: i === AGGREGATE_MONTHLY_VIEWS.length - 1 ? '#2D5FE8' : 'rgba(45,95,232,0.2)', borderRadius: '3px 3px 0 0', transition: 'height 0.5s', minHeight: 4 }} />
                <span style={{ fontSize: 8, color: 'rgba(237,230,214,0.3)' }}>{MONTHLY_LABELS[i]}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Activity size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Earnings Over Time</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 140, paddingTop: 8 }}>
            {AGGREGATE_MONTHLY_EARNINGS.map((v, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ width: '100%', height: `${(v / Math.max(...AGGREGATE_MONTHLY_EARNINGS, 1)) * 100}%`, background: 'rgba(109,127,181,0.2)', borderRadius: '3px 3px 0 0', transition: 'height 0.5s', minHeight: 4 }} />
                <span style={{ fontSize: 8, color: 'rgba(237,230,214,0.3)' }}>{MONTHLY_LABELS[i]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {selected ? (
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px', marginBottom: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <TrendingUp size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Audience Retention</span>
          </div>
          <select value={selectedFilmId ?? undefined} onChange={e => setSelectedFilmId(Number(e.target.value))}
            style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  cursor: 'pointer', marginBottom: 20 }}>
            {FILM_RETENTION.map(r => <option key={r.filmId} value={r.filmId} style={{ color: '#050505' }}>{r.filmTitle}</option>)}
          </select>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 100, paddingTop: 8 }}>
            {selected.retention.map((r, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                <div style={{ width: '100%', height: `${r.pct}%`, background: r.pct >= 50 ? 'rgba(45,95,232,0.25)' : 'rgba(109,127,181,0.15)', borderRadius: '2px 2px 0 0', transition: 'height 0.5s', minHeight: 3 }} />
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
      ) : (
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px', marginBottom: 32, textAlign: 'center' }}>
          <div style={{ fontSize: 13, color: '#9BA0AC' }}>No viewing analytics available yet</div>
        </div>
      )}

      {(COMPLETION_RATES.length > 0 || INSIGHTS.length > 0) && (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, marginBottom: 32 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <BarChart3 size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Completion Rate by Film</span>
          </div>
          {COMPLETION_RATES.filter(c => c.rate > 0).slice(0, 6).map(c => (
            <div key={c.film} style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ fontSize: 12, color: '#9BA0AC' }}>{c.film}</span><span style={{ fontSize: 12, color: '#E8362F' }}>{c.rate}%</span></div>
              <ProgressBar pct={c.rate} />
            </div>
          ))}
        </div>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Activity size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Film Insights</span>
          </div>
          {INSIGHTS.map((insight, i) => (
            <div key={i} style={{ padding: '14px 16px', marginBottom: 10, fontSize: 12, lineHeight: 1.6,
              background: insight.type === 'positive' ? 'rgba(45,95,232,0.06)' : insight.type === 'warning' ? 'rgba(155,160,172,0.06)' : 'rgba(109,127,181,0.06)',
              border: insight.type === 'positive' ? '1px solid rgba(45,95,232,0.15)' : insight.type === 'warning' ? '1px solid rgba(155,160,172,0.15)' : '1px solid rgba(109,127,181,0.15)',
              color: insight.type === 'positive' ? '#B0C090' : insight.type === 'warning' ? '#C0A050' : '#90A0C0' }}>
              {insight.text}
            </div>
          ))}
        </div>
      </div>
      )}

      {(GEO_DATA.length > 0 || DEMO_DATA.length > 0 || DEVICE_DATA.length > 0) && (
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 32, marginBottom: 48 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Globe size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Audience Geography</span>
          </div>
          {GEO_DATA.map(g => (
            <div key={g.country} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ fontSize: 12, color: '#9BA0AC' }}>{g.country}</span><span style={{ fontSize: 12, color: 'rgba(237,230,214,0.4)' }}>{g.pct}% &middot; {g.viewers.toLocaleString()}</span></div>
              <ProgressBar pct={g.pct} />
            </div>
          ))}
        </div>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Users size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Audience Demographics</span>
          </div>
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <PieChart size={13} color="#E8362F" />
              <span style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase' }}>Age</span>
            </div>
            {DEMO_DATA.map(d => (
              <div key={d.label} style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ fontSize: 12, color: '#9BA0AC' }}>{d.label}</span><span style={{ fontSize: 12, color: 'rgba(237,230,214,0.4)' }}>{d.pct}%</span></div>
                <ProgressBar pct={d.pct} />
              </div>
            ))}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Smartphone size={13} color="#E8362F" />
              <span style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.4)', textTransform: 'uppercase' }}>Devices</span>
            </div>
            {DEVICE_DATA.map(d => {
              const Icon = d.icon;
              return (
                <div key={d.label} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                  <Icon size={14} color="rgba(237,230,214,0.3)" />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ fontSize: 12, color: '#9BA0AC' }}>{d.label}</span><span style={{ fontSize: 12, color: 'rgba(237,230,214,0.4)' }}>{d.pct}%</span></div>
                    <ProgressBar pct={d.pct} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

// ─── Revenue ───────────────────────────────────────────────────────────────────

function RevenueView() {
  const totalEarnings = AGGREGATE_MONTHLY_EARNINGS.reduce((a, b) => a + b, 0);
  const noRevenue = totalEarnings === 0;
  const currentMonthEarnings = AGGREGATE_MONTHLY_EARNINGS[5] || 0;
  const maxEarnings = Math.max(...AGGREGATE_MONTHLY_EARNINGS, 1);

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <GhostText text="ROYALTIES" right={-30} fontSize={85} />
      <div style={{ marginBottom: 36 }}>
        <SectionHeader label="Revenue" />
        <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Revenue &amp; Creator Points</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'rgba(237,230,214,0.5)' }}>Track your earnings, points, and payout history</p>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 40 }}>
        <StatCard icon={DollarSign} value={`KSh ${currentMonthEarnings.toLocaleString()}`} label="Current Month" sub={noRevenue ? 'No revenue yet' : 'June 2025'} accent="#E8362F" />
        <StatCard icon={DollarSign} value={`KSh ${currentMonthEarnings.toLocaleString()}`} label="Upcoming Payout" sub={noRevenue ? 'No pending payout' : '15 July 2026'} accent="#6D7FB5" />
        <StatCard icon={Award} value={`KSh ${totalEarnings.toLocaleString()}`} label="Lifetime Earnings" sub={noRevenue ? 'No revenue yet' : 'All time'} />
        <StatCard icon={TrendingUp} value="60/40" label="Revenue Share" sub="Subscription: Creator/Platform" accent="#E8362F" />
      </div>

      <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px', marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
          <Activity size={14} color="#E8362F" />
          <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Revenue Calculator</span>
        </div>
        <div style={{ padding: '20px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', textAlign: 'center' }}>
          <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.5)', lineHeight: 1.6 }}>Pool and points become available once your films are published and streaming.</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32 }}>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <DollarSign size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Earnings History</span>
          </div>
          {noRevenue ? (
            <div style={{ textAlign: 'center', padding: '24px 16px' }}>
              <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.5)' }}>No revenue yet &mdash; earnings appear once your films are streaming.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 120, paddingTop: 8 }}>
              {AGGREGATE_MONTHLY_EARNINGS.map((v, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <div style={{ width: '100%', height: `${(v / maxEarnings) * 100}%`, background: i === AGGREGATE_MONTHLY_EARNINGS.length - 1 ? '#2D5FE8' : 'rgba(45,95,232,0.2)', borderRadius: '3px 3px 0 0', transition: 'height 0.5s', minHeight: 4 }} />
                  <span style={{ fontSize: 8, color: 'rgba(237,230,214,0.3)' }}>{MONTHLY_LABELS[i]}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Award size={14} color="#E8362F" />
            <span style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Points History</span>
          </div>
          <div style={{ textAlign: 'center', padding: '24px 16px' }}>
            <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.5)', lineHeight: 1.6 }}>Pool and points become available once your films are published and streaming.</div>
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
      <h1 style={{ margin: '0 0 4px', fontSize: 32, fontWeight: 800, color: '#EDE6D6', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>Settings</h1>
      <p style={{ margin: '0 0 24px', fontSize: 13, color: 'rgba(237,230,214,0.5)' }}>Manage your creator account</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 480 }}>
        <div>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Display Name</label>
          <input type="text" defaultValue="Jordan Blake" style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif",  }} />
        </div>
        <div>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Payout Method</label>
          <select style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif",  }}>
            <option>M-Pesa (254712345678)</option>
            <option>Bank Transfer</option>
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Bio</label>
          <textarea rows={3} defaultValue="Independent filmmaker based in Nairobi." style={{ width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif",  resize: 'vertical' }} />
        </div>
        <button style={{ padding: '10px 24px', background: '#E8362F', border: '1px solid #E8362F', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: '#050505', textTransform: 'uppercase', alignSelf: 'flex-start' }}>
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
  const w = useWindowWidth();
  const isMobile = w < 1024;
  const [view, setView] = useState<View>('dashboard');
  const [selectedFilm, setSelectedFilm] = useState<CreatorFilm | null>(null);
  const [films, setFilms] = useState<CreatorFilm[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleNavigate = (v: View) => { setView(v); setSelectedFilm(null); if (isMobile) setSidebarOpen(false); };

  const handleFilmSelect = (film: CreatorFilm) => setSelectedFilm(film);

  const handleFilmUpdate = useCallback((id: number, updates: Partial<CreatorFilm>) => {
    const idx = FILMS.findIndex(f => f.id === id);
    if (idx >= 0) { Object.assign(FILMS[idx], updates); setFilms([...FILMS]); }
  }, []);

  const [, setFilmsTick] = useState(0);

  const loadFilms = useCallback(async (userId: string) => {
    const supabase = createClient();
    const { data: myFilms } = await supabase.from('films').select('*').eq('creator_id', userId).order('created_at', { ascending: false }) as unknown as { data: FilmRow[] | null };
    const { data: mySubs } = await (supabase.from('submissions') as any).select('*').eq('submitter_id', userId).order('created_at', { ascending: false }) as unknown as { data: { film_id: number; status: string; rejection_reason: string | null; rejection_notes: string | null; required_changes: string[] }[] | null };
    const latestReject = new Map<number, { reason: string; notes: string; requiredChanges: string[] }>();
    if (mySubs) {
      for (const s of mySubs) {
        if (s.status === 'rejected' && !latestReject.has(s.film_id)) {
          latestReject.set(s.film_id, {
            reason: s.rejection_reason || 'Changes required',
            notes: s.rejection_notes || '',
            requiredChanges: Array.isArray(s.required_changes) ? s.required_changes : [],
          });
        }
      }
    }
    const mapped = myFilms && myFilms.length > 0
      ? myFilms.map(f => ({
          id: f.id,
          title: f.title,
          year: f.year || '—',
          genre: Array.isArray(f.genres) ? f.genres.join(', ') : '—',
          status: f.status,
          visibility: f.visibility,
          views: f.views || 0,
          earnings: f.earnings || 0,
          poster: f.poster_url || '/assets/images/portraits/placeholder.webp',
          uploadDate: f.published_at ? new Date(f.published_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : (f.created_at ? new Date(f.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '—'),
          runtime: f.runtime ? `${Math.floor(f.runtime / 60)}h ${f.runtime % 60}m` : '—',
          rejection: latestReject.get(f.id),
        }))
      : [];
    FILMS = mapped;
    setFilms(mapped);
    const totalViews = mapped.reduce((s, film) => s + film.views, 0);
    const totalEarnings = mapped.reduce((s, film) => s + film.earnings, 0);
    AGGREGATE_MONTHLY_VIEWS = [0, 0, 0, 0, 0, totalViews];
    AGGREGATE_MONTHLY_EARNINGS = [0, 0, 0, 0, 0, totalEarnings];
    PAYOUT_BREAKDOWN = { poolEarnings: totalEarnings, rentalRevenue: 0, refundAdjustments: 0, platformFees: 0, expectedDate: '—' };
    setFilmsTick(t => t + 1);
  }, []);

  const handleFilmSaved = useCallback(async () => {
    const { data: { user } } = await createClient().auth.getUser();
    if (user) await loadFilms(user.id);
    setView('films');
    setSelectedFilm(null);
  }, [loadFilms]);

  const handleVisibilityChange = useCallback(async (id: number, visibility: FilmVisibility) => {
    const supabase = createClient();
    const { error } = await (supabase.from('films') as any).update({ visibility }).eq('id', id);
    if (error) return;
    const idx = FILMS.findIndex(f => f.id === id);
    if (idx >= 0) { FILMS[idx].visibility = visibility; setFilms([...FILMS]); }
    setFilmsTick(t => t + 1);
  }, []);

  const handleSignOut = async () => {
    const { createClient } = await import('@/lib/supabase/client');
    await createClient().auth.signOut();
    router.push('/');
  };

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/auth'); return; }
      const { data: profile } = await (supabase.from('profiles') as any).select('role').eq('id', user.id).single();
      if (profile?.role !== 'creator' && profile?.role !== 'admin') { router.push('/dashboard'); return; }
      await loadFilms(user.id);
      setAuthorized(true);
    })();
  }, [router, loadFilms]);

  if (!authorized) {
    return <div style={{ minHeight: '100vh', background: '#050505', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.7s linear infinite' }} />
    </div>;
  }

  return (
    <div className="page-fade" style={{ minHeight: '100vh', display: 'flex', fontFamily: "'Hanken Grotesk', sans-serif", background: '#050505' }}>
      {isMobile && sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} />
      )}
      <div style={{ width: 280, flexShrink: 0, position: isMobile ? 'fixed' : 'sticky', top: 0, left: 0, height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#050505', borderRight: '1px solid rgba(155,160,172,0.15)', zIndex: isMobile ? 100 : 'auto', transform: isMobile ? (sidebarOpen ? 'translateX(0)' : 'translateX(-100%)') : 'none', transition: 'transform 0.3s ease' }}>
        <div style={{ padding: '16px 28px 8px' }}>
          <Link href="/dashboard"><img src="/assets/icons/WORDMARK.png" alt="Arthouse" style={{ height: 120, objectFit: 'contain' }} /></Link>
        </div>
        <div style={{ padding: '0 28px', marginBottom: 8 }}>
          <div style={{ fontSize: 9, letterSpacing: '0.2em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Creator Dashboard</div>
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, padding: '0 12px' }}>
          {NAV_ITEMS.map(item => {
            const active = view === item.view && !selectedFilm;
            return (
              <button key={item.view} onClick={() => handleNavigate(item.view)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px', background: active ? 'rgba(45,95,232,0.1)' : 'transparent', border: active ? '1px solid rgba(45,95,232,0.25)' : '1px solid transparent', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 13, fontWeight: active ? 600 : 400, color: active ? '#EDE6D6' : 'rgba(237,230,214,0.5)', textAlign: 'left', width: '100%', transition: 'all 0.15s' }}
                onMouseEnter={e => { if (!active) e.currentTarget.style.color = '#EDE6D6'; }}
                onMouseLeave={e => { if (!active) e.currentTarget.style.color = 'rgba(237,230,214,0.5)'; }}>
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </div>
        <div style={{ padding: '20px 28px 28px', borderTop: '1px solid rgba(255,255,255,0.07)' }}>
          <Link href="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '11px 16px', textDecoration: 'none', border: '1px solid rgba(255,255,255,0.08)', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, fontWeight: 500, color: 'rgba(237,230,214,0.5)', textAlign: 'left', transition: 'all 0.15s' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#EDE6D6'; e.currentTarget.style.borderColor = 'rgba(45,95,232,0.35)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = 'rgba(237,230,214,0.5)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }}>
            <ArrowLeftFromLine size={14} />
            Back to Arthouse
          </Link>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {isMobile && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#050505' }}>
            <button onClick={() => setSidebarOpen(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex', color: 'rgba(237,230,214,0.7)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </button>
            <img src="/assets/icons/WORDMARK.png" alt="Arthouse" style={{ height: 120, objectFit: 'contain' }} />
          </div>
        )}
        <div style={{ flex: 1, padding: isMobile ? '24px 20px 48px' : '40px 48px 64px', maxWidth: 1280, width: '100%', margin: '0 auto' }}>
          {selectedFilm ? (
            <FilmDetailView film={selectedFilm} onBack={() => setSelectedFilm(null)} onFilmUpdate={handleFilmUpdate} onFilmSaved={handleFilmSaved} onVisibilityChange={handleVisibilityChange} />
          ) : (
            <>
              {view === 'dashboard' && <DashboardView films={films} onNavigate={handleNavigate} onFilmSelect={handleFilmSelect} />}
              {view === 'films' && <FilmsView films={films} onUploadClick={() => handleNavigate('upload')} onFilmSelect={handleFilmSelect} />}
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
