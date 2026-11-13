'use client';

import AnalyticsView from '@/components/studio/AnalyticsView';

// Analytics takes no callbacks — it is a reader, not a router of actions.
export default function StudioAnalyticsPage() {
  return <AnalyticsView />;
}
