'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, GripVertical, Plus, Save, Trash2 } from 'lucide-react';
import PeoplePicker from '@/components/wizard/PeoplePicker';
import { Switch } from '@/components/ui/Selection';
import { ConfirmModal } from '@/components/ui/Modal';
import { clearCache } from '@/lib/films';
import { token, font, alpha, control, radius } from '@/lib/tokens';
import { useIsMobile, FilmPicker, FilmSearchInput, ThemesEditor, sectionInput, type FilmLite, type SectionDraft } from './adminEditors';
import { FEATURED_ROW_KEY } from '@/lib/discover';

const ROW_COLUMNS = 'id,key,title,eyebrow,source,section_type,meta,film_ids,enabled,sort_order,placement';

export type Placement = 'home' | 'discover';

export function RowsEditor({ placement, films, heading, description, featured = false }: { placement: Placement; films: FilmLite[]; heading: string; description: string; featured?: boolean }) {
  const [sections, setSections] = useState<SectionDraft[]>([]);
  const [featuredId, setFeaturedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [saved, setSaved] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SectionDraft | null>(null);
  const isMobile = useIsMobile();
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const patch = (key: string, upd: (s: SectionDraft) => SectionDraft) =>
    setSections(prev => prev.map(s => s.key === key ? upd(s) : s));

  const load = async () => {
    const supabase = await supabasePromise;
    const { data, error } = await (supabase.from('editorial_sections') as any)
      .select(ROW_COLUMNS).eq('placement', placement).order('sort_order');
    if (error) setErrorMsg(error.message);
    if (data) {
      const rows = data.map((r: Record<string, unknown>) => ({
        id: Number(r.id),
        key: String(r.key),
        title: String(r.title || ''),
        eyebrow: String(r.eyebrow || ''),
        source: r.source === 'algorithm' ? 'algorithm' : 'curated',
        section_type: (r.section_type === 'themes' || r.section_type === 'director' ? r.section_type : 'row'),
        meta: (r.meta as Record<string, unknown>) || {},
        film_ids: Array.isArray(r.film_ids) ? (r.film_ids as number[]) : [],
        enabled: r.enabled !== false,
        sort_order: Number(r.sort_order || 0),
      })) as SectionDraft[];
      if (featured) {
        // The front door is one film, not a rail: it lives on its own row so it
        // has somewhere to persist, but it never appears in the rail list.
        const frontRow = rows.find(r => r.key === FEATURED_ROW_KEY);
        const id = Number(frontRow?.meta?.featured_film_id);
        setFeaturedId(Number.isFinite(id) && id > 0 ? id : null);
        setSections(rows.filter(r => r.key !== FEATURED_ROW_KEY));
      } else {
        setSections(rows);
      }
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    setSaving(true);
    setErrorMsg('');
    const supabase = await supabasePromise;
    const payloads: Record<string, unknown>[] = sections.map((s, i) => ({
      key: s.key, title: s.title, eyebrow: s.eyebrow, source: s.source, section_type: s.section_type,
      meta: s.meta, film_ids: s.film_ids, enabled: s.enabled, sort_order: i + 1, placement,
    }));
    if (featured) {
      if (featuredId === null) {
        // Clearing the pick removes the row instead of writing `null` into it:
        // an empty front door is not content, it is the absence of a pick, and
        // /browse already falls back to the newest Arthouse Original.
        const { error: clearError } = await (supabase.from('editorial_sections') as any)
          .delete()
          .eq('key', FEATURED_ROW_KEY);
        if (clearError) {
          setErrorMsg(clearError.message);
          setSaving(false);
          return;
        }
      } else {
        payloads.push({
          key: FEATURED_ROW_KEY,
          title: 'Front door',
          eyebrow: 'Front door',
          source: 'curated',
          section_type: 'row',
          meta: { featured_film_id: featuredId },
          film_ids: [],
          enabled: true,
          sort_order: 0,
          placement,
        });
      }
    }
    const { error } = await (supabase.from('editorial_sections') as any).upsert(payloads, { onConflict: 'key' });
    if (error) {
      setErrorMsg(error.message);
      setSaving(false);
      return;
    }
    clearCache();
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    load();
  };

  const addRow = () => {
    setSections(prev => [...prev, {
      id: null,
      key: `${placement}-row-${Date.now().toString(36)}`,
      title: '',
      eyebrow: '',
      source: 'curated',
      section_type: 'row',
      meta: {},
      film_ids: [],
      enabled: true,
      sort_order: prev.length + 1,
    }]);
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sections.length) return;
    setSections(prev => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((s, i) => ({ ...s, sort_order: i + 1 }));
    });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.id) {
      const supabase = await supabasePromise;
      // `.select('id')` so a 0-row delete cannot masquerade as success: Supabase
      // answers 204 with no error when RLS filters the row out, which is how a
      // row can vanish from this list and still be there on the next load.
      const { data, error } = await (supabase.from('editorial_sections') as any)
        .delete()
        .eq('id', pendingDelete.id)
        .select('id');
      if (error) { setErrorMsg(error.message); setPendingDelete(null); return; }
      if (!Array.isArray(data) || data.length === 0) {
        setErrorMsg('That row could not be removed — the database refused the delete.');
        setPendingDelete(null);
        return;
      }
      clearCache();
    }
    setSections(prev => prev.filter(s => s.key !== pendingDelete.key).map((s, i) => ({ ...s, sort_order: i + 1 })));
    setPendingDelete(null);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 18, fontFamily: font.display, fontWeight: 800, color: token.text }}>{heading}</div>
          <div style={{ fontSize: 11, color: token.muted, fontFamily: font.body, marginTop: 2 }}>{description}</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={addRow} disabled={saving || loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: `1px dashed ${alpha(token.text, 0.3)}`, color: token.text, padding: '9px 18px', fontFamily: font.body, fontSize: 12, fontWeight: 700, cursor: 'pointer', borderRadius: radius.md, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            <Plus size={13} /> Add row
          </button>
          <button onClick={save} disabled={saving || loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: token.accent, color: token.bg, border: 'none', padding: '9px 18px', fontFamily: font.body, fontSize: 12, fontWeight: 700, cursor: 'pointer', borderRadius: radius.md, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            <Save size={13} /> {saving ? 'Saving…' : saved ? 'Saved' : 'Save all'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" style={{ padding: '10px 14px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.4)}`, color: control.danger, fontSize: 12, fontFamily: font.body, marginBottom: 16, borderRadius: radius.md }}>{errorMsg}</div>
      )}

      {featured && !loading && (
        <div style={{ background: token.surface, border: `1px solid ${alpha(token.text, 0.07)}`, borderRadius: radius.md, padding: 18, marginBottom: 16 }}>
          <div style={{ fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.text, fontWeight: 700, fontFamily: font.body, marginBottom: 6 }}>
            Front door
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: token.muted, fontFamily: font.body, lineHeight: 1.5, maxWidth: 560 }}>
            The one film at the top of Discover. Leave it empty and the page falls back to the newest Arthouse Original.
          </p>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 220, maxWidth: 320 }}>
              <FilmSearchInput films={films} value={featuredId} onChange={setFeaturedId} placeholder="Choose the front-door film…" />
            </div>
            {featuredId !== null && (
              <button onClick={() => setFeaturedId(null)} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 28, padding: '6px 12px', background: 'transparent', border: `1px solid ${alpha(token.muted, 0.4)}`, color: token.muted, fontFamily: font.body, fontSize: 11, cursor: 'pointer', borderRadius: radius.md }}>
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <div style={{ width: 14, height: 14, borderRadius: '50%', border: `2px solid ${alpha(token.text, 0.3)}`, borderTopColor: token.text, animation: 'spin 0.7s linear infinite' }} />
        </div>
      ) : sections.length === 0 ? (
        <div style={{ border: `1px dashed ${control.fieldBorder}`, padding: '48px 32px', textAlign: 'center', borderRadius: radius.md, fontSize: 13, color: token.muted }}>
          No rows yet — add one to place it on the page.
        </div>
      ) : (
        sections.map((s, index) => {
          const isSystem = Boolean(s.meta.system);
          return (
            <div key={s.key} style={{ background: token.surface, border: `1px solid ${alpha(token.text, 0.07)}`, borderRadius: radius.md, padding: 18, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.text, fontWeight: 700, fontFamily: font.body }}>
                      {isSystem ? 'System' : s.section_type === 'director' ? 'Filmmaker Spotlight' : s.section_type} · {s.source === 'algorithm' ? 'ALGORITHM' : 'CURATED'}
                    </span>
                    {isSystem && <span style={{ fontSize: 9, color: token.muted, fontFamily: font.body }}>Content is automatic</span>}
                  </div>
                  <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Eyebrow</label>
                  <input value={s.eyebrow || ''} onChange={e => patch(s.key, x => ({ ...x, eyebrow: e.target.value }))} style={{ ...sectionInput, marginBottom: 10 }} placeholder="e.g. From the Vault" />
                  <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Title</label>
                  <input value={s.title} onChange={e => patch(s.key, x => ({ ...x, title: e.target.value }))} style={sectionInput} placeholder="Section title" />
                  {isSystem && (
                    <>
                      <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', display: 'block', margin: '10px 0 4px' }}>Note</label>
                      <input value={String(s.meta.note || '')} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, note: e.target.value } }))} style={sectionInput} placeholder="Short supporting line" />
                    </>
                  )}
                  {s.source === 'algorithm' && (
                    <div style={{ marginTop: 8, fontSize: 11, lineHeight: 1.5, color: token.text, fontFamily: font.body }}>
                      Algorithm rows must be visibly labeled in the eyebrow — never presented as a curator&apos;s pick.
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {!isSystem && s.section_type !== 'director' && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => patch(s.key, x => ({ ...x, source: 'curated' }))} style={{ padding: '5px 10px', background: s.source === 'curated' ? token.accent : alpha(token.text, 0.05), border: `1px solid ${control.chrome}`, borderRadius: radius.md, cursor: 'pointer', color: s.source === 'curated' ? token.bg : token.muted, fontSize: 11, fontWeight: 700, fontFamily: font.body }}>Curated</button>
                      <button onClick={() => patch(s.key, x => ({ ...x, source: 'algorithm' }))} style={{ padding: '5px 10px', background: s.source === 'algorithm' ? token.accent : alpha(token.text, 0.05), border: `1px solid ${control.chrome}`, borderRadius: radius.md, cursor: 'pointer', color: s.source === 'algorithm' ? token.bg : token.muted, fontSize: 11, fontWeight: 700, fontFamily: font.body }}>Algorithm</button>
                    </div>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: s.enabled ? token.text : token.muted, fontWeight: 700, fontFamily: font.body }}>{s.enabled && <span style={{ width: 6, height: 6, borderRadius: '50%', background: token.apparatus }} />}{s.enabled ? 'LIVE' : 'HIDDEN'}</span>
                  <Switch on={s.enabled} ariaLabel={`Show ${s.title || s.key} on the homepage`} onChange={() => patch(s.key, x => ({ ...x, enabled: !x.enabled }))} />
                  <button onClick={() => move(index, -1)} disabled={index === 0} title="Move up" aria-label={`Move ${s.title || s.key} up`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, background: 'transparent', border: `1px solid ${alpha(token.muted, 0.25)}`, borderRadius: radius.md, cursor: index === 0 ? 'default' : 'pointer', color: index === 0 ? alpha(token.muted, 0.4) : token.muted }}><GripVertical size={13} style={{ transform: 'rotate(90deg)' }} /></button>
                  <button onClick={() => move(index, 1)} disabled={index === sections.length - 1} title="Move down" aria-label={`Move ${s.title || s.key} down`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, background: 'transparent', border: `1px solid ${alpha(token.muted, 0.25)}`, borderRadius: radius.md, cursor: index === sections.length - 1 ? 'default' : 'pointer', color: index === sections.length - 1 ? alpha(token.muted, 0.4) : token.muted }}><GripVertical size={13} style={{ transform: 'rotate(90deg)' }} /></button>
                  {!isSystem && (
                    <button onClick={() => setPendingDelete(s)} title="Delete row" aria-label={`Delete ${s.title || s.key}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, background: 'transparent', border: `1px solid ${alpha(token.muted, 0.25)}`, borderRadius: radius.md, cursor: 'pointer', color: token.muted }}><Trash2 size={13} /></button>
                  )}
                </div>
              </div>

              {!isSystem && s.section_type === 'row' && (
                <FilmPicker label="Films in rail" ids={s.film_ids} onIds={ids => patch(s.key, x => ({ ...x, film_ids: ids }))} films={films} />
              )}

              {!isSystem && s.section_type === 'themes' && (
                <ThemesEditor section={s} onChange={upd => patch(s.key, () => upd)} films={films} />
              )}

              {s.section_type === 'director' && (
                <>
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ fontSize: 11, color: token.muted, fontFamily: font.body, marginBottom: 6 }}>Filmmaker (search the People library)</div>
                    <PeoplePicker
                      value={String(s.meta.name || '')}
                      onChange={(name) => patch(s.key, x => ({ ...x, meta: { ...x.meta, name } }))}
                      onPick={(p) => patch(s.key, x => ({ ...x, meta: { ...x.meta, person_id: p ? p.id : null, name: p ? p.name : x.meta.name } }))}
                      placeholder="Search a filmmaker…"
                    />
                    <div style={{ fontSize: 10, lineHeight: 1.5, color: token.muted, fontFamily: font.body, marginTop: 6 }}>
                      Bio, photo, role, location and featured films come from the person profile when the fields below are blank. Manual overrides always win.{' '}
                      <Link href={s.meta.person_id ? `/admin/people/${s.meta.person_id}?returnTo=${encodeURIComponent('/admin/homepage')}` : '/admin/people'} style={{ color: token.text, textDecoration: 'underline' }}>
                        {s.meta.person_id ? 'Open person' : 'Edit the person profile'}
                      </Link>.
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12, marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: 11, color: token.muted, fontFamily: font.body, marginBottom: 6 }}>Role(s)</div>
                      <input value={String(s.meta.role || '')} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, role: e.target.value } }))} style={sectionInput} placeholder="Blank = from person profile" />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: token.muted, fontFamily: font.body, marginBottom: 6 }}>Location</div>
                      <input value={String(s.meta.location || '')} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, location: e.target.value } }))} style={sectionInput} placeholder="Blank = place of birth" />
                    </div>
                  </div>
                  <FilmPicker label="Featured films" ids={s.film_ids} onIds={ids => patch(s.key, x => ({ ...x, film_ids: ids }))} films={films} />
                </>
              )}
            </div>
          );
        })
      )}

      {saved && (
        <div style={{ position: 'fixed', bottom: 24, right: 24, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 16px', background: token.surface, border: `1px solid ${alpha(token.apparatus, 0.5)}`, color: token.text, fontSize: 12, borderRadius: radius.md, zIndex: 60 }}>
          <Check size={13} color={token.apparatus} /> Saved
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete row"
        message={pendingDelete ? `Delete “${pendingDelete.title || pendingDelete.key}” from ${placement === 'home' ? 'the homepage' : 'Discover'}? This cannot be undone.` : ''}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}

export default function HomepageRowsEditor({ films }: { films: FilmLite[] }) {
  return <RowsEditor placement="home" films={films} heading="Homepage Sections" description="Editorial rails rendered on /dashboard, ordered top to bottom." />;
}
