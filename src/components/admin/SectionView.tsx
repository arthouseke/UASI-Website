'use client';

import { useEffect, useState } from 'react';
import { getAllFilms } from '@/lib/films';
import type { Film as FilmType } from '@/lib/allFilms';
import {
  HeroTab,
  HomepageTab,
  CollectionsTab,
  FilmsTab,
  UploadFilmTab,
  FirstDraftTab,
  SubmissionsTab,
  CreatorsTab,
} from '@/components/admin/cms';
import OverviewView from '@/components/admin/OverviewView';
import PayoutsView from '@/components/admin/PayoutsView';
import PeopleView from '@/components/admin/PeopleView';

// The Films page folds upload into the catalog (admin IA spec §Content/films):
// "Upload is a primary action here, not its own permission or nav item."
function FilmsSection({ films }: { films: FilmType[] }) {
  const [uploading, setUploading] = useState(false);
  if (uploading) {
    return (
      <div>
        <button onClick={() => setUploading(false)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0, marginBottom: 20 }}>
          ← Back to Films
        </button>
        <UploadFilmTab films={films} />
      </div>
    );
  }
  return <FilmsTab onUpload={() => setUploading(true)} />;
}

export default function SectionView({ section }: { section: string }) {
  const [films, setFilms] = useState<FilmType[]>([]);
  useEffect(() => {
    getAllFilms().then(setFilms);
  }, []);

  switch (section) {
    case 'overview':
      return <OverviewView />;
    case 'hero':
      return <HeroTab films={films} />;
    case 'homepage':
      return <HomepageTab films={films} />;
    case 'collections':
      return <CollectionsTab films={films} />;
    case 'films':
      return <FilmsSection films={films} />;
    case 'people':
      return <PeopleView />;
    case 'first-draft':
      return <FirstDraftTab />;
    case 'submissions':
      return <SubmissionsTab />;
    case 'creators':
      return <CreatorsTab />;
    case 'payouts':
      return <PayoutsView />;
    default:
      return null;
  }
}
