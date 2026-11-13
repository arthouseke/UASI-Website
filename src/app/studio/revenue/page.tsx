'use client';

import { useRouter } from 'next/navigation';
import RevenueView from '@/components/studio/RevenueView';

export default function StudioRevenuePage() {
  const router = useRouter();
  return <RevenueView onUpload={() => router.push('/studio/films/new')} />;
}
