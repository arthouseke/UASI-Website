'use client';

import { useEffect, useRef, useState } from 'react';
import type { Database } from '@/lib/supabase/types';

type AssetRow = Database['public']['Tables']['film_assets']['Row'];

// Shared poller for /api/transcode/status. Consumes the Phase-1 contract
// directly: the server computes is_terminal, so there is no client-side list of
// terminal states to drift out of sync with the backend. Polls every 3s and
// stops the moment is_terminal is true.

export interface EncodeStage {
  status: 'pending' | 'running' | 'complete' | 'failed';
  pct: number;
}

export interface IngestJob {
  id?: number;
  status?: string;
  total_pct?: number | null;
  stage_label?: string | null;
  is_terminal?: boolean;
  stages?: {
    probe?: { status: string };
    encode?: {
      status: string;
      standard?: EncodeStage;
      hq?: EncodeStage;
      audio?: EncodeStage;
    };
    package?: { status: string };
    promote?: { status: string };
  };
  preset?: {
    requested?: string;
    selected?: string | null;
    downgraded?: boolean;
    suggested?: string | null;
  } | null;
  error?: string | null;
}

export interface IngestState {
  job_id?: number | null;
  status?: string | null;
  total_pct?: number | null;
  stage_label?: string | null;
  is_terminal?: boolean;
  stages?: IngestJob['stages'];
  preset?: IngestJob['preset'];
  error?: string | null;
  source?: AssetRow | null;
  rungs?: AssetRow[];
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
          // Server-computed terminal flag is the ONLY stop condition (§1).
          if (json.is_terminal) {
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