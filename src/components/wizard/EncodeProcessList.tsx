'use client';

import type { EncodeStage } from './useIngestStatus';
import { palette as p, control, alpha } from '@/lib/tokens';
import { TEXT, ACCENT, MUTED } from './wizardStyles';

// Concurrent-encode process list. Replaces the three stacked sub-bars with a
// readable list: each concurrent process gets a row, a live percentage while
// running, and "Completed" once it finishes — so a viewer can see WHY the
// global bar is (or isn't) moving.
//
// encoding row values:
//   complete -> "Completed" (Newsprint)
//   running  -> NN%          (Riso)
//   pending  -> "Waiting"    (Smoke)
//   failed   -> "Failed"     (Riso)

interface EncodeStageList {
  encode?: {
    standard?: EncodeStage;
    hq?: EncodeStage;
    audio?: EncodeStage;
  };
}

function Row({ label, stage }: { label: string; stage?: EncodeStage }) {
  const s = stage?.status || 'pending';
  const pct = stage?.pct ?? (s === 'complete' ? 100 : 0);

  let value: React.ReactNode;
  let color = alpha(MUTED, 0.55);
  if (s === 'complete') { value = 'Completed'; color = TEXT; }
  else if (s === 'running') { value = `${Math.round(pct)}%`; color = ACCENT; }
  else if (s === 'failed') { value = 'Failed'; color = ACCENT; }
  else { value = 'Waiting'; }

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 2px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      <span style={{ fontSize: 11, color: alpha(TEXT, 0.7), fontFamily: "'Hanken Grotesk', sans-serif" }}>{label}</span>
      <span style={{ fontSize: 10, color, fontFamily: "'IBM Plex Mono', monospace", fontVariantNumeric: 'tabular-nums', letterSpacing: '0.04em' }}>{value}</span>
    </div>
  );
}

export default function EncodeProcessList({ encode }: EncodeStageList) {
  const stages = [
    { label: 'Standard', stage: encode?.standard },
    { label: 'HQ', stage: encode?.hq },
    { label: 'Audio', stage: encode?.audio },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {stages.map(({ label, stage }) => <Row key={label} label={label} stage={stage} />)}
    </div>
  );
}
