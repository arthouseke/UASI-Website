'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Film, GripVertical, Plus, Trash2, X } from 'lucide-react';
import type { SortMode } from '@/lib/films';
import { clearCache } from '@/lib/films';
import { Checkbox } from '@/components/ui/Selection';
import { ConfirmModal } from '@/components/ui/Modal';
import { token, font, alpha, control, radius } from '@/lib/tokens';
import { FilmSearchInput, CollectionCoverUpload, type FilmLite } from './adminEditors';

interface CollectionItem {
  id: number;
  name: string;
  slug: string;
  description: string;
  cover_url: string | null;
  is_featured: boolean;
  sort_mode: SortMode;
  film_count?: number;
  film_ids?: number[];
}

const SORT_MODES: { value: SortMode; label: string }[] = [
  { value: 'ranked', label: 'Ranked (#1 first)' },
  { value: 'custom', label: 'Custom (drag to order)' },
  { value: 'a-z', label: 'A–Z' },
  { value: 'year_new', label: 'Year (newest first)' },
  { value: 'year_old', label: 'Year (oldest first)' },
];

const SORT_BADGE: Record<SortMode, string> = {
  ranked: 'Ranked',
  custom: 'Curated',
  'a-z': 'A-Z',
  year_new: 'By year',
  year_old: 'By year',
};

function toSortMode(c: Record<string, unknown>): SortMode {
  return (['ranked', 'custom', 'a-z', 'year_new', 'year_old'] as SortMode[]).includes(c.sort_mode as SortMode)
    ? (c.sort_mode as SortMode)
    : (c.is_ranked ? 'ranked' : 'custom');
}

const COLLECTION_COLUMNS = 'id,name,slug,description,cover_url,is_featured,sort_mode,is_ranked,film_collections(film_id,position)';

