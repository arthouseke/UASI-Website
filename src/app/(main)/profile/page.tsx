'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bookmark, Clock, Film, LogOut, Play, Settings } from 'lucide-react';
import { token as t, font as f, palette as p, alpha as a, radius } from '@/lib/tokens';
import { createClient } from '@/lib/supabase/client';
import ProfileAccountModal, { type AccountTab } from '@/components/profile/ProfileAccountModal';
import type { ProfileBundle, ProfileFilm } from '@/lib/profile';

const subscribeNoop = () => () => {};

function parseAccountTab(value: string | null): AccountTab | null {
  return value === 'profile' || value === 'notifications' || value === 'plan' || value === 'security' ? value : null;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function minutesLabel(runtime: number | null): string {
  if (!runtime || runtime <= 0) return '';
  const h = Math.floor(runtime / 60);
  const m = runtime % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function PosterCard({ film, progress, href, meta }: { film: ProfileFilm; progress?: number; href: string; meta?: string }) {
  return (
    <Link href={href} style={{ display: 'block', textDecoration: 'none', color: t.text, minWidth: 0 }}>
      <div style={{ position: 'relative', aspectRatio: '2 / 3', borderRadius: radius.md, overflow: 'hidden', background: t.surface, border: `1px solid ${a(t.text, 0.08)}` }}>
        {film.poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={film.poster} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: t.muted }}><Film size={22} /></div>
        )}
        {typeof progress === 'number' && (
          <>
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(5,5,5,0.78) 0%, rgba(5,5,5,0) 42%)' }} />
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, background: a(p.newsprint, 0.18) }}>
              <div style={{ width: `${Math.min(progress, 100)}%`, height: '100%', background: p.protest }} />
            </div>
            <div style={{ position: 'absolute', left: 10, bottom: 10, display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: f.mono, fontSize: 10, color: t.text }}>
              <Play size={10} fill={t.text} /> {Math.round(progress)}%
            </div>
          </>
        )}
      </div>
      <div style={{ marginTop: 9 }}>
        <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{film.title}</div>
        <div style={{ fontFamily: f.mono, fontSize: 10, color: t.muted, marginTop: 3 }}>
          {meta || [film.year, minutesLabel(film.runtime)].filter(Boolean).join(' · ')}
        </div>
      </div>
    </Link>
  );
}

function Rail({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(176px, 210px)', gap: 16, overflowX: 'auto', paddingBottom: 8, scrollSnapType: 'x proximity' }}>
      {children}
    </div>
  );
}

const PROFILE_CSS = `
  .ah-prof { --ah-prof-pad: 20px; }
  .ah-prof-page { padding: 32px var(--ah-prof-pad) 90px; }
  .ah-prof-top { gap: 18px; }
  .ah-prof-avatar { width: 76px; height: 76px; }
  .ah-prof-initial { font-size: 26px; }
  .ah-prof-stats { grid-template-columns: repeat(2, 1fr); }
  .ah-prof-stat { padding: 18px 12px 18px 0; }
  .ah-prof-stat:not(:first-child) { padding-left: 14px; }
  .ah-prof-stat-val { font-size: 22px; }
  .ah-prof-h2 { font-size: 22px; }
  @media (min-width: 768px) {
    .ah-prof { --ah-prof-pad: 32px; }
    .ah-prof-page { padding-top: 52px; }
    .ah-prof-top { gap: 28px; }
    .ah-prof-avatar { width: 112px; height: 112px; }
    .ah-prof-initial { font-size: 36px; }
    .ah-prof-stats { grid-template-columns: repeat(4, 1fr); }
    .ah-prof-stat { padding: 22px 20px 22px 0; }
    .ah-prof-stat:not(:first-child) { padding-left: 22px; }
    .ah-prof-stat-val { font-size: 28px; }
    .ah-prof-h2 { font-size: 28px; }
  }
  @media (min-width: 1024px) {
    .ah-prof { --ah-prof-pad: 56px; }
  }
`;

