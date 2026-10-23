'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { FieldShell } from '@/components/ui/Field';
import { CREW_ROLE_GROUPS, CREW_ROLES, crewRolePickerLabel } from '@/lib/crewRoles';
import { alpha, control, font, radius, token } from '@/lib/tokens';

interface CrewRolePickerProps {
  value: string;
  onChange: (role: string) => void;
  label?: string;
  hint?: string;
  error?: string;
  compact?: boolean;
  ariaLabel?: string;
  placeholder?: string;
}

export function CrewRolePicker({ value, onChange, label, hint, error, compact, ariaLabel, placeholder = 'Search crew roles...' }: CrewRolePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const currentKnown = value ? CREW_ROLES.some((role) => role.key === value) : true;
  const flat = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = CREW_ROLE_GROUPS
      .map((group) => ({
        ...group,
        roles: group.roles.filter((role) => {
          if (!q) return true;
          return role.key.toLowerCase().includes(q)
            || (role.label || '').toLowerCase().includes(q)
            || group.label.toLowerCase().includes(q);
        }),
      }))
      .filter((group) => group.roles.length > 0);
    return {
      groups,
      roles: groups.flatMap((group) => group.roles.map((role) => role.key)),
      legacy: value && !currentKnown ? value : null,
    };
  }, [query, value, currentKnown]);

  const options = useMemo(
    () => (flat.legacy ? [flat.legacy, ...flat.roles] : flat.roles),
    [flat],
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as Element).closest('[data-ah-role-picker]')) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const openPicker = () => {
    if (!open) {
      setQuery('');
      setHighlighted(0);
    }
    setOpen(true);
  };

  const choose = (role: string) => {
    onChange(role);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };

  const display = open ? query : value ? crewRolePickerLabel(value) : '';

  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={undefined}>
      <div ref={rootRef} data-ah-role-picker style={{ position: 'relative', width: '100%' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: control.fieldBg,
            border: `1px solid ${error ? control.dangerBorder : open ? control.fieldBorderFocus : control.fieldBorder}`,
            borderRadius: radius.md,
            padding: compact ? '0 8px' : '0 12px',
            minHeight: compact ? 34 : 44,
            boxSizing: 'border-box',
          }}
        >
          {!open && <Search size={compact ? 12 : 14} color={token.muted} aria-hidden />}
          <input
            ref={inputRef}
            role="combobox"
            aria-label={ariaLabel || label || 'Crew role'}
            aria-expanded={open}
            aria-controls={listboxId}
            aria-autocomplete="list"
            value={display}
            placeholder={open ? placeholder : value ? '' : 'Select a role'}
            onFocus={openPicker}
            onPointerDown={openPicker}
            onChange={(e) => {
              openPicker();
              setQuery(e.target.value);
              setHighlighted(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!open) openPicker();
                else setHighlighted((i) => Math.min(options.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHighlighted((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (open && options[highlighted]) choose(options[highlighted]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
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
              fontSize: compact ? 12 : 14,
              padding: compact ? '8px 0' : '11px 0',
              boxSizing: 'border-box',
            }}
          />
          <ChevronDown size={compact ? 12 : 14} color={token.muted} aria-hidden style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
        </div>

        {open && (
          <div
            id={listboxId}
            role="listbox"
            aria-label="Crew roles"
            style={{
              position: 'absolute',
              zIndex: 40,
              top: 'calc(100% + 4px)',
              left: 0,
              width: 'min(380px, calc(100vw - 32px))',
              maxHeight: 300,
              overflowY: 'auto',
              background: token.surface,
              border: `1px solid ${control.fieldBorder}`,
              borderRadius: radius.md,
              boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
              padding: 4,
            }}
          >
            {options.length === 0 && (
              <div style={{ padding: 12, fontSize: 12, color: token.muted, fontFamily: font.body }}>No matching role.</div>
            )}
            {flat.legacy && (
              <button
                type="button"
                role="option"
                aria-selected={value === flat.legacy}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(flat.legacy as string)}
                style={optionStyle(highlighted === 0, value === flat.legacy)}
              >
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', color: token.text, fontSize: 12 }}>{flat.legacy}</span>
                  <span style={{ display: 'block', color: token.muted, fontSize: 10, fontFamily: font.mono, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Current legacy role</span>
                </span>
                {value === flat.legacy && <Check size={12} color={token.apparatus} aria-hidden />}
              </button>
            )}
            {flat.groups.map((group) => (
              <div key={group.label} role="group" aria-label={group.label}>
                <div style={{ padding: '7px 8px 4px', fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.muted, fontFamily: font.mono }}>
                  {group.label}
                </div>
                {group.roles.map((role) => {
                  const index = options.indexOf(role.key);
                  return (
                    <button
                      key={role.key}
                      type="button"
                      role="option"
                      aria-selected={value === role.key}
                      onPointerDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHighlighted(index)}
                      onClick={() => choose(role.key)}
                      style={optionStyle(highlighted === index, value === role.key)}
                    >
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', color: token.text, fontSize: 12 }}>{role.label || role.key}</span>
                        {role.label && <span style={{ display: 'block', color: token.muted, fontSize: 10, fontFamily: font.mono }}>{role.key}</span>}
                      </span>
                      {value === role.key && <Check size={12} color={token.apparatus} aria-hidden />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </FieldShell>
  );
}

function optionStyle(highlighted: boolean, selected: boolean): React.CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
    padding: '7px 8px',
    background: highlighted ? alpha(token.apparatus, 0.12) : selected ? alpha(token.text, 0.04) : 'transparent',
    border: 'none',
    borderRadius: radius.md,
    cursor: 'pointer',
    textAlign: 'left',
    fontFamily: font.body,
    lineHeight: 1.35,
  };
}