export default function CollectionsEditor({ films }: { films: FilmLite[] }) {
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [editing, setEditing] = useState<CollectionItem | null>(null);
  const [selectedFilmIds, setSelectedFilmIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [saved, setSaved] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CollectionItem | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const load = async () => {
    const supabase = await supabasePromise;
    const { data: cols, error } = await (supabase.from('collections') as any)
      .select(COLLECTION_COLUMNS).order('id');
    if (error) setErrorMsg(error.message);
    if (cols) {
      setCollections(cols.map((c: Record<string, any>) => ({
        ...c,
        sort_mode: toSortMode(c),
        film_count: c.film_collections?.length || 0,
        film_ids: c.film_collections?.map((fc: { film_id: number }) => fc.film_id) || [],
      })));
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const startEdit = (col: CollectionItem | null) => {
    setErrorMsg('');
    setSaved(false);
    if (!col) {
      setEditing({ id: 0, name: '', slug: '', description: '', cover_url: null, is_featured: false, sort_mode: 'custom' });
      setSelectedFilmIds([]);
    } else {
      setEditing(col);
      setSelectedFilmIds([]);
      (async () => {
        const supabase = await supabasePromise;
        const { data: fcs } = await (supabase.from('film_collections') as any)
          .select('film_id,position').eq('collection_id', col.id).order('position');
        if (fcs) setSelectedFilmIds(fcs.map((fc: { film_id: number }) => fc.film_id));
      })();
    }
  };

  const saveCollection = async () => {
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    setErrorMsg('');
    const supabase = await supabasePromise;
    const baseSlug = editing.slug || editing.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const fields = {
      name: editing.name,
      description: editing.description,
      cover_url: editing.cover_url,
      is_featured: editing.is_featured,
      sort_mode: editing.sort_mode,
      is_ranked: editing.sort_mode === 'ranked',
    };

    let id: number | null = editing.id || null;
    if (id) {
      const { error } = await (supabase.from('collections') as any).update({ ...fields, slug: baseSlug }).eq('id', id);
      if (error) { setErrorMsg(error.message); setSaving(false); return; }
      const { error: delErr } = await (supabase.from('film_collections') as any).delete().eq('collection_id', id);
      if (delErr) { setErrorMsg(delErr.message); setSaving(false); return; }
    } else {
      const { data: existing } = await (supabase.from('collections') as any).select('slug');
      const taken = new Set((existing || []).map((c: { slug: string }) => c.slug));
      let slug = baseSlug || 'collection';
      let n = 2;
      while (taken.has(slug)) { slug = `${baseSlug}-${n}`; n++; }
      const { data, error } = await (supabase.from('collections') as any).insert({ ...fields, slug }).select('id').single();
      if (error) { setErrorMsg(error.message); setSaving(false); return; }
      id = data?.id ?? null;
    }

    if (id && selectedFilmIds.length > 0) {
      const inserts = selectedFilmIds.map((film_id, i) => ({ film_id, collection_id: id, position: i }));
      const { error: insErr } = await (supabase.from('film_collections') as any).insert(inserts);
      if (insErr) { setErrorMsg(insErr.message); setSaving(false); return; }
    }

    clearCache();
    setSaving(false);
    setEditing(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
    load();
  };

  const deleteCollection = async () => {
    if (!pendingDelete) return;
    setErrorMsg('');
    const supabase = await supabasePromise;
    const { error: fcErr } = await (supabase.from('film_collections') as any).delete().eq('collection_id', pendingDelete.id);
    if (fcErr) { setErrorMsg(fcErr.message); setPendingDelete(null); return; }
    const { error: cErr } = await (supabase.from('collections') as any).delete().eq('id', pendingDelete.id);
    if (cErr) { setErrorMsg(cErr.message); setPendingDelete(null); return; }
    setPendingDelete(null);
    clearCache();
    load();
  };

  const moveFilm = (from: number, to: number) => {
    if (to < 0 || to >= selectedFilmIds.length) return;
    setSelectedFilmIds(prev => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  if (loading) return <div style={{ fontSize: 13, color: token.muted }}>Loading…</div>;

  if (editing) {
    const manual = editing.sort_mode === 'ranked' || editing.sort_mode === 'custom';
    const orderedFilms = (() => {
      const byId = selectedFilmIds.map(id => films.find(f => f.id === id)).filter(Boolean) as FilmLite[];
      if (editing.sort_mode === 'a-z') return [...byId].sort((a, b) => a.title.localeCompare(b.title));
      if (editing.sort_mode === 'year_new' || editing.sort_mode === 'year_old') {
        const yearNum = (f: FilmLite) => parseInt(f.year, 10) || 0;
        return [...byId].sort((a, b) =>
          editing.sort_mode === 'year_old'
            ? yearNum(a) - yearNum(b) || a.title.localeCompare(b.title)
            : yearNum(b) - yearNum(a) || a.title.localeCompare(b.title));
      }
      return byId;
    })();
    const previewCover = editing.cover_url || orderedFilms[0]?.portrait || '';

    const editorPanel = (
      <div>
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Name</label>
          <input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 13, fontFamily: font.body, borderRadius: radius.md }} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Description</label>
          <textarea rows={3} value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md, resize: 'vertical' }} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Cover image</label>
          <CollectionCoverUpload value={editing.cover_url || ''} onChange={url => setEditing({ ...editing, cover_url: url })} />
        </div>

        <div className="ah-col-pair">
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Sort order</label>
            <select value={editing.sort_mode} onChange={e => setEditing({ ...editing, sort_mode: e.target.value as SortMode })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }}>
              {SORT_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: token.muted, cursor: 'pointer' }}>
              <Checkbox checked={editing.is_featured} onChange={v => setEditing({ ...editing, is_featured: v })} /> Featured collection
            </label>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', display: 'block' }}>Films ({selectedFilmIds.length})</label>
            {editing.sort_mode === 'ranked' && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: token.muted, textTransform: 'uppercase' }}>Ranked, #1 is first</span>}
            {editing.sort_mode === 'custom' && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: token.muted, textTransform: 'uppercase' }}>Curated, drag to order</span>}
            {(editing.sort_mode === 'a-z' || editing.sort_mode === 'year_new' || editing.sort_mode === 'year_old') && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: token.muted, textTransform: 'uppercase' }}>Sorted automatically</span>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
            {orderedFilms.map((f, fi) => (
              <div key={f.id}
                draggable={manual}
                onDragStart={() => setDragIdx(fi)}
                onDragOver={e => { if (manual && dragIdx !== null) e.preventDefault(); }}
                onDrop={e => { e.preventDefault(); if (manual && dragIdx !== null && dragIdx !== fi) { moveFilm(dragIdx, fi); setDragIdx(null); } }}
                onDragEnd={() => setDragIdx(null)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md, opacity: dragIdx === fi ? 0.5 : 1, transition: 'opacity 0.15s' }}>
                {editing.sort_mode === 'ranked' && (
                  <span style={{ width: 20, height: 20, borderRadius: '50%', background: alpha(token.text, 0.08), display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: token.text, flexShrink: 0 }}>{fi + 1}</span>
                )}
                {manual && <GripVertical size={12} color={token.muted} style={{ cursor: 'grab' }} />}
                <div style={{ width: 28, height: 38, overflow: 'hidden', borderRadius: radius.md, flexShrink: 0, background: token.surface }}>
                  {f.portrait && <img src={f.portrait} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                </div>
                <span style={{ fontSize: 12, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.title}</span>
                <span style={{ fontSize: 10, color: token.muted }}>{f.year}</span>
                {manual && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <button type="button" onClick={() => moveFilm(fi, fi - 1)} disabled={fi === 0} title="Move up" aria-label={`Move ${f.title} up`} style={{ background: 'none', border: 'none', cursor: fi === 0 ? 'default' : 'pointer', color: fi === 0 ? alpha(token.muted, 0.4) : token.muted, padding: 0, lineHeight: 1 }}><ChevronUp size={11} /></button>
                    <button type="button" onClick={() => moveFilm(fi, fi + 1)} disabled={fi === orderedFilms.length - 1} title="Move down" aria-label={`Move ${f.title} down`} style={{ background: 'none', border: 'none', cursor: fi === orderedFilms.length - 1 ? 'default' : 'pointer', color: fi === orderedFilms.length - 1 ? alpha(token.muted, 0.4) : token.muted, padding: 0, lineHeight: 1 }}><ChevronDown size={11} /></button>
                  </div>
                )}
                <button onClick={() => setSelectedFilmIds(prev => prev.filter(id => id !== f.id))} title={`Remove ${f.title}`} aria-label={`Remove ${f.title}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, background: 'none', border: 'none', cursor: 'pointer', color: control.danger }}><X size={13} /></button>
              </div>
            ))}
            {orderedFilms.length === 0 && (
              <div style={{ padding: '16px', textAlign: 'center', fontSize: 11, color: token.muted, border: `1px dashed ${control.fieldBorder}`, borderRadius: radius.md }}>No films yet. Add one below.</div>
            )}
          </div>
          <FilmSearchInput films={films.filter(f => !selectedFilmIds.includes(f.id))} value={null} onChange={id => { if (id) setSelectedFilmIds(prev => [...prev, id]); }} placeholder="Add film to collection…" />
        </div>

        {errorMsg && (
          <div role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.5)}`, color: control.danger, fontSize: 12, borderRadius: radius.md }}>{errorMsg}</div>
        )}

        <div style={{ display: 'flex', gap: 12 }}>
          <button onClick={saveCollection} disabled={!editing.name.trim() || saving} style={{ padding: '10px 24px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
            {saving ? 'Saving…' : 'Save collection'}
          </button>
          <button onClick={() => setEditing(null)} style={{ padding: '10px 24px', background: 'transparent', border: `1px solid ${alpha(token.text, 0.15)}`, cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, borderRadius: radius.md }}>Cancel</button>
          {saved && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: token.muted, fontFamily: font.body }}><Check size={12} /> Saved</span>}
        </div>
      </div>
    );

    const previewPanel = (
      <div>
        <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Live preview</div>
        <div style={{ maxWidth: 300, margin: '0 auto', border: `1px solid ${control.fieldBorder}`, background: token.bg, borderRadius: radius.md, overflow: 'hidden' }}>
          <div style={{ position: 'relative', aspectRatio: '2 / 3', overflow: 'hidden', background: token.surface }}>
            {previewCover ? (
              <img src={previewCover} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: `linear-gradient(180deg, ${token.surface}, #000)` }}>
                {orderedFilms.slice(0, 3).map((f, i) => (
                  <div key={f.id} style={{ width: 64, height: 96, overflow: 'hidden', border: `1px solid ${control.chrome}`, transform: i === 1 ? 'rotate(-4deg)' : i === 2 ? 'rotate(4deg)' : 'none', zIndex: 3 - i, boxShadow: `0 2px 8px ${alpha(token.bg, 0.4)}` }}>
                    {f.portrait && <img src={f.portrait} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  </div>
                ))}
                {orderedFilms.length === 0 && <span style={{ fontSize: 11, color: token.muted }}>No cover yet</span>}
              </div>
            )}
            <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(to top, ${alpha(token.bg, 0.85)} 0%, ${alpha(token.bg, 0.25)} 45%, transparent 65%)` }} />
            <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 6 }}>
              {editing.is_featured && <span style={{ fontSize: 9, padding: '3px 8px', background: alpha(token.apparatus, 0.85), color: token.text, borderRadius: radius.md, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Featured</span>}
              <span style={{ fontSize: 9, padding: '3px 8px', background: alpha(token.bg, 0.55), color: alpha(token.text, 0.8), border: `1px solid ${alpha(token.text, 0.12)}`, borderRadius: radius.md, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{SORT_BADGE[editing.sort_mode]}</span>
            </div>
            <div style={{ position: 'absolute', left: 14, right: 14, bottom: 14 }}>
              <div style={{ fontSize: 15, fontWeight: 700, fontFamily: font.display, color: token.text, marginBottom: 4 }}>{editing.name || 'Untitled collection'}</div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.text, textTransform: 'uppercase', marginBottom: 6 }}>{orderedFilms.length} films</div>
              <div style={{ fontSize: 11, color: alpha(token.text, 0.85), lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{editing.description || 'No description'}</div>
            </div>
          </div>
        </div>
        <p style={{ fontSize: 10, color: token.muted, marginTop: 10, lineHeight: 1.6 }}>Preview updates live as you edit. Ranked and Custom keep your order. A to Z and By Year sort automatically.</p>
      </div>
    );

    return (
      <div>
        <style>{`
          .ah-col-pair { display: grid; grid-template-columns: 1fr; gap: 16px; margin-bottom: 20px; }
          .ah-col-edit-grid { display: flex; flex-direction: column; gap: 20px; }
          .ah-col-preview { order: -1; }
          @media (min-width: 768px) {
            .ah-col-pair { grid-template-columns: 1fr 1fr; }
            .ah-col-edit-grid {
              display: grid;
              grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
              gap: 24px;
              align-items: start;
            }
            .ah-col-preview { order: 0; position: sticky; top: 32px; align-self: start; }
          }
        `}</style>
        <button onClick={() => setEditing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, padding: '4px 0', marginBottom: 20, minHeight: 24 }}>
          ← Back to Collections
        </button>
        <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 20 }}>{editing.id ? 'Edit collection' : 'New collection'}</h2>
        <div className="ah-col-edit-grid">
          <div>{editorPanel}</div>
          <div className="ah-col-preview">{previewPanel}</div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Collections</h2>
          <p style={{ fontSize: 13, color: token.muted, margin: 0 }}>Curated film collections shown across Home and Discover</p>
        </div>
        <button onClick={() => startEdit(null)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
          <Plus size={14} /> New Collection
        </button>
      </div>

      {errorMsg && (
        <div role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.5)}`, color: control.danger, fontSize: 12, borderRadius: radius.md }}>{errorMsg}</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
        {collections.map(col => {
          const firstFilm = films.find(f => f.id === col.film_ids?.[0]);
          const coverImg = col.cover_url || firstFilm?.portrait || '';
          return (
            <div key={col.id} style={{ position: 'relative', borderRadius: radius.md, overflow: 'hidden', border: `1px solid ${alpha(token.text, 0.06)}`, aspectRatio: '2 / 3', background: token.surface }}>
              <button onClick={() => startEdit(col)} aria-label={`Edit ${col.name}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}>
                {coverImg ? (
                  <img src={coverImg} alt="" loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, ${token.surface}, #000)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Film size={26} color={alpha(token.muted, 0.7)} />
                  </span>
                )}
                <span style={{ position: 'absolute', inset: 0, background: `linear-gradient(to top, ${alpha(token.bg, 0.88)} 0%, ${alpha(token.bg, 0.3)} 45%, transparent 65%)` }} />
              </button>
              <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 6, pointerEvents: 'none' }}>
                {col.is_featured && <span style={{ fontSize: 9, padding: '3px 8px', background: alpha(token.apparatus, 0.85), color: token.text, borderRadius: radius.md, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Featured</span>}
                <span style={{ fontSize: 9, padding: '3px 8px', background: alpha(token.bg, 0.55), color: alpha(token.text, 0.85), border: `1px solid ${alpha(token.text, 0.12)}`, borderRadius: radius.md, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{SORT_BADGE[col.sort_mode]}</span>
              </div>
              <div style={{ position: 'absolute', left: 14, right: 14, bottom: 12, pointerEvents: 'none' }}>
                <div style={{ fontSize: 15, fontWeight: 700, fontFamily: font.display, color: token.text, marginBottom: 3 }}>{col.name}</div>
                <div style={{ fontSize: 10, color: alpha(token.text, 0.85), marginBottom: 8, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{col.description || 'No description'}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10, color: token.text }}>{col.film_count || 0} films</span>
                  <button onClick={() => setPendingDelete(col)} title={`Delete ${col.name}`} aria-label={`Delete ${col.name}`} style={{ background: 'none', border: 'none', cursor: 'pointer', color: token.muted, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, pointerEvents: 'auto' }}><Trash2 size={13} /></button>
                </div>
              </div>
            </div>
          );
        })}
        {collections.length === 0 && (
          <div style={{ gridColumn: '1 / -1', border: `1px dashed ${control.fieldBorder}`, padding: '40px', textAlign: 'center', borderRadius: radius.md }}>
            <div style={{ fontSize: 13, color: token.muted, marginBottom: 12 }}>No collections yet</div>
            <button onClick={() => startEdit(null)} style={{ padding: '8px 18px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
              Create your first collection
            </button>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete collection"
        message={pendingDelete ? `Delete “${pendingDelete.name}”? The films stay in the catalogue. This cannot be undone.` : ''}
        confirmLabel="Delete"
        onConfirm={deleteCollection}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
