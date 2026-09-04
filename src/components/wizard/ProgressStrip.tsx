'use client';

import { Check, X, Film } from 'lucide-react';
import type { IngestState } from './useIngestStatus';
import EncodeProcessList from './EncodeProcessList';

// Sticky progress strip shown on every wizard tab while a film is being
// ingested. Renders the server-computed total_pct/stage_label directly (Phase 1
// §3) and, during encoding, the concurrent encode processes as a readable list.

function Bar({ pct, color = '#E8362F' }: { pct: number; color?: string }) {
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  return (
    <div style={{ height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden', flex: 1 }}>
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
  const status = ingest.status;
  const done = status === 'promoted' || status === 'done';
  const failed = !!status && (status.startsWith('failed') || status === 'rejected_budget');

  // Global = client upload (0-15%) then the server-computed total_pct (15-100%).
  // No client-side derivation of the worker number — render what the API says.
  const serverTotal = ingest.total_pct != null ? Number(ingest.total_pct) : 0;
  const globalPct = uploading
    ? Math.round(uploadPct * 0.15)
    : done ? 100
    : failed ? 0
    : Math.round(15 + serverTotal * 0.85);

  const stageLabel = uploading
    ? `Uploading source… ${uploadPct}%`
    : done ? 'Ready to stream'
    : failed ? 'Processing failed'
    : ingest.stage_label || (status ? 'Ingesting…' : 'Preparing…');

  const encode = ingest.stages?.encode;

  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 40, background: '#101010', borderBottom: '1px solid rgba(255,255,255,0.08)', padding: '12px 18px', marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 34, height: 34, borderRadius: '50%', background: failed ? 'rgba(232,54,47,0.15)' : done ? 'rgba(45,95,232,0.15)' : 'rgba(155,160,172,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {failed ? <X size={15} color="#E8362F" /> : done ? <Check size={15} color="#2D5FE8" /> : <Film size={15} color="#9BA0AC" />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#EDE6D6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <Bar pct={globalPct} color={failed ? '#E8362F' : done ? '#2D5FE8' : '#E8362F'} />
            <span style={{ fontSize: 10, color: 'rgba(237,230,214,0.55)', flexShrink: 0, width: 62, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {failed ? 'Failed' : done ? '100%' : `${globalPct}%`}
            </span>
          </div>
          <div style={{ marginTop: 5 }}>
            <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.5)', marginBottom: 4 }}>
              {failed ? 'Processing failed' : done ? 'Ready to stream' : `${stageLabel}`}
            </div>

            {/* Encoding phase: the concurrent encode processes as a readable list */}
            {encode && !done && !failed && <EncodeProcessList encode={encode} />}
          </div>
        </div>
      </div>
    </div>
  );
}