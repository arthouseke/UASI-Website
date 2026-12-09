'use client';

import { useEffect, useRef, useState } from 'react';
import { Film, Image as ImageIcon, Plus, Trash2, Upload as UploadIcon, X } from 'lucide-react';
import { token, font, alpha, control, radius } from '@/lib/tokens';
import type { AdminFilmRow } from '@/lib/adminFilms';

export type FilmLite = AdminFilmRow;

export function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return isMobile;
}

export const sectionInput: React.CSSProperties = { width: '100%', maxWidth: 480, padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 13, fontFamily: font.body, borderRadius: radius.md, boxSizing: 'border-box' };
export const sectionTextarea: React.CSSProperties = { ...sectionInput, resize: 'vertical', lineHeight: 1.5, maxWidth: 480 };
export const miniInput: React.CSSProperties = { flex: 1, padding: '7px 10px', background: alpha(token.text, 0.05), border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md };

/**
 * Searchable film picker.
 *
 * The trigger used to be a `div` with `onClick`, so the control was invisible to
 * the keyboard: it could not be focused, opened or read by assistive tech. It is
 * a real button now (`aria-haspopup`/`aria-expanded`), the list is a listbox of
 * option buttons, and Escape closes the popover and returns focus to the trigger.
 */
export function FilmSearchInput({ films, value, onChange, placeholder, ariaLabel }: { films: FilmLite[]; value: number | null; onChange: (id: number | null) => void; placeholder?: string; ariaLabel?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = films.find(f => f.id === value);
  const filtered = films.filter(f => f.title.toLowerCase().includes(q.toLowerCase()));

  const close = () => {
    setOpen(false);
    setQ('');
    triggerRef.current?.focus();
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || placeholder || 'Select film'}
        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 34, padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, cursor: 'pointer', borderRadius: radius.md, fontSize: 13, fontFamily: font.body, textAlign: 'left', color: selected ? token.text : token.muted }}
      >
        {selected ? <><Film size={13} color={token.accent} /> {selected.title} <span style={{ color: token.muted, fontSize: 11 }}>({selected.year})</span></> : <span>{placeholder || 'Select film…'}</span>}
      </button>
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50, marginTop: 4, background: token.surface, border: `1px solid ${control.chrome}`, borderRadius: radius.md, maxHeight: 280, overflow: 'auto' }}>
          <div style={{ padding: '8px', borderBottom: `1px solid ${alpha(token.text, 0.06)}` }}>
            <input
              autoFocus
              value={q}
              onChange={e => setQ(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
              placeholder="Search…"
              aria-label="Filter films by title"
              style={{ width: '100%', padding: '6px 10px', background: alpha(token.text, 0.06), border: `1px solid ${control.chrome}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }}
            />
          </div>
          <div role="listbox" aria-label={ariaLabel || placeholder || 'Films'}>
            {filtered.slice(0, 100).map(f => (
              <button
                key={f.id}
                type="button"
                role="option"
                aria-selected={f.id === value}
                onClick={() => { onChange(f.id); setOpen(false); setQ(''); triggerRef.current?.focus(); }}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 32, padding: '8px 12px', background: f.id === value ? alpha(token.apparatus, 0.12) : 'transparent', border: 'none', borderRadius: 0, cursor: 'pointer', fontSize: 12, fontFamily: font.body, textAlign: 'left', color: f.id === value ? token.text : alpha(token.text, 0.7) }}
              >
                <Film size={12} color={token.accent} /> {f.title} <span style={{ color: token.muted, fontSize: 10 }}>{f.year}</span>
              </button>
            ))}
            {filtered.length === 0 && <div style={{ padding: '12px', fontSize: 11, color: token.muted, textAlign: 'center' }}>No films found</div>}
          </div>
        </div>
      )}
    </div>
  );
}

export function FilmPicker({ label, ids, onIds, films }: { label: string; ids: number[]; onIds: (ids: number[]) => void; films: FilmLite[] }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: token.muted, fontFamily: font.body, marginBottom: 8 }}>{label}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {ids.map(id => {
          const f = films.find(x => x.id === id);
          return (
            <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: alpha(token.muted, 0.15), border: `1px solid ${alpha(token.muted, 0.35)}`, padding: '4px 8px', fontSize: 11, color: token.text, fontFamily: font.body, borderRadius: radius.md }}>
              {f?.title || `Film #${id}`}
              <button onClick={() => onIds(ids.filter(x => x !== id))} title="Remove" aria-label={`Remove ${f?.title || `Film #${id}`} from row`} style={{ background: 'none', border: 'none', cursor: 'pointer', color: token.muted, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 24, minHeight: 24, padding: 0 }}><X size={11} /></button>
            </span>
          );
        })}
        {ids.length === 0 && <span style={{ fontSize: 11, color: token.muted, fontFamily: font.body }}>No films yet</span>}
      </div>
      <div style={{ maxWidth: 320 }}>
        <FilmSearchInput films={films} value={null} onChange={(id) => { if (id && !ids.includes(id)) onIds([...ids, id]); }} placeholder="+ Add film" ariaLabel={`Add a film to ${label}`} />
      </div>
    </div>
  );
}

export interface SectionDraft {
  id: number | null;
  key: string;
  title: string;
  eyebrow: string;
  source: 'curated' | 'algorithm';
  section_type: 'row' | 'themes' | 'director';
  meta: Record<string, unknown>;
  film_ids: number[];
  enabled: boolean;
  sort_order: number;
}

