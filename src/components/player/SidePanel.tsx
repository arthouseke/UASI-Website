'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { font, palette, player as P, radius } from '@/lib/tokens';

/**
 * The player's right-hand panel frame.
 *
 * One component owns the whole contract so the details overlay and the chapter
 * list can never drift apart: flat Void surface, hairline edge, mono header, a
 * close button, the same enter/exit transition, Escape, and — critically — it
 * swallows its own pointer events. The player surface underneath toggles
 * playback on click, and `pointer-events` only affects hit-testing, not
 * propagation, so without the stopPropagation calls a click on a chapter row
 * would also play/pause the film.
 *
 * `overlay` chooses the layout: false = a real column that shrinks the video,
 * true = a drawer floating over the video (narrow screens).
 */

/** Must match the `pause-panel-out` duration in globals.css. */
export const SIDE_PANEL_EXIT_MS = 220;

type Phase = 'open' | 'closing' | 'closed';

interface Props {
  /** Accessible name for the region. */
  label: string;
  /** Mono header label. */
  title: string;
  /** Optional count/meta shown beside the title. */
  meta?: string | number;
  open: boolean;
  overlay?: boolean;
  /** Panel width in px when it is a column (and the cap when it overlays). */
  width: number;
  onClose: () => void;
  bodyStyle?: React.CSSProperties;
  children: React.ReactNode;
}

export default function SidePanel({
  label, title, meta, open, overlay = false, width, onClose, bodyStyle, children,
}: Props) {
  const [phase, setPhase] = useState<Phase>(open ? 'open' : 'closed');

  // Enter/exit is derived from the prop during render (React's sanctioned
  // pattern for state that follows a prop) rather than from an effect, so the
  // panel is never a frame late when it opens.
  if (open && phase !== 'open') setPhase('open');
  if (!open && phase === 'open') setPhase('closing');

  useEffect(() => {
    if (phase !== 'closing') return;
    const t = setTimeout(() => setPhase('closed'), SIDE_PANEL_EXIT_MS);
    return () => clearTimeout(t);
  }, [phase]);

  // Escape closes. The player has no Escape binding of its own, and this only
  // listens while the panel is actually open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (phase === 'closed') return null;

  return (
    <div
      role="region"
      aria-label={label}
      className="ah-side-panel"
      data-closing={phase === 'closing' ? 'true' : undefined}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      style={{
        position: overlay ? 'absolute' : 'relative',
        ...(overlay ? { top: 0, right: 0, bottom: 0, zIndex: 20 } : null),
        flex: '0 0 auto',
        width: overlay ? `min(${width}px, 86vw)` : width,
        maxWidth: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: P.panelBg,
        borderLeft: `1px solid ${P.panelEdge}`,
        overflow: 'hidden',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          padding: '12px 16px 11px', flex: '0 0 auto',
          borderBottom: `1px solid ${P.menuRule}`,
        }}
      >
        <div
          style={{
            display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0,
            fontFamily: font.mono, fontSize: 10, letterSpacing: '0.16em',
            textTransform: 'uppercase', color: palette.newsprint,
          }}
        >
          {title}
          {meta !== undefined && (
            <span style={{ color: palette.smoke, letterSpacing: '0.06em' }}>{meta}</span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${title.toLowerCase()}`}
          className="ah-ctl"
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 28, height: 28, padding: 0, flex: '0 0 auto',
            background: 'none', border: 'none',
            borderRadius: radius.md, cursor: 'pointer',
          }}
        >
          <X size={14} />
        </button>
      </div>

      <div
        style={{
          flex: '1 1 auto', minHeight: 0, overflowY: 'auto',
          ...bodyStyle,
        }}
      >
        {children}
      </div>
    </div>
  );
}
