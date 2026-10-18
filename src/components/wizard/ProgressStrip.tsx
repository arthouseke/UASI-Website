'use client';

import { Check, X, Film } from 'lucide-react';
import type { IngestState } from './useIngestStatus';
import type { WizardMode } from './useFilmDraft';
import EncodeProcessList from './EncodeProcessList';
import { creatorPhase } from './phases';
import { palette as p, alpha, token, radius } from '@/lib/tokens';
import { TEXT, ACCENT, MUTED } from './wizardStyles';

// Sticky progress strip shown on every wizard tab while a film is being
// ingested. Creator mode shows the simplified 4-phase language (UX spec §2);
// admin mode keeps the full technical detail (per-track %, exact failed stage).

function Bar({ pct, color = ACCENT }: { pct: number; color?: string }) {
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  return (
    <div style={{ height: 4, background: token.hairline, borderRadius: radius.pill, overflow: 'hidden', flex: 1 }}>
      <div style={{ width: '100%', height: '100%', background: color, transform: `scaleX(${v / 100})`, transformOrigin: 'left', transition: 'transform 0.25s ease' }} />
    </div>
  );
}

interface Props {
  title: string;
  uploading: boolean;   // true while the client is uploading the source file
  uploadPct: number;    // 0-100 client-side upload progress
  ingest: IngestState;
  mode?: WizardMode;
}

export default function ProgressStrip({ title, uploading, uploadPct, ingest, mode }: Props) {
  const status = ingest.status;
  const done = status === 'promoted' || status === 'done';
  const failed = !!status && (status.startsWith('failed') || status === 'rejected_budget');

  // Global = client upload (0-15%) then the server-computed total_pct (15-100%).
  const serverTotal = ingest.total_pct != null ? Number(ingest.total_pct) : 0;
  const globalPct = uploading
    ? Math.round(uploadPct * 0.15)
    : done ? 100
    : failed ? 0
    : Math.round(15 + serverTotal * 0.85);

  const creator = mode === 'creator';
  const phase = creatorPhase(status);
  const stageLabel = uploading
    ? `Uploading source… ${uploadPct}%`
    : done ? 'Ready to stream'
    : failed ? 'Processing failed'
    : creator
      ? phase.label
      : ingest.stage_label || (status ? 'Ingesting…' : 'Preparing…');

  const encode = ingest.stages?.encode;

  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 40, background: p.void, borderBottom: `1px solid ${token.hairline}`, padding: '12px 18px', marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 34, height: 34, borderRadius: '50%', background: failed ? alpha(ACCENT, 0.15) : done ? alpha(p.protest, 0.15) : alpha(MUTED, 0.15), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {failed ? <X size={15} color={ACCENT} /> : done ? <Check size={15} color={p.protest} /> : <Film size={15} color={MUTED} />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: TEXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <Bar pct={globalPct} color={failed ? ACCENT : done ? p.protest : ACCENT} />
            <span style={{ fontSize: 10, color: alpha(TEXT, 0.55), flexShrink: 0, width: 62, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {failed ? 'Failed' : done ? '100%' : `${globalPct}%`}
            </span>
          </div>
          <div style={{ marginTop: 5 }}>
            <div style={{ fontSize: 10, color: alpha(TEXT, 0.5), marginBottom: 4 }}>
              {failed ? 'Processing failed' : done ? 'Ready to stream' : `${stageLabel}`}
            </div>

            {/* Encoding phase: admin sees the concurrent encode processes as a
                readable list; creators see one combined number only. */}
            {encode && !done && !failed && !creator && <EncodeProcessList encode={encode} />}
          </div>
        </div>
      </div>
    </div>
  );
}


