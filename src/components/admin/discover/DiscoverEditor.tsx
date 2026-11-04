'use client';

/**
 * Admin → Content → Discover.
 *
 * The old surface was `RowsEditor` — the Homepage editor with a `featured` flag —
 * and it exposed controls `/browse` never reads (Title, Curated/Algorithm,
 * `section_type`) while hiding the ones it does (the gold rule, the front-door
 * caption, which films a door renders at all). This editor is the page instead:
 * the same five sections in the same order, with the admin-owned ones editable
 * and the code-owned ones stated.
 *
 * Everything a preview claims comes from the same module the page uses
 * (`src/lib/discoverRules.ts`) against the same catalogue the page can see
 * (`isPubliclyVisible`), so a preview cannot disagree with `/browse`.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Plus, Save } from 'lucide-react';
import { ConfirmModal } from '@/components/ui/Modal';
import { clearCache } from '@/lib/films';
import { FEATURED_ROW_KEY } from '@/lib/discover';
import {
  DEFAULT_DOORS,
  buildDoorPool,
  doorKind,
  hasRule,
  resolveDoorFilms,
  type DoorKind,
} from '@/lib/discoverRules';
import { alpha, control, font, radius, token } from '@/lib/tokens';
import { useIsMobile, type FilmLite } from '../adminEditors';
import { changeCount, fingerprint, isPubliclyVisible, type DoorDraft, type FrontDoorDraft } from './draft';
import FrontDoorCard, { frontDoorWarning } from './FrontDoorCard';
import DoorCard from './DoorCard';
import CodeOwnedDoor from './CodeOwnedDoor';

const ROW_COLUMNS = 'id,key,title,eyebrow,meta,film_ids,enabled,sort_order,placement';

interface CollectionLite { id: number; name: string; filmCount: number }
interface EssayLite { id: number; title: string }

const heading: React.CSSProperties = {
  margin: 0,
  fontFamily: font.display,
  fontWeight: 800,
  fontSize: 24,
  color: token.text,
};

const sectionRule: React.CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: 12,
  flexWrap: 'wrap',
  margin: '26px 0 12px',
  paddingTop: 14,
  borderTop: `1px solid ${alpha(token.text, 0.07)}`,
};

const sectionTitle: React.CSSProperties = {
  margin: 0,
  fontFamily: font.mono,
  fontSize: 10.5,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  color: token.text,
};

const quietButton: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  minHeight: 28,
  padding: '6px 12px',
  background: 'transparent',
  border: `1px dashed ${alpha(token.text, 0.3)}`,
  borderRadius: radius.md,
  color: token.text,
  fontFamily: font.body,
  fontSize: 11,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  cursor: 'pointer',
};

export default function DiscoverEditor({ films }: { films: FilmLite[] }) {
  const isMobile = useIsMobile();

  const [doors, setDoors] = useState<DoorDraft[]>([]);
  const [front, setFront] = useState<FrontDoorDraft>({ id: null, filmId: null, blurb: '', note: '', meta: {} });
  const [goldKey, setGoldKey] = useState<string | null>(null);
  const [baseline, setBaseline] = useState('');
  const [deleted, setDeleted] = useState<{ id: number; label: string }[]>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pendingDelete, setPendingDelete] = useState<DoorDraft | null>(null);
  const [collections, setCollections] = useState<CollectionLite[]>([]);
  const [essays, setEssays] = useState<EssayLite[]>([]);

  /**
   * The catalogue as `/browse` sees it. The admin list is wider (drafts,
   * scheduled and unpublished films), and every count and preview has to be
   * taken from this narrower set or the editor promises doors that render empty.
   */
  const publicFilms = useMemo(() => films.filter(f => isPubliclyVisible(f)), [films]);
  const filmsById = useMemo(() => new Map(films.map(f => [f.id, f])), [films]);
  const doorPool = useMemo(() => buildDoorPool(publicFilms), [publicFilms]);

  const load = useCallback(async () => {
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();

    const [sectionsRes, collectionsRes, articlesRes] = await Promise.all([
      (supabase.from('editorial_sections'))
        .select(ROW_COLUMNS)
        .eq('placement', 'discover')
        .order('sort_order'),
      (supabase.from('collections'))
        .select('id,name,film_collections(film_id)')
        .order('name'),
      (supabase.from('articles'))
        .select('id,title,related_film_id,published')
        .eq('published', true)
        .not('related_film_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    if (sectionsRes.error) setErrorMsg(sectionsRes.error.message);

    const rows = ((sectionsRes.data || []) as Record<string, unknown>[]).map(r => ({
      id: Number(r.id),
      key: String(r.key),
      title: String(r.title || ''),
      eyebrow: String(r.eyebrow || ''),
      meta: ((r.meta as Record<string, unknown>) || {}) as Record<string, unknown>,
      filmIds: Array.isArray(r.film_ids) ? (r.film_ids as number[]).map(Number) : [],
      enabled: r.enabled !== false,
      sortOrder: Number(r.sort_order || 0),
    }));

    const frontRow = rows.find(r => r.key === FEATURED_ROW_KEY);
    const doorRows = rows.filter(r => r.key !== FEATURED_ROW_KEY);

    const nextFront: FrontDoorDraft = {
      id: frontRow ? frontRow.id : null,
      filmId: frontRow && Number.isFinite(Number(frontRow.meta.featured_film_id))
        ? Number(frontRow.meta.featured_film_id)
        : null,
      blurb: String(frontRow?.meta.blurb || ''),
      note: String(frontRow?.meta.note || ''),
      meta: frontRow?.meta || {},
    };

    const nextDoors: DoorDraft[] = doorRows.map(r => ({
      id: r.id,
      key: r.key,
      label: r.eyebrow || r.title,
      note: String(r.meta.note || ''),
      filmIds: r.filmIds,
      enabled: r.enabled,
      meta: r.meta,
    }));

    const nextGold = nextDoors.find(d => d.meta.accent === 'gold')?.key ?? null;

    setDoors(nextDoors);
    setFront(nextFront);
    setGoldKey(nextGold);
    setBaseline(fingerprint(nextDoors, nextFront, nextGold));
    setDeleted([]);
    setErrors({});
    setLoadedOnce(true);

    const publicIds = new Set(publicFilms.map(f => f.id));
    if (Array.isArray(collectionsRes.data)) {
      setCollections(
        (collectionsRes.data as Record<string, unknown>[])
          .map(c => {
            const links = (c.film_collections as { film_id: number }[] | null) || [];
            return {
              id: Number(c.id),
              name: String(c.name || 'Untitled collection'),
              filmCount: links.filter(l => publicIds.has(Number(l.film_id))).length,
            };
          })
          .filter(c => c.filmCount > 0),
      );
    }
    if (Array.isArray(articlesRes.data)) {
      const seen = new Set<string>();
      setEssays(
        (articlesRes.data as Record<string, unknown>[])
          .filter(a => publicIds.has(Number(a.related_film_id)))
          .filter(a => {
            const t = String(a.title || '').toLowerCase();
            if (!t || seen.has(t)) return false;
            seen.add(t);
            return true;
          })
          .map(a => ({ id: Number(a.id), title: String(a.title || '') })),
      );
    }

    setLoading(false);
  }, [publicFilms]);

  useEffect(() => {
    // Wrapped in an async IIFE so the effect body itself writes no state — the
    // load's own `setState`s land after its awaits. Same shape as /browse's loader.
    void (async () => { await load(); })();
  }, [load]);

  const current = fingerprint(doors, front, goldKey);
  const dirty = loadedOnce && current !== baseline;
  const changes = dirty ? changeCount(doors, front, goldKey, baseline) : 0;

  // The admin shell has no navigation blocker, so closing the tab mid-edit would
  // lose the draft silently. Only armed while the draft actually differs.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  /**
   * A validation message describes the draft at the moment Save was pressed.
   * Once the draft changes it is stale — the deleted door it pointed at may be
   * gone — so any edit clears the block and the next Save re-checks from scratch.
   */
  const clearAlerts = () => {
    setErrorMsg('');
    setErrors({});
  };

  const patchDoor = (key: string, patch: Partial<DoorDraft>) => {
    clearAlerts();
    setDoors(prev => prev.map(d => (d.key === key ? { ...d, ...patch } : d)));
  };

  const moveDoor = (key: string, dir: -1 | 1) => {
    clearAlerts();
    setDoors(prev => {
      const index = prev.findIndex(d => d.key === key);
      const target = index + dir;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const addDoor = () => {
    clearAlerts();
    setDoors(prev => [
      ...prev,
      {
        id: null,
        key: `discover-row-${Date.now().toString(36)}`,
        label: '',
        note: '',
        filmIds: [],
        enabled: true,
        meta: {},
      },
    ]);
  };

  const addDefaultDoors = () => {
    clearAlerts();
    setDoors(
      DEFAULT_DOORS.map(r => ({
        id: null,
        key: r.key,
        label: r.label,
        note: r.note,
        filmIds: [],
        enabled: true,
        meta: {},
      })),
    );
  };

  const requestDelete = (door: DoorDraft) => setPendingDelete(door);

  const confirmDelete = () => {
    if (!pendingDelete) return;
    const door = pendingDelete;
    if (door.id !== null) setDeleted(prev => [...prev, { id: door.id!, label: door.label || door.key }]);
    setDoors(prev => prev.filter(d => d.key !== door.key));
    if (goldKey === door.key) setGoldKey(null);
    clearAlerts();
    setPendingDelete(null);
  };

  const validate = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const door of doors) {
      if (!door.label.trim()) {
        out[door.key] = 'This door needs a label — the page prints it above the rail.';
        continue;
      }
      if (doorKind(door.key) !== 'films') continue;
      const inRuleMode = hasRule(door.key) && door.filmIds.length === 0;
      if (inRuleMode) continue;
      const visible = door.filmIds
        .map(id => filmsById.get(id))
        .filter((f): f is NonNullable<typeof f> => Boolean(f))
        .filter(f => isPubliclyVisible(f));
      if (visible.length === 0) {
        out[door.key] = door.filmIds.length === 0
          ? 'Add at least one film. An empty door is dropped from the page.'
          : 'None of these films is visible on the public page, so this door would be dropped.';
      }
    }
    return out;
  };

  const save = async () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setErrorMsg('Some doors would not render. Fix the highlighted doors, or delete them.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();

    // Deletions first, so a re-keyed door cannot collide on the unique key while
    // the old row still exists.
    for (const row of deleted) {
      // `.select('id')` so a 0-row delete cannot masquerade as success: Supabase
      // answers 204 with no error when RLS filters the row out, which is exactly
      // how a row vanishes from this list and is still there on the next load.
      const { data, error } = await (supabase.from('editorial_sections'))
        .delete()
        .eq('id', row.id)
        .select('id');
      if (error) {
        setErrorMsg(error.message);
        setSaving(false);
        return;
      }
      if (!Array.isArray(data) || data.length === 0) {
        setErrorMsg(`“${row.label}” could not be removed — the database refused the delete.`);
        setSaving(false);
        return;
      }
    }

    // A cleared front door is the absence of a decision, not empty content: the
    // page falls back to the newest Arthouse Original, so the row goes away.
    if (front.filmId === null && front.id !== null) {
      const { data, error } = await (supabase.from('editorial_sections'))
        .delete()
        .eq('id', front.id)
        .select('id');
      if (error) {
        setErrorMsg(error.message);
        setSaving(false);
        return;
      }
      if (!Array.isArray(data) || data.length === 0) {
        setErrorMsg('The front door could not be cleared — the database refused the delete.');
        setSaving(false);
        return;
      }
    }

    const payloads: Record<string, unknown>[] = doors.map((door, index) => {
      const meta: Record<string, unknown> = { ...door.meta, note: door.note };
      if (goldKey === door.key) meta.accent = 'gold';
      else delete meta.accent;
      return {
        key: door.key,
        title: door.label,
        eyebrow: door.label,
        source: 'curated',
        section_type: 'row',
        meta,
        film_ids: door.filmIds,
        enabled: door.enabled,
        sort_order: index + 1,
        placement: 'discover',
      };
    });

    if (front.filmId !== null) {
      payloads.push({
        key: FEATURED_ROW_KEY,
        title: 'Front door',
        eyebrow: 'Front door',
        source: 'curated',
        section_type: 'row',
        meta: {
          ...front.meta,
          featured_film_id: front.filmId,
          blurb: front.blurb,
          note: front.note,
        },
        film_ids: [],
        enabled: true,
        sort_order: 0,
        placement: 'discover',
      });
    }

    // This repo's hand-written `Database` type declares no `Relationships`, so
    // supabase-js resolves a keyed upsert on `editorial_sections` to `never[]`.
    // Narrowing the writer to the one call signature keeps the payload typed
    // instead of casting the client (same reason `WatchProgressClient` exists).
    const writer = supabase.from('editorial_sections') as unknown as {
      upsert: (
        rows: Record<string, unknown>[],
        options: { onConflict: string },
      ) => Promise<{ error: { message: string } | null }>;
    };

    const { error } = await writer.upsert(payloads, { onConflict: 'key' });
    if (error) {
      setErrorMsg(error.message);
      setSaving(false);
      return;
    }

    // The page's editorial read is cached server-side; drop it so /browse shows
    // the save immediately rather than on the next deployment.
    clearCache();
    setSaving(false);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
    await load();
  };

  const discard = () => {
    setErrors({});
    setErrorMsg('');
    void load();
  };

  /* ---------------------------------------------------------------- derived */

  const frontFilm = front.filmId !== null ? filmsById.get(front.filmId) ?? null : null;
  const fallbackFilm = publicFilms.find(f => f.arthouse) ?? newestRelease(publicFilms) ?? null;
  const frontWarning = frontDoorWarning(frontFilm, {
    title: fallbackFilm?.title ?? null,
    visible: Boolean(fallbackFilm),
  });

  const decades = useMemo(() => {
    const counts = new Map<string, number>();
    for (const film of publicFilms) {
      const year = Number(film.year);
      if (!Number.isFinite(year) || year <= 0) continue;
      const label = `${Math.floor(year / 10) * 10}s`;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [publicFilms]);

  const movementCount = useMemo(
    () => new Set(publicFilms.map(f => f.movement).filter(Boolean)).size,
    [publicFilms],
  );
  const countryCount = useMemo(
    () => new Set(publicFilms.map(f => f.originCountry).filter(Boolean)).size,
    [publicFilms],
  );
  const debutCount = useMemo(() => publicFilms.filter(f => f.isDebut).length, [publicFilms]);

  const goldOptions = doors.map(d => ({ key: d.key, label: d.label || d.key }));

  const resolvedFor = (kind: DoorKind, key: string, filmIds: number[]) => {
    if (kind !== 'films') return [];
    const curated = filmIds
      .map(id => filmsById.get(id))
      .filter((f): f is NonNullable<typeof f> => Boolean(f))
      .filter(f => isPubliclyVisible(f));
    return resolveDoorFilms(key, curated, doorPool);
  };

  /* ------------------------------------------------------------------ render */

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 6, flexWrap: 'wrap' }}>
        <div>
          <h2 style={heading}>Discover</h2>
          <p style={{ margin: '6px 0 0', maxWidth: 620, fontFamily: font.body, fontSize: 13, lineHeight: 1.55, color: token.muted }}>
            Everything here was chosen by a person. This is the page, top to bottom: the front door,
            three sections that build themselves, and the doors you own.
          </p>
        </div>
        <Link
          href="/browse"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: 24,
            fontFamily: font.body,
            fontSize: 11,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: token.text,
            textDecoration: 'underline',
          }}
        >
          View /browse
        </Link>
      </div>

      {/* One gold per page is a design rule, so it is one control, not a toggle
          on every card that has to be audited by eye. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '16px 0 22px' }}>
        <label htmlFor="discover-gold" style={{ fontFamily: font.body, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.muted }}>
          Gold accent
        </label>
        <select
          id="discover-gold"
          value={goldKey ?? ''}
          onChange={e => setGoldKey(e.target.value || null)}
          style={{
            minHeight: 30,
            padding: '6px 10px',
            background: control.fieldBg,
            border: `1px solid ${control.fieldBorder}`,
            borderRadius: radius.md,
            color: token.text,
            fontFamily: font.body,
            fontSize: 12,
          }}
        >
          <option value="">None</option>
          {goldOptions.map(o => (
            <option key={o.key} value={o.key}>{o.label}</option>
          ))}
        </select>
        <span style={{ fontFamily: font.body, fontSize: 11, color: token.muted }}>
          One per page. Picking another door moves the rule.
        </span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            marginBottom: 16,
            background: alpha(control.danger, 0.12),
            border: `1px solid ${alpha(control.danger, 0.45)}`,
            borderRadius: radius.md,
            fontFamily: font.body,
            fontSize: 12,
            lineHeight: 1.5,
            color: token.text,
          }}
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <div
            style={{
              width: 14,
              height: 14,
              borderRadius: '50%',
              border: `2px solid ${alpha(token.text, 0.3)}`,
              borderTopColor: token.text,
              animation: 'spin 0.7s linear infinite',
            }}
          />
        </div>
      ) : (
        <>
          <FrontDoorCard
            film={frontFilm}
            warning={frontWarning}
            blurb={front.blurb}
            note={front.note}
            onBlurb={value => setFront(f => ({ ...f, blurb: value }))}
            onNote={value => setFront(f => ({ ...f, note: value }))}
            onPick={id => setFront(f => ({ ...f, filmId: id }))}
            onClear={() => setFront(f => ({ ...f, filmId: null, blurb: '', note: '' }))}
            films={films}
            isMobile={isMobile}
          />

          <CodeOwnedDoor
            id="discover-personal-door"
            number={2}
            title="In the company of {title}"
            statement="The editorial engine, seeded by each member's own watch history — shared directors, writers, collections and genres, never watch counts. The heading names the last film they watched, and the row does not render at all for a member with no history."
          />

          <CodeOwnedDoor
            id="discover-ways-in"
            number={3}
            title="Ways in"
            statement="Decade, movement, country and debut, computed from the catalogue on every render. Selecting a lens narrows the page in place — nothing here can drift out of date, so there is nothing to edit."
            chips={[
              ...decades.map(([label, count]) => ({ label, value: String(count) })),
              { label: 'Movement', value: String(movementCount) },
              { label: 'Country', value: String(countryCount) },
              { label: 'Debut', value: String(debutCount) },
            ]}
          />

          <div style={sectionRule}>
            <h3 style={sectionTitle}>4 · Your doors</h3>
            <button type="button" onClick={addDoor} style={quietButton}>
              <Plus size={13} /> Add a door
            </button>
          </div>

          {doors.length === 0 ? (
            <div
              style={{
                border: `1px dashed ${alpha(token.muted, 0.3)}`,
                borderRadius: radius.md,
                padding: '18px 20px',
                marginBottom: 12,
              }}
            >
              <p style={{ margin: '0 0 12px', fontFamily: font.body, fontSize: 12.5, lineHeight: 1.6, color: token.muted, maxWidth: 620 }}>
                You have no doors of your own. Deleting every door does not empty Discover — the page
                falls back to its four built-in doors, which is what a fresh install shows. Create them
                here to take ownership of their copy, order and visibility.
              </p>
              <button type="button" onClick={addDefaultDoors} style={quietButton}>
                <Plus size={13} /> Create these four doors
              </button>
            </div>
          ) : (
            doors.map((door, index) => {
              const kind = doorKind(door.key);
              const resolved = resolvedFor(kind, door.key, door.filmIds);
              return (
                <DoorCard
                  key={door.key}
                  door={door}
                  index={index}
                  total={doors.length}
                  kind={kind}
                  pool={doorPool}
                  filmsById={filmsById}
                  isGold={goldKey === door.key}
                  onPatch={patch => patchDoor(door.key, patch)}
                  onMove={dir => moveDoor(door.key, dir)}
                  onDelete={() => requestDelete(door)}
                  onAddFilm={id => patchDoor(door.key, { filmIds: [...door.filmIds, id] })}
                  onPickMyself={() => patchDoor(door.key, { filmIds: resolved.map(f => f.id) })}
                  onResetToRule={() => patchDoor(door.key, { filmIds: [] })}
                  collections={collections}
                  essays={essays}
                  error={errors[door.key]}
                  isMobile={isMobile}
                />
              );
            })
          )}

          <CodeOwnedDoor
            id="discover-one-film"
            number={5}
            title="If you only watch one"
            statement="One film the member has not watched yet, with a button for another. The pool excludes everything in their history, so this section cannot repeat a film the rest of the page is already offering."
          />
        </>
      )}

      {/* Dirty bar: only exists while there is something to save. */}
      {dirty && (
        <div
          style={{
            position: 'sticky',
            bottom: 0,
            zIndex: 30,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            marginTop: 20,
            padding: '12px 14px',
            background: token.surface,
            border: `1px solid ${alpha(token.text, 0.12)}`,
            borderRadius: radius.md,
          }}
        >
          <span aria-live="polite" style={{ fontFamily: font.mono, fontSize: 11, letterSpacing: '0.08em', color: token.text }}>
            {changes === 1 ? '1 unsaved change' : `${changes} unsaved changes`}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={discard}
              disabled={saving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 34,
                padding: '8px 14px',
                background: 'transparent',
                border: `1px solid ${alpha(token.muted, 0.4)}`,
                borderRadius: radius.md,
                color: token.text,
                fontFamily: font.body,
                fontSize: 11,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                cursor: saving ? 'default' : 'pointer',
              }}
            >
              Discard
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                minHeight: 34,
                padding: '8px 18px',
                background: token.accent,
                border: 'none',
                borderRadius: radius.md,
                color: token.bg,
                fontFamily: font.body,
                fontWeight: 700,
                fontSize: 11,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                cursor: saving ? 'default' : 'pointer',
              }}
            >
              <Save size={13} /> {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {saved && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '10px 16px',
            background: token.surface,
            border: `1px solid ${alpha(token.apparatus, 0.5)}`,
            borderRadius: radius.md,
            color: token.text,
            fontFamily: font.body,
            fontSize: 12,
            zIndex: 60,
          }}
        >
          <Check size={13} color={token.apparatus} /> Saved — /browse updated
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete door"
        message={
          pendingDelete
            ? `Delete “${pendingDelete.label || pendingDelete.key}” from Discover? The page drops a door with nothing to show, so this removes the section entirely.`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}

function newestRelease<T extends { publishedAt: string | null; id: number }>(list: readonly T[]): T | undefined {
  let best: T | undefined;
  for (const film of list) {
    if (!best) { best = film; continue; }
    const cmp = (film.publishedAt || '').localeCompare(best.publishedAt || '');
    if (cmp > 0 || (cmp === 0 && film.id > best.id)) best = film;
  }
  return best;
}