export default function ProfilePage() {
  const router = useRouter();
  const [data, setData] = useState<ProfileBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const [deepLinkDismissed, setDeepLinkDismissed] = useState(false);
  const search = useSyncExternalStore(subscribeNoop, () => window.location.search, () => '');
  const deepLinkTab = parseAccountTab(new URLSearchParams(search).get('account'));
  const showAccount = accountOpen || (deepLinkTab !== null && !deepLinkDismissed);
  const initialAccountTab: AccountTab = deepLinkTab !== null && !deepLinkDismissed ? deepLinkTab : 'profile';

  const load = async () => {
    try {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      if (res.status === 401) { router.replace('/login'); return; }
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.error || 'Could not load your profile.'); return; }
      setData(j);
    } catch {
      setError('Could not load your profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      if (cancelled) return;
      if (res.status === 401) { router.replace('/login'); return; }
      const j = await res.json().catch(() => ({}));
      if (cancelled) return;
      if (!res.ok) { setError(j.error || 'Could not load your profile.'); setLoading(false); return; }
      setData(j);
      setLoading(false);
    })().catch(() => {
      if (!cancelled) { setError('Could not load your profile.'); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [router]);

  const signOut = async () => {
    await createClient().auth.signOut();
    router.push('/');
  };

  const firstName = (data?.profile.display_name || data?.email.split('@')[0] || '').split(' ')[0];
  const initial = (data?.profile.display_name || data?.email || '?').charAt(0).toUpperCase();
  const memberYear = data?.profile.created_at ? new Date(data.profile.created_at).getFullYear() : null;
  const planLabel = data?.subscription && data.subscription.status === 'active'
    ? data.subscription.plan.charAt(0).toUpperCase() + data.subscription.plan.slice(1)
    : 'Member';

  if (loading) {
    return (
      <div className="ah-prof" style={{ padding: '48px var(--ah-prof-pad) 80px' }}>
        <style>{PROFILE_CSS}</style>
        <div style={{ maxWidth: 1400, margin: '0 auto' }}>
          <div style={{ width: 220, height: 12, background: a(p.newsprint, 0.06), borderRadius: radius.pill }} />
          <div style={{ width: '60%', height: 52, background: a(p.newsprint, 0.05), borderRadius: radius.md, marginTop: 18 }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginTop: 40 }}>
            {[0, 1, 2, 3].map((i) => <div key={i} style={{ height: 72, background: a(p.newsprint, 0.04), borderRadius: radius.md }} />)}
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="ah-prof" style={{ padding: '64px var(--ah-prof-pad)' }}>
        <style>{PROFILE_CSS}</style>
        <div role="alert" style={{ maxWidth: 560, color: t.text, fontSize: 13 }}>
          {error || 'Your profile is unavailable.'}
        </div>
      </div>
    );
  }

  return (
    <div className="ah-prof ah-prof-page">
      <style>{PROFILE_CSS}</style>
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 24, flexWrap: 'wrap' }}>
          <div className="ah-prof-top" style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
            <div className="ah-prof-avatar" style={{ borderRadius: '50%', overflow: 'hidden', background: a(p.protest, 0.14), border: `1px solid ${a(p.newsprint, 0.16)}`, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {data.profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={data.profile.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span className="ah-prof-initial" style={{ fontFamily: f.mono, fontWeight: 700, color: t.text }}>{initial}</span>
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 9, letterSpacing: '0.18em', textTransform: 'uppercase', color: t.accent, fontWeight: 600 }}>
                {greeting()}
              </div>
              <h1 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 'clamp(32px, 4.6vw, 58px)', lineHeight: 1.02, letterSpacing: '-0.02em', margin: '8px 0 0' }}>
                {firstName || 'Your profile'}
              </h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10, fontFamily: f.mono, fontSize: 10, color: t.muted }}>
                <span style={{ color: t.text }}>{planLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{data.email}</span>
                {memberYear && <><span aria-hidden="true">·</span><span>Since {memberYear}</span></>}
                {data.profile.is_creator && <><span aria-hidden="true">·</span><Link href="/studio" style={{ color: t.text, textDecoration: 'underline', minHeight: 24, display: 'inline-flex', alignItems: 'center' }}>Switch to Studio</Link></>}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => { setDeepLinkDismissed(true); setAccountOpen(true); }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 40, padding: '0 16px', background: 'transparent', color: t.text, border: `1px solid ${a(p.newsprint, 0.24)}`, borderRadius: radius.md, fontFamily: f.body, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              <Settings size={13} /> Edit account
            </button>
            <button
              onClick={signOut}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 40, padding: '0 12px', background: 'transparent', color: t.muted, border: 'none', borderRadius: radius.md, fontFamily: f.body, fontSize: 12, cursor: 'pointer' }}
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </header>

        <section aria-label="Your viewing statistics" className="ah-prof-stats" style={{ display: 'grid', gap: 0, marginTop: 38, borderTop: `1px solid ${a(t.text, 0.1)}`, borderBottom: `1px solid ${a(t.text, 0.1)}` }}>
          {[
            { label: 'Films started', value: data.stats.started },
            { label: 'Completed', value: data.stats.completed },
            { label: 'In my list', value: data.stats.list },
            { label: 'Hours watched', value: data.stats.hours },
          ].map((stat, index) => (
            <div key={stat.label} className="ah-prof-stat" style={{ borderLeft: index === 0 ? 'none' : `1px solid ${a(t.text, 0.08)}` }}>
              <div className="ah-prof-stat-val" style={{ fontFamily: f.mono, lineHeight: 1 }}>{stat.value}</div>
              <div style={{ fontFamily: f.display, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: t.muted, marginTop: 7, maxWidth: 90 }}>{stat.label}</div>
            </div>
          ))}
        </section>

        <section style={{ marginTop: 46 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.accent, fontWeight: 600 }}>Pick up where you left off</div>
              <h2 className="ah-prof-h2" style={{ fontFamily: f.display, fontWeight: 800, margin: '6px 0 0' }}>Continue watching</h2>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: f.mono, fontSize: 10, color: t.muted }}><Clock size={11} /> {data.continueWatching.length} in progress</span>
          </div>
          {data.continueWatching.length > 0 ? (
            <Rail>
              {data.continueWatching.map((film) => (
                <div key={film.id} style={{ scrollSnapAlign: 'start' }}>
                  <PosterCard film={film} progress={film.progress} href={`/watch/${film.id}`} meta={film.progress ? `${Math.round(film.progress)}% watched` : undefined} />
                </div>
              ))}
            </Rail>
          ) : (
            <div style={{ border: `1px solid ${a(t.text, 0.1)}`, borderRadius: radius.md, padding: '22px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Start a film. It will wait for you here.</div>
              </div>
              <Link href="/browse" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 14px', border: `1px solid ${a(p.newsprint, 0.24)}`, borderRadius: radius.md, color: t.text, textDecoration: 'none', fontSize: 12, fontWeight: 600 }}>
                Browse films <ArrowRight size={13} />
              </Link>
            </div>
          )}
        </section>

        <section style={{ marginTop: 48 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.accent, fontWeight: 600 }}>Saved for later</div>
              <h2 className="ah-prof-h2" style={{ fontFamily: f.display, fontWeight: 800, margin: '6px 0 0' }}>My list</h2>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: f.mono, fontSize: 10, color: t.muted }}><Bookmark size={11} /> {data.stats.list} saved</span>
          </div>
          {data.myList.length > 0 ? (
            <Rail>
              {data.myList.map((film) => (
                <div key={film.id} style={{ scrollSnapAlign: 'start' }}>
                  <PosterCard film={film} href={`/film/${film.id}`} />
                </div>
              ))}
            </Rail>
          ) : (
            <div style={{ border: `1px solid ${a(t.text, 0.1)}`, borderRadius: radius.md, padding: '22px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Save a film from its page and it will show up here.</div>
              </div>
              <Link href="/browse" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 14px', border: `1px solid ${a(p.newsprint, 0.24)}`, borderRadius: radius.md, color: t.text, textDecoration: 'none', fontSize: 12, fontWeight: 600 }}>
                Find something <ArrowRight size={13} />
              </Link>
            </div>
          )}
        </section>
      </div>

      {showAccount && (
        <ProfileAccountModal
          key={showAccount ? initialAccountTab : 'closed'}
          open={showAccount}
          data={data}
          initialTab={initialAccountTab}
          onClose={() => { setAccountOpen(false); setDeepLinkDismissed(true); }}
          onSaved={load}
        />
      )}
    </div>
  );
}
