'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Search, Plus, Trash2, Save, X } from 'lucide-react';
import { token as t, font as f, alpha, control, radius } from '@/lib/tokens';

interface Person {
  id: number;
  name: string;
  bio: string;
  photo_url: string | null;
}

const card: CSSProperties = { background: t.surface, border: `1px solid ${alpha(t.text, 0.07)}`, borderRadius: radius.md, padding: 14 };
const lbl: CSSProperties = { fontSize: 9, letterSpacing: '0.12em', color: alpha(t.text, 0.35), textTransform: 'uppercase', display: 'block', marginBottom: 4 };
const inp: CSSProperties = { width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: t.text, fontSize: 12, fontFamily: f.body, borderRadius: radius.md, boxSizing: 'border-box' };
const ghostBtn: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: `1px solid ${alpha(t.muted, 0.4)}`, color: t.muted, padding: '9px 18px', fontFamily: f.body, fontSize: 12, fontWeight: 600, cursor: 'pointer', borderRadius: radius.md };
const primaryBtn: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 8, background: t.accent, color: t.bg, border: 'none', padding: '9px 18px', fontFamily: f.body, fontSize: 12, fontWeight: 700, cursor: 'pointer', borderRadius: radius.md, letterSpacing: '0.08em', textTransform: 'uppercase' };

const PAGE = 50;

async function fetchPeoplePage(supabase: any, qq: string, offset: number): Promise<Person[]> {
  let b = supabase.from('people').select('id, name, bio, photo_url').order('name');
  if (qq.trim()) b = b.ilike('name', `%${qq.trim()}%`);
  const { data } = await b.range(offset, offset + PAGE - 1);
  return data || [];
}

async function countPeople(supabase: any, qq: string): Promise<number> {
  let b = supabase.from('people').select('id', { count: 'exact', head: true });
  if (qq.trim()) b = b.ilike('name', `%${qq.trim()}%`);
  const { count } = await b;
  return count || 0;
}

