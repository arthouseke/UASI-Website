'use client';

import { Check, X, Film } from 'lucide-react';
import type { IngestState } from './useIngestStatus';

// Sticky progress strip shown on every wizard tab while a film is being
// ingested: film name + status pill, a global bar and a per-stage bar.

function Bar({ pct, color = '#E8362F' }: { pct: number; color?: string }) {
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  return (
    <div style={{ height: 4, background: 'rgba(255,255,255,0.07)', borderRadius: 999, overflow: 'hidden', flex: 1 }}>
      <div style={{ width: `${v}%`, height: '100%', background: color, transition: 'width 0.25s ease' }} />
    </div>
  );
}

interface Props {
  title: string;
  uploading: boolean;   // true while the client is uploading the source file
  uploadPct: number;    // 0-100 client-side upload progress
  ingest: IngestState;
}

export default function ProgressStrip({ title, uploading, uploadPct, ingest }: Props) {
  const job = ingest.job;
  const status = job?.status;
  const done = status === 'done';
  const failed = status === 'failed';

  // Global = client upload (~0-15%) then worker total_pct (15-100%).
  const globalPct = uploading
    ? Math.round(uploadPct * 0.15)
    : done ? 100
    : failed ? 0
    : job?.total_pct != null ? Math.round(0.15 + Number(job.total_pct) * 0.85)
    : 0;

  const stageLabel = uploading
    ? `Uploading source… ${uploadPct}%`
    : done ? 'Ready to stream'
    : failed ? 'Processing failed'
    : job?.stage_label || (job?.status ? 'Ingesting…' : 'Preparing…');
  const stagePct = uploading ? uploadPct : job?.stage_pct != null ? Number(job.stage_pct) : 0;

  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 40, background: '#101010', borderBottom: '1px solid rgba(255,255,255,0.07)', padding: '12px 18px', marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 34, height: 34, borderRadius: '50%', background: failed ? 'rgba(45,95,232,0.15)' : done ? 'rgba(45,95,232,0.15)' : 'rgba(155,160,172,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {failed ? <X size={15} color="#2D5FE8" /> : done ? <Check size={15} color="#2D5FE8" /> : <Film size={15} color="#9BA0AC" />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#EDE6D6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <Bar pct={globalPct} color={failed ? '#2D5FE8' : done ? '#2D5FE8' : '#9BA0AC'} />
            <span style={{ fontSize: 10, color: 'rgba(237,230,214,0.55)', flexShrink: 0, width: 62, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {failed ? 'Failed' : done ? '100%' : `${globalPct}%`}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 5 }}>
            <Bar pct={stagePct} color={failed ? '#2D5FE8' : done ? '#2D5FE8' : 'rgba(45,95,232,0.8)'} />
            <span style={{ fontSize: 10, color: 'rgba(237,230,214,0.45)', flexShrink: 0, maxWidth: 380, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {failed ? status === 'failed' ? 'Failed' : '' : done ? 'Done' : `${Math.round(stagePct)}% · ${stageLabel}`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}