export function ThemesEditor({ section, onChange, films }: { section: SectionDraft; onChange: (s: SectionDraft) => void; films: FilmLite[] }) {
  const themes = (section.meta.themes as { title?: string; description?: string; film_ids?: number[] }[] | undefined) || [];
  const setThemes = (t: typeof themes) => onChange({ ...section, meta: { ...section.meta, themes: t } });
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <span style={{ fontSize: 11, color: token.muted, fontFamily: font.body }}>Themes (tabs)</span>
        <button onClick={() => setThemes([...themes, { title: '', description: '', film_ids: [] }])} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: `1px dashed ${alpha(token.text, 0.2)}`, color: alpha(token.text, 0.6), padding: '5px 10px', fontSize: 11, cursor: 'pointer', fontFamily: font.body, borderRadius: radius.md }}><Plus size={11} /> Add theme</button>
      </div>
      {themes.map((t, i) => (
        <div key={i} style={{ background: alpha(token.text, 0.03), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md, padding: 12, marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <input value={t.title || ''} onChange={e => setThemes(themes.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} placeholder="Theme title" style={miniInput} />
              <button onClick={() => setThemes(themes.filter((_, j) => j !== i))} title="Remove theme" aria-label={`Remove theme ${i + 1}`} style={{ background: 'none', border: 'none', cursor: 'pointer', color: token.muted, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24 }}><Trash2 size={13} /></button>
          </div>
          <textarea value={t.description || ''} onChange={e => setThemes(themes.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} placeholder="Theme description" rows={2} style={{ ...sectionTextarea, maxWidth: '100%' }} />
          <div style={{ marginTop: 8 }}>
            <FilmPicker label="Films" ids={t.film_ids || []} onIds={ids => setThemes(themes.map((x, j) => j === i ? { ...x, film_ids: ids } : x))} films={films} />
          </div>
        </div>
      ))}
      {themes.length === 0 && <div style={{ fontSize: 11, color: token.muted, fontFamily: font.body }}>No themes yet. Add one to show the &ldquo;Because You Connected&rdquo; section.</div>}
    </div>
  );
}

export function HeroImageUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError('Image too large. 10MB maximum.'); return; }
    setUploading(true);
    setError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const ext = file.name.split('.').pop();
      const filePath = `${user?.id || 'anon'}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('articles').upload(filePath, file);
      if (upErr) throw upErr;
      const { data: { publicUrl } } = supabase.storage.from('articles').getPublicUrl(filePath);
      onChange(publicUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Try again.');
    }
    setUploading(false);
  };

  return (
    <div>
      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
      {value ? (
        <div style={{ position: 'relative', borderRadius: radius.md, overflow: 'hidden', border: `1px solid ${control.fieldBorder}` }}>
          <img src={value} alt="" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', display: 'block' }} />
          <div style={{ position: 'absolute', bottom: 8, right: 8, display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: alpha(token.bg, 0.85), border: `1px solid ${alpha(token.text, 0.2)}`, cursor: 'pointer', color: token.text, fontSize: 10, fontWeight: 600, fontFamily: font.body, borderRadius: radius.md }}>
              <UploadIcon size={11} /> Replace
            </button>
            <button type="button" onClick={() => onChange('')} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: alpha(control.danger, 0.85), border: 'none', cursor: 'pointer', color: token.text, fontSize: 10, fontWeight: 600, fontFamily: font.body, borderRadius: radius.md }}>
              <Trash2 size={11} /> Remove
            </button>
          </div>
        </div>
      ) : (
        <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${error ? alpha(control.danger, 0.5) : control.fieldBorder}`, padding: '28px 20px', textAlign: 'center', cursor: 'pointer', borderRadius: radius.md }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: error ? control.danger : alpha(token.text, 0.5), marginBottom: 4 }}>
            <ImageIcon size={14} /> {uploading ? 'Uploading…' : 'Upload hero image'}
          </div>
          <div style={{ fontSize: 10, color: token.muted }}>Click to browse · JPG, PNG, WebP · Max 10MB</div>
        </div>
      )}
    </div>
  );
}

export function CollectionCoverUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError('Image too large. 10MB maximum.'); return; }
    setUploading(true);
    setError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const ext = file.name.split('.').pop();
      const filePath = `${user?.id || 'anon'}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('collections').upload(filePath, file);
      if (upErr) throw upErr;
      const { data: { publicUrl } } = supabase.storage.from('collections').getPublicUrl(filePath);
      onChange(publicUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Try again.');
    }
    setUploading(false);
  };

  return (
    <div>
      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
      {value ? (
        <div style={{ position: 'relative', borderRadius: radius.md, overflow: 'hidden', border: `1px solid ${control.fieldBorder}`, aspectRatio: '2 / 3', maxWidth: 200, background: token.bg }}>
          <img src={value} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          <div style={{ position: 'absolute', bottom: 8, right: 8, display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: alpha(token.bg, 0.85), border: `1px solid ${alpha(token.text, 0.2)}`, cursor: 'pointer', color: token.text, fontSize: 10, fontWeight: 600, fontFamily: font.body, borderRadius: radius.md }}>
              <UploadIcon size={11} /> Replace
            </button>
            <button type="button" onClick={() => onChange('')} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: alpha(control.danger, 0.85), border: 'none', cursor: 'pointer', color: token.text, fontSize: 10, fontWeight: 600, fontFamily: font.body, borderRadius: radius.md }}>
              <Trash2 size={11} /> Remove
            </button>
          </div>
        </div>
      ) : (
        <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${error ? alpha(control.danger, 0.5) : control.fieldBorder}`, padding: '28px 20px', textAlign: 'center', cursor: 'pointer', borderRadius: radius.md }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: error ? control.danger : alpha(token.text, 0.5), marginBottom: 4 }}>
            <ImageIcon size={14} /> {uploading ? 'Uploading…' : 'Upload collection cover'}
          </div>
          <div style={{ fontSize: 10, color: token.muted }}>Click to browse · JPG, PNG, WebP · Max 10MB</div>
        </div>
      )}
    </div>
  );
}
