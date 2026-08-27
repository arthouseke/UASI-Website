'use client';

import { useEffect, useRef, useState } from 'react';
import type { Database } from '@/lib/supabase/types';

type AssetRow = Database['public']['Tables']['film_assets']['Row'];

// Shared poller for /api/transcode/status. Polls every 3s until the job settles
// (done/failed). Single instance lives in FilmWizard and feeds the ProgressStrip,
// the Source processing panel and the Metadata step — no duplicate fetch loops.

export interface IngestJob {
  id?: number;
  status?: string;
  error?: string | null;
  preset?: string;
  stage?: string | null;
  stage_label?: string | null;
  stage_pct?: number | null;
  total_pct?: number | null;
}

export interface IngestState {
  job?: IngestJob | null;
  source?: AssetRow | null;
  rungs?: AssetRow[];
  masters?: AssetRow[];
  film?: {
    metadata?: Record<string, unknown>;
    resolution?: string | null;
    audio?: string | null;
    runtime?: number | null;
    video_url?: string | null;
    status?: string | null;
    title?: string | null;
  } | null;
}

export function useIngestStatus(filmId: number | null): IngestState & { polling: boolean } {
  const [state, setState] = useState<IngestState>({});
  const [polling, setPolling] = useState(false);
  const paused = useRef(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({});
    paused.current = false;
    if (filmId == null) {
      setPolling(false);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const supabase = (await import('@/lib/supabase/client')).createClient();
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(`/api/transcode/status?film_id=${filmId}`, {
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        });
        const json = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setState(json);
          const status = json.job?.status;
          // Stop polling when the job reaches a terminal state or waits for manual action
          if (status === 'done' || status === 'promoted' || status === 'failed' || status?.startsWith('failed_') || status === 'rejected_budget' || status === 'pending_manual_review') {
            paused.current = true;
            setPolling(false);
            return;
          }
        }
      } catch { /* keep polling */ }
      if (!cancelled && !paused.current) timer = setTimeout(tick, 3000);
    };
    setPolling(true);
    tick();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [filmId]);

  return { ...state, polling };
}