'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { getAdminFilmList, invalidateAdminFilms, type AdminFilmRow } from '@/lib/adminFilms';
import { token, font, control, radius, alpha } from '@/lib/tokens';

const FilmsTab = dynamic(() => import('./FilmsTab'), { loading: () => <SectionSkeleton /> });
const UploadFilmTab = dynamic(() => import('./UploadFilmTab'));
const HomepageEditor = dynamic(() => import('./HomepageEditor'), { loading: () => <SectionSkeleton /> });
const DiscoverEditor = dynamic(() => import('./discover/DiscoverEditor'), { loading: () => <SectionSkeleton /> });
const CollectionsEditor = dynamic(() => import('./CollectionsEditor'), { loading: () => <SectionSkeleton /> });
const FirstDraftTab = dynamic(() => import('./FirstDraftTab'), { loading: () => <SectionSkeleton /> });
const SubmissionsTab = dynamic(() => import('./SubmissionsTab'), { loading: () => <SectionSkeleton /> });
const CreatorsTab = dynamic(() => import('./CreatorsTab'), { loading: () => <SectionSkeleton /> });
const AdminNotifications = dynamic(() => import('./AdminNotifications'));
const OverviewView = dynamic(() => import('./OverviewView'), { loading: () => <SectionSkeleton /> });
const AdminAnalyticsView = dynamic(() => import('./AdminAnalyticsView'), { loading: () => <SectionSkeleton /> });
const PayoutsView = dynamic(() => import('./PayoutsView'), { loading: () => <SectionSkeleton /> });
const PeopleView = dynamic(() => import('./PeopleView'), { loading: () => <SectionSkeleton /> });

const FILM_SECTIONS = new Set(['homepage', 'discover', 'collections', 'films', 'first-draft']);

function SectionSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading section" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ height: 26, width: 220, background: token.surface, borderRadius: radius.md }} />
      {[0, 1, 2, 3, 4].map(i => (
        <div key={i} style={{ height: 52, background: token.surface, borderRadius: radius.md, opacity: 1 - i * 0.14 }} />
      ))}
    </div>
  );
}

function FilmLoadError({ message }: { message: string }) {
  return (
    <div role="alert" style={{ padding: '12px 16px', border: `1px solid ${alpha(control.danger, 0.5)}`, background: 'transparent', color: control.danger, fontSize: 13, borderRadius: radius.md, fontFamily: font.body }}>
      Could not load the film list: {message}
    </div>
  );
}

function FilmsSection({ films, onChanged }: { films: AdminFilmRow[]; onChanged: () => void }) {
  const [uploading, setUploading] = useState(false);
  if (uploading) {
    return (
      <div>
        <button onClick={() => setUploading(false)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, padding: '4px 0', marginBottom: 20, minHeight: 24 }}>
          ← Back to Films
        </button>
        <UploadFilmTab films={films} />
      </div>
    );
  }
  return <FilmsTab films={films} onUpload={() => setUploading(true)} onChanged={onChanged} />;
}

export default function SectionView({ section }: { section: string }) {
  const needsFilms = FILM_SECTIONS.has(section);
  const [films, setFilms] = useState<AdminFilmRow[] | null>(null);
  const [error, setError] = useState('');

  const refreshFilms = useCallback(() => {
    invalidateAdminFilms();
    getAdminFilmList()
      .then(rows => { setFilms(rows); setError(''); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Unknown error'));
  }, []);

  useEffect(() => {
    if (!needsFilms) return;
    let cancelled = false;
    getAdminFilmList()
      .then(rows => { if (!cancelled) setFilms(rows); })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Unknown error'); });
    return () => { cancelled = true; };
  }, [needsFilms, section]);

  const withFilms = (render: (rows: AdminFilmRow[]) => ReactNode) => {
    if (error) return <FilmLoadError message={error} />;
    if (!films) return <SectionSkeleton />;
    return render(films);
  };

  switch (section) {
    case 'overview':
      return <><AdminNotifications /><OverviewView /></>;
    case 'analytics':
      return <AdminAnalyticsView />;
    case 'homepage':
      return <><AdminNotifications />{withFilms(rows => <HomepageEditor films={rows} />)}</>;
    case 'discover':
      return <><AdminNotifications />{withFilms(rows => <DiscoverEditor films={rows} />)}</>;
    case 'collections':
      return <><AdminNotifications />{withFilms(rows => <CollectionsEditor films={rows} />)}</>;
    case 'films':
      return <><AdminNotifications />{withFilms(rows => <FilmsSection films={rows} onChanged={refreshFilms} />)}</>;
    case 'first-draft':
      return <><AdminNotifications />{withFilms(rows => <FirstDraftTab films={rows} />)}</>;
    case 'people':
      return <><AdminNotifications /><PeopleView /></>;
    case 'payouts':
      return <><AdminNotifications /><PayoutsView /></>;
    case 'submissions':
      return <><AdminNotifications /><SubmissionsTab /></>;
    case 'creators':
      return <><AdminNotifications /><CreatorsTab /></>;
    default:
      return null;
  }
}
