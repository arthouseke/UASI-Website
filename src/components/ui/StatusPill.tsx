import { font, token } from '@/lib/tokens';

export type PhaseGlyph = 'live' | 'processing' | 'needs_attention' | 'review' | 'draft';

const LABELS: Record<PhaseGlyph, string> = {
  live: 'Live',
  processing: 'Processing',
  needs_attention: 'Needs attention',
  review: 'In review',
  draft: 'Draft',
};

/**
 * Status pill — Protest Blue is reserved for Live/confirmed and ONLY that.
 * Processing and Needs attention are label + glyph (◐), never a new semantic
 * color (DESIGN.md §9: status = Blue + mono, never green/red).
 *
 * On raised cards the label is Newsprint/Smoke; the Blue lives in the dot only.
 */
export function StatusPill({ phase, label }: { phase: PhaseGlyph; label?: string }) {
  const isLive = phase === 'live';
  const glyph = isLive ? '●' : phase === 'processing' || phase === 'needs_attention' ? '◐' : '○';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 7,
      fontFamily: font.mono, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase',
      color: isLive ? token.text : token.muted, fontWeight: 500,
    }}>
      <span aria-hidden style={{ fontSize: 9, lineHeight: 1, color: isLive ? token.apparatus : token.muted }}>{glyph}</span>
      {label || LABELS[phase]}
    </span>
  );
}

export default StatusPill;
