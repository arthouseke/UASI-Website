'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import FilmWizard from '@/components/wizard/FilmWizard';

// Reopening a film (a draft, a rejected submission, or a live one) through the
// same wizard. The route is nested under Films so the rail keeps reading
// "Films" while the header says "Edit film".
export default function EditFilmPage() {
  const router = useRouter();
  const params = useParams();
  const raw = params?.id;
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  const valid = Number.isFinite(id) && id > 0;

  useEffect(() => {
    if (!valid) router.replace('/studio/films');
  }, [valid, router]);

  if (!valid) return null;

  const done = () => {
    router.push('/studio/films');
    router.refresh();
  };
  return <FilmWizard mode="creator" filmId={id} onPublished={done} onExit={done} />;
}
