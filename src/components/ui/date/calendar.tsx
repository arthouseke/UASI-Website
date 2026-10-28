'use client';

/**
 * Month grid — adapted from `untitledui/base/.../date-picker/calendar.tsx`
 * (`npx untitledui add date-picker`) and re-skinned onto the Arthouse system.
 * The Untitled UI shell (brand theme, size scale, gradient range logic) is not
 * used; the weekday/date geometry is kept because it is correct.
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarProps as AriaCalendarProps, DateValue } from 'react-aria-components';
import {
  Button as AriaButton,
  Calendar as AriaCalendar,
  CalendarGrid as AriaCalendarGrid,
  CalendarGridBody as AriaCalendarGridBody,
  CalendarGridHeader as AriaCalendarGridHeader,
  CalendarHeaderCell as AriaCalendarHeaderCell,
  Heading as AriaHeading,
} from 'react-aria-components';
import { CalendarCell } from './calendar-cell';

export function Calendar(props: AriaCalendarProps<DateValue>) {
  return (
    <AriaCalendar {...props} className="ah-cal">
      <header className="ah-cal-head">
        <AriaButton slot="previous" className="ah-cal-nav" aria-label="Previous month">
          <ChevronLeft size={15} aria-hidden />
        </AriaButton>
        <AriaHeading className="ah-cal-title" />
        <AriaButton slot="next" className="ah-cal-nav" aria-label="Next month">
          <ChevronRight size={15} aria-hidden />
        </AriaButton>
      </header>

      <AriaCalendarGrid weekdayStyle="short" className="ah-cal-grid">
        <AriaCalendarGridHeader>
          {(day) => <AriaCalendarHeaderCell className="ah-cal-dow">{day.slice(0, 2)}</AriaCalendarHeaderCell>}
        </AriaCalendarGridHeader>
        <AriaCalendarGridBody>
          {(date) => <CalendarCell date={date} />}
        </AriaCalendarGridBody>
      </AriaCalendarGrid>
    </AriaCalendar>
  );
}
