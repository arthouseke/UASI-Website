'use client';

/**
 * Day cell — adapted from `untitledui/base/.../date-picker/cell.tsx`
 * (`npx untitledui add date-picker`), reduced to single-date selection and
 * re-skinned entirely onto the Arthouse system. Untitled UI's theme variables
 * are deliberately NOT imported: every state is driven by render props and the
 * `.ah-cal-*` classes in `globals.css` (docs/DESIGN.md §9).
 */

import { getLocalTimeZone, isToday } from '@internationalized/date';
import type { CalendarCellProps as AriaCalendarCellProps } from 'react-aria-components';
import { CalendarCell as AriaCalendarCell } from 'react-aria-components';

export function CalendarCell({ date, ...props }: AriaCalendarCellProps) {
  const isTodayDate = isToday(date, getLocalTimeZone());

  return (
    <AriaCalendarCell {...props} date={date} className="ah-cal-cell">
      {({ isDisabled, isSelected, isOutsideMonth, isFocusVisible, formattedDate }) => (
        <div
          className="ah-cal-day"
          data-sel={isSelected || undefined}
          data-today={isTodayDate || undefined}
          data-out={isOutsideMonth || undefined}
          data-off={isDisabled || undefined}
          data-focus={isFocusVisible || undefined}
        >
          {/* Outside-month cells are aria-disabled, so a faint number would be
              dead weight at ~1.9:1 — the grid keeps the gap, not the digit. */}
          {isOutsideMonth ? null : formattedDate}
        </div>
      )}
    </AriaCalendarCell>
  );
}
