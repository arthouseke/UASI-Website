'use client';

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { alpha, font, radius, token } from '@/lib/tokens';

/**
 * The finite rail.
 *
 * A discovery page should not be an endless sideways feed, so every rail here
 * has a bounded set and a real way to see all of it: `See all N` opens the same
 * cards as a wrapped grid **in place**. No `View all →` that dumps the member
 * into a generic search grid — the old Discover did that from all five rows, and
 * four of those links promised filters that search cannot express.
 *
 * Two accessibility debts are paid here rather than in each caller:
 *  - the scroller is focusable and scrolls from the keyboard, so a card past the
 *    fold is reachable without a shift-wheel (the old rail hid the scrollbar and
 *    offered no keyboard path at all);
 *  - `aria-expanded` / `aria-controls` describe the toggle truthfully, and the
 *    expanded container keeps the same id the button points at.
 */
export default function Rail<T>({
  id,
  label,
  items,
  limit,
  itemKind = 'poster',
  renderItem,
}: {
  /** Unique, stable id stem — also the id of the container the toggle controls. */
  id: string;
  /** Accessible name for the scroller, e.g. "New Arrivals". */
  label: string;
  items: T[];
  /** Cards shown before the wall is opened. */
  limit: number;
  /** Rail card width class — posters 140/160, essays 260/300. */
  itemKind?: 'poster' | 'essay';
  renderItem: (item: T, mode: 'rail' | 'wall') => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const panelId = `${id}-panel`;
  const showToggle = items.length > limit;
  const itemClass = itemKind === 'essay' ? 'ah-rail-item ah-rail-item-essay' : 'ah-rail-item';

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    const step = (first?.offsetWidth ?? 160) + 14;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      el.scrollBy({ left: step, behavior: 'smooth' });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      el.scrollBy({ left: -step, behavior: 'smooth' });
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      el.scrollBy({ left: step * 3, behavior: 'smooth' });
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      el.scrollBy({ left: -step * 3, behavior: 'smooth' });
    } else if (e.key === 'End') {
      e.preventDefault();
      el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
    } else if (e.key === 'Home') {
      e.preventDefault();
      el.scrollTo({ left: 0, behavior: 'smooth' });
    }
  };

  return (
    <div>
      <style>{`
        .ah-rail-wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 12px; }
        .ah-rail-item { flex-shrink: 0; width: 140px; }
        .ah-rail-item-essay { width: 260px; }
        @media (min-width: 768px) {
          .ah-rail-wall { grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 16px; }
          .ah-rail-item { width: 160px; }
          .ah-rail-item-essay { width: 300px; }
        }
      `}</style>
      {expanded ? (
        <div
          id={panelId}
          className="ah-rail-wall"
        >
          {items.map((item, i) => (
            <div key={i}>{renderItem(item, 'wall')}</div>
          ))}
        </div>
      ) : (
        <div
          id={panelId}
          ref={scrollerRef}
          tabIndex={0}
          role="group"
          aria-label={`${label}. Use the arrow keys to scroll.`}
          onKeyDown={onKeyDown}
          style={{
            display: 'flex',
            gap: 14,
            overflowX: 'auto',
            paddingBottom: 10,
            scrollbarWidth: 'thin',
            outlineOffset: 4,
          }}
        >
          {items.slice(0, limit).map((item, i) => (
            <div key={i} className={itemClass}>
              {renderItem(item, 'rail')}
            </div>
          ))}
        </div>
      )}

      {showToggle && (
        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            aria-expanded={expanded}
            aria-controls={panelId}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              minHeight: 32,
              padding: '7px 14px',
              background: 'transparent',
              border: `1px solid ${alpha(token.muted, 0.4)}`,
              borderRadius: radius.md,
              color: token.muted,
              fontFamily: font.mono,
              fontSize: 10.5,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              cursor: 'pointer',
            }}
          >
            {expanded ? 'Show less' : `See all ${items.length}`}
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      )}
    </div>
  );
}
