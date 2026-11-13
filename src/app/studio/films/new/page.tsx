'use client';

import { useRouter } from 'next/navigation';
import FilmWizard from '@/components/wizard/FilmWizard';

// A brand-new film. Upload lives under Films rather than in the rail (Admin
// does the same), so finishing returns to the list the creator came from.
export default function NewFilmPage() {
  const router = useRouter();
  const done = () => {
    router.push('/studio/films');
    router.refresh();
  };
  return <FilmWizard mode="creator" onPublished={done} onExit={done} />;
}
