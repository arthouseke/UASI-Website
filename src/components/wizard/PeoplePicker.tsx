'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export interface PersonOption {
  id: number;
  name: string;
  photo_url?: string | null;
  bio?: string | null;
}

interface Props {
  value: string;
  onChange: (name: string) => void;
  onPick?: (person: PersonOption | null) => void;
  placeholder?: string;
}

// Name input with live search against the people library. If no match exists,
// the typed name becomes a "create new person" fallback on save.
export default function PeoplePicker({ value, onChange, onPick, placeholder = 'Search or type a name' }: Props) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<PersonOption[]>([]);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = (q: string) => {
    if (debounce.current) clearTimeout(debounce.current);
    if (q.trim().length < 2) { setOptions([]); return; }
    debounce.current = setTimeout(async () => {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(`/api/people?q=${encodeURIComponent(q.trim())}`, {
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        });
        const json = await res.json().catch(() => ({ people: [] }));
        if (!Array.isArray(json.people)) setOptions([]);
        else setOptions(json.people);
      } catch {
        setOptions([]);
      }
    }, 300);
  };

  useEffect(() => () => { if (debounce.current) clearTimeout(debounce.current); }, []);

  return (
    <div style={{ position: 'relative' }}>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          onPick?.(null);
          setOpen(true);
          search(e.target.value);
        }}
        onFocus={() => setOpen(true)}
        style={{
          width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.09)', color: '#EDE6D6', fontSize: 13,
          fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2, boxSizing: 'border-box',
        }}
      />
      {open && (value.trim().length >= 2) && options.length > 0 && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, background: '#1c1c1c', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2, zIndex: 30, maxHeight: 220, overflowY: 'auto', boxShadow: '0 12px 32px rgba(0,0,0,0.5)' }}>
          {options.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onChange(p.name);
                onPick?.(p);
                setOpen(false);
              }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', background: 'none', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.05)', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 13, color: '#EDE6D6', textAlign: 'left' }}
            >
              {p.photo_url ? (
                <img src={p.photo_url} alt="" style={{ width: 26, height: 26, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
              ) : (
                <span style={{ width: 26, height: 26, borderRadius: 4, background: 'rgba(155,160,172,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: 'rgba(237,230,214,0.5)', flexShrink: 0 }}>
                  {p.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}