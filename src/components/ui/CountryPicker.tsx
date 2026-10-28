'use client';

/**
 * CountryPicker — the canonical territory input.
 *
 * A strict, searchable multi-select: only countries that exist in
 * `@/lib/countries` can be added, so `films.distribution_countries` stays a
 * clean, comparable list (the free-text TagInput it replaces allowed
 * "kenya" / "Kenya " / "Republic of Kenya" as three different territories).
 * Interaction follows the CrewRolePicker combobox: type to filter, ↑/↓ to move,
 * Enter to add, Escape to close, Backspace on an empty query to drop the last
 * chip. Every chip remove button is a 24px target.
 */

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { FieldShell } from '@/components/ui/Field';
import { searchCountries } from '@/lib/countries';
import { alpha, control, font, radius, token } from '@/lib/tokens';

interface CountryPickerProps {
  value: string[];
  onChange: (next: string[]) => void;
  label?: string;
  hint?: string;
  error?: string;
  ariaLabel?: string;
  placeholder?: string;
  /** Chip prefix — `−` for an exclude list, `+` for an include list. */
  prefix?: '+' | '−';
}

export function CountryPicker({
  value,
  onChange,
  label,
  hint,
  error,
  ariaLabel,
  placeholder = 'Search countries…',
  prefix = '+',
}: CountryPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const selected = useMemo(() => new Set(value), [value]);
  const results = useMemo(
    () => searchCountries(query).filter((country) => !selected.has(country.name)),
    [query, selected],
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as Element).closest('[data-ah-country-picker]')) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const add = (name: string) => {
    if (!selected.has(name)) onChange([...value, name]);
    setQuery('');
    setHighlighted(0);
    inputRef.current?.focus();
  };

  const remove = (name: string) => {
    onChange(value.filter((country) => country !== name));
  };

  return (
    <FieldShell label={label} hint={hint} error={error}>
      <div data-ah-country-picker style={{ position: 'relative', width: '100%' }}>
        <div
          onPointerDown={() => {
            setOpen(true);
            setHighlighted(0);
            inputRef.current?.focus();
          }}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
            minHeight: 46,
            padding: '7px 10px',
            background: control.fieldBg,
            border: `1px solid ${error ? control.dangerBorder : open ? control.fieldBorderFocus : control.fieldBorder}`,
            borderRadius: radius.md,
            boxSizing: 'border-box',
            transition: 'border 0.15s ease, background 0.15s ease',
          }}
        >
          {value.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => remove(name)}
              aria-label={`Remove ${name}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                minHeight: 24,
                padding: '2px 8px',
                background: alpha(token.text, 0.06),
                border: `1px solid ${alpha(token.text, 0.16)}`,
                borderRadius: radius.pill,
                color: token.text,
                fontFamily: font.body,
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              <span aria-hidden style={{ color: token.muted }}>{prefix}</span>
              {name}
              <X size={10} color={token.muted} aria-hidden />
            </button>
          ))}

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 120px', minWidth: 0 }}>
            <Search size={12} color={token.muted} aria-hidden />
            <input
              ref={inputRef}
              role="combobox"
              aria-label={ariaLabel || label || 'Countries'}
              aria-expanded={open}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={open && results[highlighted] ? `${listboxId}-${results[highlighted].code}` : undefined}
              value={query}
              placeholder={value.length === 0 ? placeholder : 'Add another…'}
              onFocus={() => setOpen(true)}
              onChange={(event) => {
                setOpen(true);
                setQuery(event.target.value);
                setHighlighted(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  if (!open) setOpen(true);
                  else setHighlighted((index) => Math.min(results.length - 1, index + 1));
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  setHighlighted((index) => Math.max(0, index - 1));
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  const pick = results[highlighted];
                  if (open && pick) add(pick.name);
                } else if (event.key === 'Backspace' && query === '' && value.length > 0) {
                  event.preventDefault();
                  remove(value[value.length - 1]);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  setOpen(false);
                }
              }}
              style={{
                flex: 1,
                minWidth: 0,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: token.text,
                fontFamily: font.body,
                fontSize: 13,
                padding: '4px 0',
              }}
            />
          </div>
        </div>

        {open && (
          <div
            id={listboxId}
            role="listbox"
            aria-label="Countries"
            style={{
              position: 'absolute',
              zIndex: 40,
              top: 'calc(100% + 4px)',
              left: 0,
              width: 'min(340px, calc(100vw - 32px))',
              maxHeight: 268,
              overflowY: 'auto',
              background: token.surface,
              border: `1px solid ${control.fieldBorder}`,
              borderRadius: radius.md,
              boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
              padding: 4,
            }}
          >
            {results.length === 0 ? (
              <div style={{ padding: 12, fontSize: 12, color: token.muted, fontFamily: font.body }}>
                {query.trim() ? 'No country matches that spelling.' : 'Every country is already listed.'}
              </div>
            ) : (
              results.map((country, index) => (
                <button
                  key={country.code}
                  id={`${listboxId}-${country.code}`}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setHighlighted(index)}
                  onClick={() => add(country.name)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    width: '100%',
                    minHeight: 30,
                    padding: '5px 8px',
                    background: highlighted === index ? alpha(token.apparatus, 0.12) : 'transparent',
                    border: 'none',
                    borderRadius: radius.md,
                    cursor: 'pointer',
                    textAlign: 'left',
                    color: token.text,
                    fontFamily: font.body,
                    fontSize: 12,
                  }}
                >
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{country.name}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <span style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.08em', color: token.muted }}>{country.code}</span>
                    {highlighted === index && <Check size={12} color={token.apparatus} aria-hidden />}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </FieldShell>
  );
}
