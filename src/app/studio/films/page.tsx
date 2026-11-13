'use client';

import { useRouter } from 'next/navigation';
import FilmsView from '@/components/studio/FilmsView';

export default function StudioFilmsPage() {
  const router = useRouter();
  return (
    <FilmsView
      onUpload={() => router.push('/studio/films/new')}
      onResume={(id) => router.push(`/studio/films/${id}/edit`)}
    />
  );
}
