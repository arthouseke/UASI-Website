'use client';

import { useParams } from 'next/navigation';
import SectionView from '@/components/admin/SectionView';

export default function SectionPage() {
  const params = useParams();
  return <SectionView section={(params?.section as string) || ''} />;
}
