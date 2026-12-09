// Creator-facing progress language (UX spec §2). Collapses the real
// 6-stage/many-status pipeline into four phases for the creator audience,
// and maps failure states to plain language. Admin mode keeps the full
// technical detail (EncodeProcessList per-track %, exact failed stage).

export type CreatorPhase =
  | 'uploading' | 'processing' | 'finalizing' | 'ready'
  | 'failed' | 'review' | 'retrying' | 'idle';

export interface CreatorPhaseInfo {
  key: CreatorPhase;
  label: string;
  /** Terminal in a way a creator cares about (done, failed, or awaiting a human). */
  terminal: boolean;
}

export function creatorPhase(status?: string | null): CreatorPhaseInfo {
  if (!status) return { key: 'idle', label: 'Uploading', terminal: false };
  if (status === 'queued' || status === 'probing') return { key: 'uploading', label: 'Uploading', terminal: false };
  if (status === 'queued_for_encode' || status === 'encoding' || status === 'packaging') return { key: 'processing', label: 'Processing', terminal: false };
  if (status === 'promoting' || status === 'queued_for_promotion') return { key: 'finalizing', label: 'Finalizing', terminal: false };
  if (status === 'promoted' || status === 'done') return { key: 'ready', label: 'Ready', terminal: true };
  if (status === 'pending_manual_review') return { key: 'review', label: 'Under review. The file needs approval before it can continue', terminal: true };
  if (status === 'failed_promotion') return { key: 'retrying', label: 'Almost ready, retrying', terminal: false };
  if (status.startsWith('failed') || status === 'rejected_budget' || status === 'failed_budget_overshoot') return { key: 'failed', label: 'Processing failed', terminal: true };
  return { key: 'processing', label: 'Processing', terminal: false };
}

/** The four creator-facing phases, in order, for a compact step indicator. */
export const CREATOR_PHASES: { key: CreatorPhase; label: string }[] = [
  { key: 'uploading', label: 'Uploading' },
  { key: 'processing', label: 'Processing' },
  { key: 'finalizing', label: 'Finalizing' },
  { key: 'ready', label: 'Ready' },
];