'use client';

import { useRouter } from 'next/navigation';
import OverviewView from '@/components/studio/OverviewView';
import { studioHref } from '@/lib/studioNav';

export default function StudioOverviewPage() {
  const router = useRouter();
  return <OverviewView onNavigate={(view) => router.push(studioHref(view))} />;
}
