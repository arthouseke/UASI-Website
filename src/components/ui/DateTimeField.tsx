'use client';

/**
 * DateTimeField / DateField — the one date control in the product.
 *
 * Built on Untitled UI's date picker (`npx untitledui@latest add date-picker`),
 * which in turn is React Aria: the calendar grid, cell, segmented input and
 * popover behaviour come from there. Everything visual is re-skinned onto the
 * Arthouse system (`globals.css` `.ah-date*` / `.ah-cal*`, tokens in
 * `@/lib/tokens`) — no Untitled UI theme variables ship.
 *
 * Value contract is a plain local wall-clock string, so the wizard's
 * `finalize()` / `toLocalInput()` / `goLiveSummary()` never learn about dates:
 *   mode="datetime" → "YYYY-MM-DDTHH:mm"   (what <input type="datetime-local"> produced)
 *   mode="date"     → "YYYY-MM-DD"
 */

import { useMemo, useRef } from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';
import {
  getLocalTimeZone,
  now,
  parseDate,
  parseDateTime,
  toCalendarDateTime,
  today,
  type DateValue,
} from '@internationalized/date';
import {
  Button as AriaButton,
  DateInput,
  DatePicker,
  DateSegment,
  Dialog,
  Group,
  Popover,
} from 'react-aria-components';
import { Calendar } from './date/calendar';

type Mode = 'datetime' | 'date';

export type DateTimeFieldProps = {
  label: string;
  /** "YYYY-MM-DDTHH:mm" | "YYYY-MM-DD" | "" — local wall clock, never a Date. */
  value: string;
  onChange: (next: string) => void;
  mode?: Mode;
  hint?: React.ReactNode;
  required?: boolean;
  /** Overrides the accessible name when the visible label is shared. */
  ariaLabel?: string;
  disabled?: boolean;
};

const pad = (n: number) => String(n).padStart(2, '0');

function toValue(raw: string, mode: Mode): DateValue | null {
  if (!raw) return null;
  try {
    return mode === 'date' ? parseDate(raw.slice(0, 10)) : parseDateTime(raw.slice(0, 16));
  } catch {
    return null;
  }
}

function fromValue(value: DateValue | null, mode: Mode): string {
  if (!value) return '';
  const date = `${value.year}-${pad(value.month)}-${pad(value.day)}`;
  if (mode === 'date' || !('hour' in value)) return date;
  return `${date}T${pad(value.hour)}:${pad(value.minute)}`;
}

export function DateTimeField({
  label,
  value,
  onChange,
  mode = 'datetime',
  hint,
  required,
  ariaLabel,
  disabled,
}: DateTimeFieldProps) {
  const parsed = useMemo(() => toValue(value, mode), [value, mode]);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const setQuickly = (next: DateValue) => onChange(fromValue(next, mode));

  /**
   * React Aria restores focus to the picker's Group on close, but the Group is
   * not focusable, so Escape drops focus onto <body> and a keyboard user loses
   * their place (WCAG 2.4.3). Hand it back to the calendar trigger — but only
   * when focus was actually lost, so clicking another field is left alone.
   */
  const restoreFocus = () => {
    window.setTimeout(() => {
      if (document.activeElement === document.body) triggerRef.current?.focus();
    }, 0);
  };

  return (
    <div className="ah-date">
      <span className="ah-date-label">
        {label}
        {required && (
          <span aria-hidden style={{ color: 'var(--riso)' }}> *</span>
        )}
      </span>

      <DatePicker
        aria-label={ariaLabel ?? label}
        value={parsed}
        onChange={(next) => onChange(fromValue(next, mode))}
        onOpenChange={(open) => {
          if (!open) restoreFocus();
        }}
        granularity={mode === 'date' ? 'day' : 'minute'}
        isRequired={required}
        isDisabled={disabled}
      >
        <Group className="ah-date-group">
          <DateInput className="ah-date-input">
            {(segment) => <DateSegment segment={segment} className="ah-date-seg" />}
          </DateInput>
          <AriaButton
            ref={triggerRef}
            slot="calendar"
            className="ah-date-trigger"
            aria-label={`Open calendar for ${ariaLabel ?? label}`}
          >
            <CalendarIcon size={14} aria-hidden />
          </AriaButton>
        </Group>

        <Popover className="ah-date-pop" offset={8} placement="bottom start">
          <Dialog className="ah-date-dialog">
            {({ close }) => (
              <>
                <Calendar />
                <div className="ah-cal-foot">
                  <AriaButton
                    className="ah-cal-btn"
                    onPress={() => {
                      const current = mode === 'date'
                        ? today(getLocalTimeZone())
                        : toCalendarDateTime(now(getLocalTimeZone())).set({ second: 0, millisecond: 0 });
                      setQuickly(current);
                      close();
                    }}
                  >
                    {mode === 'date' ? 'Today' : 'Now'}
                  </AriaButton>
                  <AriaButton className="ah-cal-btn ah-cal-btn-primary" onPress={close}>
                    Done
                  </AriaButton>
                </div>
              </>
            )}
          </Dialog>
        </Popover>
      </DatePicker>

      {hint && <div className="ah-date-hint">{hint}</div>}
    </div>
  );
}

/** Date-only variant — same control, no time segments. */
export function DateField(props: Omit<DateTimeFieldProps, 'mode'>) {
  return <DateTimeField {...props} mode="date" />;
}