export default function PeopleView() {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Person | 'new' | null>(null);
  const [draft, setDraft] = useState({ name: '', photo_url: '', bio: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<Person | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [total, setTotal] = useState(0);
  const searchDeb = useRef<ReturnType<typeof setTimeout> | null>(null);
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const refresh = async (reset: boolean, query: string) => {
    const supabase = await supabasePromise;
    const offset = reset ? 0 : people.length;
    const page = await fetchPeoplePage(supabase, query, offset);
    setTotal(await countPeople(supabase, query));
    setPeople(reset ? page : [...people, ...page]);
    setHasMore(page.length === PAGE);
    setLoading(false);
    setLoadingMore(false);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const supabase = await supabasePromise;
      const page = await fetchPeoplePage(supabase, '', 0);
      if (active) {
        setTotal(await countPeople(supabase, ''));
        setPeople(page);
        setHasMore(page.length === PAGE);
        setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const loadMore = () => { setLoadingMore(true); refresh(false, q); };

  const onSearch = (val: string) => {
    setQ(val);
    if (searchDeb.current) clearTimeout(searchDeb.current);
    searchDeb.current = setTimeout(() => refresh(true, val), 250);
  };

  const startNew = () => { setDraft({ name: '', photo_url: '', bio: '' }); setEditing('new'); setError(''); };
  const startEdit = (p: Person) => { setDraft({ name: p.name, photo_url: p.photo_url || '', bio: p.bio || '' }); setEditing(p); setError(''); };

  const save = async () => {
    const name = draft.name.trim();
    if (!name) { setError('Name is required.'); return; }
    setSaving(true); setError('');
    const supabase = await supabasePromise;
    try {
      const payload = { name, bio: draft.bio.trim(), photo_url: draft.photo_url.trim() || null };
      if (editing === 'new') {
        const { error: e } = await (supabase.from('people') as any).insert(payload);
        if (e) throw e;
      } else if (editing) {
        const { error: e } = await (supabase.from('people') as any).update(payload).eq('id', editing.id);
        if (e) throw e;
      }
      setEditing(null); setSaving(false); refresh(true, '');
    } catch (err: any) {
      setError(String(err?.code) === '23505' ? 'That name already exists.' : (err?.message || 'Failed to save.'));
      setSaving(false);
    }
  };

  const doDelete = async () => {
    if (!confirming) return;
    const supabase = await supabasePromise;
    await (supabase.from('people') as any).delete().eq('id', confirming.id);
    setConfirming(null); refresh(true, '');
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 10, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Content</div>
          <h2 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 24, margin: 0 }}>People</h2>
          <div style={{ fontSize: 12, color: alpha(t.text, 0.4), marginTop: 4 }}>Cast &amp; crew — name, photo and bio live here once, then flow to film credits and the Filmmaker Highlight.</div>
        </div>
        <button onClick={startNew} style={primaryBtn}><Plus size={13} /> Add person</button>
      </div>

      <div style={{ marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: 420 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: alpha(t.text, 0.35) }} />
          <input value={q} onChange={e => onSearch(e.target.value)} placeholder="Search people…" style={{ ...inp, paddingLeft: 32 }} />
        </div>
        <span style={{ fontFamily: f.mono, fontSize: 11, color: alpha(t.text, 0.35) }}>{total} person{total === 1 ? '' : 's'}</span>
      </div>
      {loading ? (
        <div style={{ fontSize: 13, color: alpha(t.text, 0.4) }}>Loading…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {people.map(p => (
            <div key={p.id} style={{ ...card, display: 'flex', alignItems: 'center', gap: 14 }}>
              {p.photo_url ? (
                <img src={p.photo_url} alt="" style={{ width: 44, height: 44, borderRadius: radius.md, objectFit: 'cover', flexShrink: 0 }} />
              ) : (
                <span style={{ width: 44, height: 44, borderRadius: radius.md, background: alpha(t.muted, 0.2), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: alpha(t.text, 0.5), flexShrink: 0 }}>{p.name.slice(0, 2).toUpperCase()}</span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{p.name}</div>
                <div style={{ fontSize: 12, color: alpha(t.text, 0.4), lineHeight: 1.5, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.bio || 'No bio yet'}</div>
              </div>
              <button onClick={() => startEdit(p)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: `1px solid ${alpha(t.muted, 0.25)}`, borderRadius: radius.md, padding: '6px 12px', cursor: 'pointer', color: alpha(t.text, 0.6), fontSize: 11, fontFamily: f.body }}>Edit</button>
              <button onClick={() => setConfirming(p)} title="Delete" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, background: 'transparent', border: `1px solid ${alpha(t.muted, 0.25)}`, borderRadius: radius.md, cursor: 'pointer', color: alpha(t.text, 0.4) }}><Trash2 size={13} /></button>
            </div>
          ))}
          {people.length === 0 && <div style={{ fontSize: 12, color: alpha(t.text, 0.25), textAlign: 'center', padding: 40 }}>No people match.</div>}
          {hasMore && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button onClick={loadMore} disabled={loadingMore} style={ghostBtn}>{loadingMore ? 'Loading…' : 'Load more'}</button>
            </div>
          )}
        </div>
      )}

      {editing && (
        <div style={{ position: 'fixed', inset: 0, background: alpha(t.bg, 0.7), display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60, padding: 16 }}>
          <div style={{ ...card, width: '100%', maxWidth: 480, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{editing === 'new' ? 'Add person' : 'Edit person'}</div>
              <button onClick={() => setEditing(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: alpha(t.text, 0.5) }}><X size={16} /></button>
            </div>
            {error && <div style={{ padding: '10px 14px', background: control.dangerBg, border: `1px solid ${control.danger}`, color: control.danger, fontSize: 12, marginBottom: 12 }}>{error}</div>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={lbl}>Name</label>
                <input value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} style={inp} placeholder="e.g. Christopher Nolan" />
              </div>
              <div>
                <label style={lbl}>Photo URL</label>
                <input value={draft.photo_url} onChange={e => setDraft(d => ({ ...d, photo_url: e.target.value }))} style={inp} placeholder="/assets/… or https://…" />
              </div>
              <div>
                <label style={lbl}>Bio</label>
                <textarea value={draft.bio} onChange={e => setDraft(d => ({ ...d, bio: e.target.value }))} rows={4} style={{ ...inp, resize: 'vertical', lineHeight: 1.5 }} placeholder="A specific, concrete bio — not generic praise." />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button onClick={() => setEditing(null)} style={ghostBtn}>Cancel</button>
              <button onClick={save} disabled={saving} style={primaryBtn}><Save size={13} /> {saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {confirming && (
        <div style={{ position: 'fixed', inset: 0, background: alpha(t.bg, 0.7), display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60, padding: 16 }}>
          <div style={{ ...card, width: '100%', maxWidth: 440, padding: 20 }}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Delete {confirming.name}?</div>
            <p style={{ fontSize: 12, lineHeight: 1.6, color: alpha(t.text, 0.5), margin: 0 }}>
              This removes the person and their cast/crew credits across all films. This can&apos;t be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button onClick={() => setConfirming(null)} style={ghostBtn}>Cancel</button>
              <button onClick={doDelete} style={primaryBtn}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
