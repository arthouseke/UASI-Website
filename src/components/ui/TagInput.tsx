import { KeyboardEvent, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { control, font, radius, token } from '@/lib/tokens';
import { FieldShell } from './Field';

export interface TagInputProps {
  label?: string;
  /** Accessible name when the visible label is rendered by the caller. */
  ariaLabel?: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  suggestions?: string[];
  uppercase?: boolean;
}

/** Shared chip/tag input.
 *  - Type + Enter (or comma) adds a chip
 *  - Pasting a comma (or comma-space) separated list auto-splits into chips
 *  - Duplicates are ignored
 *  - Backspace on an empty field removes the last chip
 */
export function TagInput({ label, ariaLabel, value, onChange, placeholder, hint, required, suggestions, uppercase = true }: TagInputProps) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const addMany = (raw: string) => {
    const parts = raw.split(',').map((x) => x.trim()).filter(Boolean);
    if (parts.length === 0) return false;
    setDraft('');
    onChange([...value, ...parts.filter((p) => !value.some((v) => v.toLowerCase() === p.toLowerCase()))]);
    return true;
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addMany(draft);
    } else if (e.key === 'Backspace' && draft.length === 0 && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    addMany(e.clipboardData.getData('text'));
  };

  const removeAt = (i: number) => onChange(value.filter((_, idx) => idx !== i));

  return (
    <FieldShell label={label} required={required} hint={hint} htmlFor={undefined}>
      <div style={{ border: `1px solid ${control.fieldBorder}`, borderRadius: radius.md, background: control.fieldBg, padding: 8, display: 'flex', flexWrap: 'wrap', gap: 6, boxSizing: 'border-box' }}>
        {value.map((tag, i) => (
          <span key={`${tag}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 8px', background: control.fieldBg, border: `1px solid ${token.accent}`, borderRadius: radius.md, fontFamily: font.body, fontSize: 11, letterSpacing: '0.05em', textTransform: uppercase ? 'uppercase' : 'none', fontWeight: 700, color: token.text }}>
            {tag}
            <button type="button" onClick={() => removeAt(i)} aria-label={`Remove ${tag}`} style={{ background: 'none', border: 'none', cursor: 'pointer', color: control.danger, display: 'flex', padding: 0 }}><X size={11} /></button>
          </span>
        ))}
        <input
          ref={inputRef} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onPaste={onPaste}
          onBlur={() => addMany(draft)}
          placeholder={placeholder || (value.length ? 'Add more — Enter to confirm' : 'Type and press Enter')}
          aria-label={ariaLabel || label || 'Add tags'}
          style={{ flex: 1, minWidth: 160, background: 'transparent', border: 'none', outline: 'none', color: token.text, fontFamily: font.body, fontSize: 14, padding: '4px 2px', boxSizing: 'border-box' }}
        />
      </div>
    </FieldShell>
  );
}