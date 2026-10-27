'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, Plus, UserRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { palette as p, token, alpha, control, font, radius } from '@/lib/tokens';
import { inp, TEXT } from './wizardStyles';

export interface PersonOption {
  id: number;
  name: string;
  photo_url?: string | null;
  bio?: string | null;
}

interface Props {
  value: string;
  /** Set when this row is linked to an existing `people` row. */
  personId?: number | null;
  onChange: (name: string) => void;
  /** Called with the picked person, or null when the text no longer matches one. */
  onPick?: (person: PersonOption | null) => void;
  placeholder?: string;
  ariaLabel?: string;
}

// Name input with live search against the People library. Picking a result
// links the credit to that person by id; typing a fresh name creates a new
// person when the row is saved (confirmed inline, never silently).
export default function PeoplePicker({
  value, personId, onChange, onPick, placeholder = 'Search or type a name', ariaLabel = 'Person name',
}: Props) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<PersonOption[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listId = useId();

  const search = (q: string) => {
    if (debounce.current) clearTimeout(debounce.current);
    if (q.trim().length < 2) { setOptions([]); setLoading(false); return; }
    setLoading(true);
    debounce.current = setTimeout(async () => {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(`/api/people?q=${encodeURIComponent(q.trim())}`, {
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        });
        const json = await res.json().catch(() => ({ people: [] }));
        setOptions(Array.isArray(json.people) ? json.people : []);
      } catch {
        setOptions([]);
      }
      setLoading(false);
    }, 280);
  };

  useEffect(() => () => { if (debounce.current) clearTimeout(debounce.current); }, []);

  const isNew = value.trim().length >= 2 && !personId;
  const exact = options.find((o) => o.name.trim().toLowerCase() === value.trim().toLowerCase());

  const choose = (person: PersonOption) => {
    onChange(person.name);
    onPick?.(person);
    setOpen(false);
    setOptions([]);
  };

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          type="text"
          value={value}
          placeholder={placeholder}
          aria-label={ariaLabel}
          role="combobox"
          aria-expanded={open && options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          onChange={(e) => {
            onChange(e.target.value);
            onPick?.(null);
            setActive(0);
            setOpen(true);
            search(e.target.value);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => { setOpen(false); }}
          onKeyDown={(e) => {
            if (!open || options.length === 0) {
              if (e.key === 'ArrowDown' && options.length > 0) setOpen(true);
              return;
            }
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); const pick = options[active]; if (pick) choose(pick); }
            else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
          }}
          style={{ ...inp, paddingRight: 38 }}
        />
        <span aria-hidden="true" style={{ position: 'absolute', right: 12, display: 'inline-flex', alignItems: 'center', color: personId ? token.apparatus : alpha(token.text, 0.4) }}>
          {personId ? <Check size={14} /> : <UserRound size={14} />}
        </span>
      </div>

      {isNew && !exact && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 5, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', color: alpha(token.text, 0.55) }}>
          <Plus size={10} /> New person — added to People on save
        </div>
      )}

      {open && value.trim().length >= 2 && (
        <div
          id={listId}
          role="listbox"
          aria-label="People results"
          style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, background: p.void, border: `1px solid ${control.chrome}`, borderRadius: radius.md, zIndex: 30, maxHeight: 240, overflowY: 'auto', boxShadow: `0 12px 32px ${alpha(token.bg, 0.5)}` }}
        >
          {options.length === 0 ? (
            <div style={{ padding: '10px 12px', fontSize: 11, color: alpha(token.text, 0.5) }}>
              {loading ? 'Searching People…' : 'No match — this name creates a new person.'}
            </div>
          ) : options.map((person, i) => (
            <button
              key={person.id}
              type="button"
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(person)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 12px', background: i === active ? alpha(token.apparatus, 0.14) : 'none', border: 'none', borderBottom: `1px solid ${alpha(token.text, 0.05)}`, cursor: 'pointer', fontFamily: font.body, fontSize: 13, color: TEXT, textAlign: 'left' }}
            >
              {person.photo_url ? (
                <img src={person.photo_url} alt="" style={{ width: 28, height: 28, borderRadius: radius.md, objectFit: 'cover', flexShrink: 0 }} />
              ) : (
                <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: radius.md, background: alpha(token.muted, 0.22), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: alpha(token.text, 0.75), flexShrink: 0 }}>
                  {person.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{person.name}</span>
              {personId === person.id && <Check size={13} color={token.apparatus} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
