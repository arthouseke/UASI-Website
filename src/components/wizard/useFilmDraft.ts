'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import { uploadSource } from '@/lib/uploadSource';
import { enqueueTranscode } from '@/lib/enqueueTranscode';
import { updateFilmMedia } from '@/lib/media';
import type { ExtraItem } from '@/lib/media';
import type { PosterFieldsValue } from '@/components/media/PosterFields';

export type WizardMode = 'admin' | 'creator';

export interface CastRow {
  // Set when the row is linked to a real `people` row. When null the API
  // matches by name (case-insensitive) or creates a new person on save.
  person_id?: number | null;
  name: string;
  character_name: string;
  billing_order: number;
}

export interface CrewRow {
  person_id?: number | null;
  name: string;
  role: string;
}

export interface TrackName { key: string; lang: string; kind: string; label: string }
export interface NameOverride { lang: string; label: string }
export interface SidecarSubtitle { lang: string; label: string; url: string }

export interface DistributionState {
  model: 'free' | 'subscription' | 'rental' | 'premiere';
  premiereDate: string;
  streamingDate: string;
  countries: string[];
  // How `countries` should be read: 'include' = "only in these", 'exclude' =
  // "everywhere except these". An empty list means worldwide in both modes.
  countriesMode: 'include' | 'exclude';
  releaseMode: 'now' | 'schedule' | 'unreleased';
  releaseAt: string;
}

// film-column-shaped details; arrays already normalized (comma strings split in UI)
export interface FilmDetails {
  title: string;
  original_title: string;
  year: string;
  genres: string[];
  language: string;
  origin_country: string;
  tagline: string;
  synopsis: string;
  studio: string;
  movement: string;
  festivals: string[];
  awards: string;
  mood: string[];
  themes: string[];
  film_type: string;
  rating: string;
  arthouse: boolean;
  filmmaker_notes: string;
}

export const EMPTY_DETAILS: FilmDetails = {
  title: '', original_title: '', year: '', genres: [], language: '', origin_country: '',
  tagline: '', synopsis: '', studio: '', movement: '', festivals: [],
  awards: '', mood: [], themes: [], film_type: 'Film', rating: '',
  arthouse: false, filmmaker_notes: '',
};

export const EMPTY_DISTRIBUTION: DistributionState = {
  model: 'free', premiereDate: '', streamingDate: '', countries: [], countriesMode: 'include', releaseMode: 'now', releaseAt: '',
};

function slugifyTitle(t: string): string {
  return (t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) || 'film';
}

// Human runtime from probe seconds. Runtime is derived data — the wizard shows
// it read-only, and Stage 5 writes the minutes to films.runtime on promotion.
export function formatRuntime(seconds: number | null | undefined): string {
  const total = Math.round(Number(seconds) || 0);
  if (!Number.isFinite(total) || total <= 0) return '';
  const totalMinutes = Math.round(total / 60);
  if (totalMinutes <= 0) return '<1m';
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

export interface ReadinessItem {
  key: 'source' | 'details' | 'media' | 'people' | 'distribution';
  label: string;
  hint: string;
  ok: boolean;
}

// ── Go-live messaging ─────────────────────────────────────────────────────────
// "When does this actually become visible?" is the one question the wizard never
// answered. The answer is not a single rule — it depends on who is publishing,
// whether the film is already live, and which release setting was chosen — so it
// lives here once and is read by both the Distribution step (where the choice is
// made) and the Preview step (where the button is pressed). Mirrors the status
// logic in `finalize()` exactly.

export type GoLiveTone = 'live' | 'review' | 'scheduled' | 'hidden' | 'premiere' | 'update';

export interface GoLiveSummary {
  tone: GoLiveTone;
  /** The button label this summary describes ("Submit for Review" / "Publish Film"). */
  action: string;
  /** One-line outcome, e.g. "Goes live after review". */
  headline: string;
  /** The plain-language detail, including any date. */
  detail: string;
}

function formatWhen(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function goLiveSummary(w: {
  mode: 'admin' | 'creator';
  isEdit: boolean;
  seedStatus: string | null;
  distribution: DistributionState;
}): GoLiveSummary {
  const d = w.distribution;
  const isPremiere = d.model === 'premiere';
  const scheduled = !isPremiere && d.releaseMode === 'schedule' && !!d.releaseAt;
  const seedStatus = w.seedStatus || '';
  const alreadyLive = w.isEdit && seedStatus === 'published';
  // Fresh creator submissions always go through review; so do edits of a draft
  // or rejected film. Everyone else is release-controlled.
  const resubmitting = w.mode === 'creator' && (w.isEdit ? ['draft', 'rejected'].includes(seedStatus) : true);
  const releaseControlled = w.mode === 'admin' || (w.isEdit && ['approved', 'published'].includes(seedStatus));

  const action = resubmitting
    ? 'Submit for Review'
    : alreadyLive
      ? 'Save Changes'
      : w.mode === 'admin' && !w.isEdit
        ? 'Publish Film'
        : 'Save Changes';

  // Adding territory the release rules do not care about: a published film that
  // stays published.
  if (alreadyLive && !resubmitting && !scheduled && d.releaseMode !== 'unreleased') {
    return {
      tone: 'update', action,
      headline: 'Already live — changes appear immediately',
      detail: 'This film is public. Saving updates it in place, so members see the new version and the stream never goes offline.',
    };
  }

  if (releaseControlled && isPremiere) {
    const opens = formatWhen(d.premiereDate);
    const drops = formatWhen(d.streamingDate);
    return {
      tone: 'premiere', action,
      headline: opens ? `Premiere opens ${opens}` : 'Premiere — set the window',
      detail: drops
        ? `Rentable from the premiere date, then joins the streaming library on ${drops} (your local time).`
        : 'Rentable from the premiere date. Set the streaming date to schedule when it joins the library.',
    };
  }

  if (releaseControlled && scheduled) {
    const when = formatWhen(d.releaseAt);
    return {
      tone: 'scheduled', action,
      headline: `Goes live ${when || 'on the scheduled date'}`,
      detail: `Hidden until ${when || 'that moment'} (your local time), then it appears automatically — no one has to press anything.`,
    };
  }

  if (releaseControlled && d.releaseMode === 'unreleased') {
    return {
      tone: 'hidden', action,
      headline: 'Approved but not published',
      detail: 'It stays invisible to members until someone releases it. Nothing goes public on save.',
    };
  }

  if (releaseControlled) {
    return {
      tone: 'live', action,
      headline: 'Goes live the moment you publish',
      detail: 'It appears on the site immediately after you press this button.',
    };
  }

  // Creator submission: nobody sees it until review passes, whatever release
  // setting was chosen — that only decides what happens *after* approval.
  const afterApproval = scheduled
    ? `Once it is approved it goes live on ${formatWhen(d.releaseAt)} (your local time).`
    : d.releaseMode === 'unreleased'
      ? 'Once it is approved it stays hidden until an admin releases it.'
      : 'Once it is approved it goes live straight away.';
  return {
    tone: 'review', action,
    headline: 'Goes live after review',
    detail: `Arthouse reviews every submission first — nothing is public yet. ${afterApproval}`,
  };
}

// The single definition of "can this film be published" — shared by the wizard
// rail (per-step completion) and the Preview checklist so the two can never
// disagree about what is still missing.
export function draftReadiness(
  w: {
    videoReady: boolean;
    details: { title: string; genres: string[] };
    posters: { poster_url?: string | null };
    cast: unknown[];
    noFormalCast: boolean;
    directorPresent: boolean;
  },
  isEdit: boolean,
): ReadinessItem[] {
  const hasTitle = !!w.details.title.trim();
  const hasGenre = w.details.genres.length > 0;
  return [
    { key: 'source', label: 'Source file', hint: isEdit ? 'Already encoded' : 'Uploaded and encoded', ok: isEdit ? true : w.videoReady },
    { key: 'details', label: 'Title & genre', hint: hasTitle ? (hasGenre ? 'Complete' : 'Add at least one genre') : 'Add a title', ok: hasTitle && hasGenre },
    { key: 'media', label: 'Poster', hint: w.posters.poster_url ? 'Complete' : 'Add a clean poster', ok: !!w.posters.poster_url },
    {
      key: 'people',
      label: 'Cast & crew',
      hint: w.directorPresent ? (w.cast.length > 0 || w.noFormalCast ? 'Complete' : 'Add cast, or mark no formal cast') : 'Add a Director credit',
      ok: (w.cast.length > 0 || w.noFormalCast) && w.directorPresent,
    },
    { key: 'distribution', label: 'Distribution', hint: 'Chosen', ok: true },
  ];
}

function toLocalInput(v: string): string {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v.slice(0, 16) || '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toUTCISO(v: string): string {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

async function uniqueSlug(supabase: SupabaseClient<Database>, base: string) {
  let attempt = base;
  let n = 2;
  while (true) {
    const { data } = await supabase.from('films').select('id').eq('slug', attempt).limit(1);
    if (!data || data.length === 0) return attempt;
    attempt = `${base}-${n++}`;
  }
}

const DIST_MODELS = ['free', 'subscription', 'rental', 'premiere'] as const;

export function useFilmDraft(mode: WizardMode, editFilmId?: number | null) {
  const [details, setDetails] = useState<FilmDetails>(EMPTY_DETAILS);
  const [distribution, setDistribution] = useState<DistributionState>(EMPTY_DISTRIBUTION);
  const [cast, setCast] = useState<CastRow[]>([]);
  const [crew, setCrew] = useState<CrewRow[]>([]);
  const [noFormalCast, setNoFormalCastState] = useState(false);
  // Editorial track labels + added sidecar subtitles (the upload wizard's
  // Tracks & Subtitles editor). Persisted to films.metadata.tracks so the
  // watch page can overlay friendlier names without re-encoding.
  const [trackAudio, setTrackAudio] = useState<TrackName[]>([]);
  const [sidecarSubs, setSidecarSubs] = useState<SidecarSubtitle[]>([]);
  const [embeddedLabels, setEmbeddedLabels] = useState<NameOverride[]>([]);

  const [posters, setPosters] = useState<PosterFieldsValue>({});
  const [frames, setFrames] = useState<string[]>([]);
  const [activeFrameIndex, setActiveFrameIndex] = useState(0);
  const [extras, setExtras] = useState<ExtraItem[]>([]);
  const [trailerUrl, setTrailerUrl] = useState('');

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [filmId, setFilmId] = useState<number | null>(editFilmId ?? null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'idle' | 'creating' | 'uploading' | 'finalising' | 'queued'>('idle');
  const [published, setPublished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Edit mode: when `editFilmId` is provided the wizard loads the film's current
  // state into the draft and the final change is a save-in-place (status,
  // visibility and slug are preserved rather than re-created).
  const isEdit = Boolean(editFilmId);
  const [loadingEdit, setLoadingEdit] = useState(isEdit);
  const [editError, setEditError] = useState('');
  const seedSlug = useRef<string | null>(null);
  const tracksTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [seedStatus, setSeedStatus] = useState<string | null>(null);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Accumulated columns for the debounced autosave. Merged on every persist()
  // call so rapid successive edits (e.g. several genre chips or a synopsis
  // paste followed by tagline keystrokes) are ALL written, latest value wins
  // per column — the old debounce cancelled the previous write whenever a new
  // edit landed inside the same window, silently dropping earlier fields.
  const pendingRef = useRef<Record<string, unknown>>({});
  const crewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Cast/crew persistence is a separate endpoint from `films`, so it needs its
  // own dirty flag, a serialized request queue (one POST at a time, newest
  // values win) and an honest user-visible state.
  const crewLatest = useRef<{ cast: CastRow[]; crew: CrewRow[] }>({ cast: [], crew: [] });
  const crewDirty = useRef(false);
  const crewQueue = useRef<{ cast: CastRow[]; crew: CrewRow[] } | null>(null);
  const crewRun = useRef<Promise<string | null> | null>(null);
  const [castCrewStatus, setCastCrewStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [castCrewError, setCastCrewError] = useState('');
  // Runtime is derived data: it comes from the Stage-0 probe (film_assets
  // .runtime_seconds) and is written to films.runtime at promotion. The form
  // never edits it.
  const [runtimeSeconds, setRuntimeSeconds] = useState<number | null>(null);
  const firstTitle = useRef(true);

  // Flush every pending autosave column right now. Safe to call from the
  // debounce timer, the explicit Save button, and submitFilm/finalize paths.
  const flushSave = useCallback(async () => {
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
    const patch = pendingRef.current;
    if (!filmId || Object.keys(patch).length === 0) return;
    pendingRef.current = {};
    try {
      const supabase = (await import('@/lib/supabase/client')).createClient();
      const row: Record<string, unknown> = { ...patch };
      if (patch.title !== undefined) {
        if (isEdit && seedSlug.current) {
          // Keep the canonical slug when editing an existing film so the URL doesn't break.
          row.slug = seedSlug.current;
        } else {
          const base = slugifyTitle(String(patch.title) || 'film');
          row.slug = await uniqueSlug(supabase, base);
        }
      }
      const { error } = await (supabase.from('films') as any).update(row).eq('id', filmId);
      if (error) {
        // Keep the patch queued so the next save retries it, and surface the
        // failure instead of swallowing it (the old code ignored update errors).
        pendingRef.current = { ...patch, ...pendingRef.current };
        setError(error.message);
      }
    } catch (err) {
      pendingRef.current = { ...patch, ...pendingRef.current };
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  }, [filmId, isEdit]);

  const persist = useCallback((patch: Record<string, unknown>) => {
    if (!filmId) return;
    Object.assign(pendingRef.current, patch);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void flushSave(); }, 350);
  }, [filmId, flushSave]);

  // ── Cast & crew ────────────────────────────────────────────────────────────
  // One request in flight at a time; edits that land mid-flight are queued and
  // collapse to the newest values. Returns an error message (or null) so the
  // Save/Publish paths can refuse to pretend everything worked.
  const pushCastCrew = useCallback((nextCast: CastRow[], nextCrew: CrewRow[]): Promise<string | null> => {
    if (!filmId) return Promise.resolve(null);
    crewQueue.current = { cast: nextCast, crew: nextCrew };
    if (crewRun.current) return crewRun.current;

    const run = (async (): Promise<string | null> => {
      let failure: string | null = null;
      try {
        while (crewQueue.current) {
          const job = crewQueue.current;
          crewQueue.current = null;
          setCastCrewStatus('saving');
          setCastCrewError('');
          try {
            const supabase = (await import('@/lib/supabase/client')).createClient();
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) throw new Error('Your session expired — sign in again to save cast & crew.');

            // Blank rows are normal mid-edit; the API drops them too, but
            // filtering here keeps the payload honest and the count exact.
            const payload = {
              film_id: filmId,
              cast: job.cast
                .filter((r) => r.name.trim())
                .map((r, i) => ({
                  ...(r.person_id ? { person_id: r.person_id } : {}),
                  name: r.name.trim(),
                  character_name: (r.character_name || '').trim(),
                  billing_order: Number.isFinite(Number(r.billing_order)) ? Number(r.billing_order) : i,
                })),
              crew: job.crew
                .filter((r) => r.name.trim() && r.role.trim())
                .map((r) => ({
                  ...(r.person_id ? { person_id: r.person_id } : {}),
                  name: r.name.trim(),
                  role: r.role.trim(),
                })),
            };

            const res = await fetch('/api/films/cast-crew', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
              body: JSON.stringify(payload),
            });
            const json = await res.json().catch(() => ({} as { error?: string }));
            if (!res.ok) throw new Error(json?.error || 'Cast & crew did not save.');
            failure = null;
          } catch (err) {
            failure = err instanceof Error ? err.message : 'Cast & crew did not save.';
            crewQueue.current = null;
            setCastCrewStatus('error');
            setCastCrewError(failure);
            break;
          }
        }
        return failure;
      } finally {
        crewRun.current = null;
        if (!failure && !crewQueue.current) {
          crewDirty.current = false;
          setCastCrewStatus('saved');
        }
      }
    })();

    crewRun.current = run;
    return run;
  }, [filmId]);

  const scheduleCastCrew = useCallback((nextCast: CastRow[], nextCrew: CrewRow[]) => {
    crewLatest.current = { cast: nextCast, crew: nextCrew };
    crewDirty.current = true;
    if (crewTimer.current) clearTimeout(crewTimer.current);
    crewTimer.current = setTimeout(() => {
      void pushCastCrew(crewLatest.current.cast, crewLatest.current.crew);
    }, 700);
  }, [pushCastCrew]);

  // Force any pending cast/crew write to land now. Used by Save and by
  // finalize() so a quick click can never outrun the debounce.
  const flushCastCrew = useCallback(async (): Promise<string | null> => {
    if (crewTimer.current) { clearTimeout(crewTimer.current); crewTimer.current = null; }
    const running = crewRun.current;
    if (!crewDirty.current) {
      if (running) await running;
      return null;
    }
    return pushCastCrew(crewLatest.current.cast, crewLatest.current.crew);
  }, [pushCastCrew]);

  // Everything the user could have typed, written before Save/Publish resolves.
  const flushAll = useCallback(async () => {
    await flushSave();
    return flushCastCrew();
  }, [flushSave, flushCastCrew]);

  // Roster setters accept an updater as well as an array so a handler that
  // adjusts the list twice in one event (type a name, then link a person) can
  // never clobber itself with a stale copy from the previous render.
  const setCastRows = useCallback((next: CastRow[] | ((prev: CastRow[]) => CastRow[])) => {
    const value = typeof next === 'function' ? next(crewLatest.current.cast) : next;
    setCast(value);
    scheduleCastCrew(value, crewLatest.current.crew);
  }, [scheduleCastCrew]);

  const setCrewRows = useCallback((next: CrewRow[] | ((prev: CrewRow[]) => CrewRow[])) => {
    const value = typeof next === 'function' ? next(crewLatest.current.crew) : next;
    setCrew(value);
    scheduleCastCrew(crewLatest.current.cast, value);
  }, [scheduleCastCrew]);

  const setProbeRuntime = useCallback((seconds: number | null | undefined) => {
    const n = Number(seconds);
    if (Number.isFinite(n) && n > 0) setRuntimeSeconds(Math.round(n));
  }, []);

  const setDetailsPatch = useCallback((patch: Partial<FilmDetails>) => {
    setDetails(prev => ({ ...prev, ...patch }));
    persist(patch as Record<string, unknown>);
  }, [persist]);

  const setDistributionPatch = useCallback((patch: Partial<DistributionState>) => {
    setDistribution(prev => ({ ...prev, ...patch }));
    const filmPatch: Record<string, unknown> = {};
    if (patch.model !== undefined) filmPatch.distribution_model = patch.model;
    if (patch.premiereDate !== undefined) filmPatch.premiere_date = toUTCISO(patch.premiereDate) || null;
    if (patch.streamingDate !== undefined) filmPatch.streaming_date = toUTCISO(patch.streamingDate) || null;
    if (patch.countries !== undefined) filmPatch.distribution_countries = patch.countries;
    if (patch.countriesMode !== undefined) filmPatch.distribution_countries_mode = patch.countriesMode;
    persist(filmPatch);
  }, [persist]);

  const setPoster = useCallback((key: keyof PosterFieldsValue, url: string) => {
    setPosters(prev => ({ ...prev, [key]: url }));
    if (filmId) updateFilmMedia(filmId, { [key]: url || null });
  }, [filmId]);

  const setFramesAndActive = useCallback((next: string[], active: number) => {
    setFrames(next);
    setActiveFrameIndex(active);
    if (filmId) updateFilmMedia(filmId, { frames: next, active_frame_index: active });
  }, [filmId]);

  const setExtrasList = useCallback((next: ExtraItem[]) => {
    setExtras(next);
    if (filmId) updateFilmMedia(filmId, { extras: next });
  }, [filmId]);

  const setTrailer = useCallback((url: string) => {
    setTrailerUrl(url);
    if (filmId) updateFilmMedia(filmId, { trailer_url: url || null });
  }, [filmId]);

  // "No formal cast" toggle — a cast-less film (documentary, experimental) can
  // satisfy the Cast essential field this way instead of a credited cast member.
  const setNoFormalCast = useCallback(async (v: boolean) => {
    setNoFormalCastState(v);
    if (!filmId) return;
    const supabase = (await import('@/lib/supabase/client')).createClient();
    const { data: cur } = await (supabase.from('films') as any).select('metadata').eq('id', filmId).single();
    const meta = (cur?.metadata && typeof cur.metadata === 'object') ? { ...cur.metadata } : {};
    meta.no_formal_cast = v;
    await (supabase.from('films') as any).update({ metadata: meta }).eq('id', filmId);
  }, [filmId]);

  // Load an existing film's full row (including cast/crew) into the draft so
  // the wizard can be used as an edit screen. Server round-trips through
  // /api/films/detail so admin-scoped rows are reachable from the anon client.
  useEffect(() => {
    if (!editFilmId) return;
    let cancelled = false;
    (async () => {
      const supabase = (await import('@/lib/supabase/client')).createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        if (!cancelled) { setEditError('You must be signed in to edit films.'); setLoadingEdit(false); }
        return;
      }
      const res = await fetch(`/api/films/detail?film_id=${editFilmId}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (cancelled) return;
      if (!res.ok || !json.film) {
        setEditError(json.error || 'Could not load this film.');
        setLoadingEdit(false);
        return;
      }
      const f = json.film as any;
      setFilmId(f.id);
      setDetails({
        title: f.title || '',
        original_title: f.original_title || '',
        year: f.year || '',
        genres: Array.isArray(f.genres) ? f.genres.filter(Boolean) : [],
        language: f.language || '',
        origin_country: f.origin_country || '',
        tagline: f.tagline || '',
        synopsis: f.synopsis || '',
        studio: f.studio || '',
        movement: f.movement || '',
        festivals: Array.isArray(f.festivals) ? f.festivals.filter(Boolean) : [],
        awards: f.awards || '',
        mood: Array.isArray(f.mood) ? f.mood : [],
        themes: Array.isArray(f.themes) ? f.themes : [],
        film_type: f.film_type || 'Film',
        rating: f.rating || '',
        arthouse: !!f.arthouse,
        filmmaker_notes: f.filmmaker_notes || '',
      });
      const seedStatus = f.status ? String(f.status) : '';
      const hasRelease = !!f.release_at;
      setDistribution({
        model: (DIST_MODELS as readonly string[]).includes(f.distribution_model) ? f.distribution_model : 'free',
        premiereDate: f.premiere_date ? toLocalInput(String(f.premiere_date)) : '',
        streamingDate: f.streaming_date ? toLocalInput(String(f.streaming_date)) : '',
        countries: Array.isArray(f.distribution_countries) ? f.distribution_countries.filter(Boolean) : [],
        countriesMode: f.distribution_countries_mode === 'exclude' ? 'exclude' : 'include',
        releaseMode: hasRelease ? 'schedule' : (seedStatus === 'approved' ? 'unreleased' : 'now'),
        releaseAt: hasRelease ? toLocalInput(String(f.release_at)) : '',
      });
      const seededCast: CastRow[] = Array.isArray(json.cast)
        ? json.cast.map((c: any, i: number) => ({
            person_id: c?.person_id ?? c?.people?.id ?? null,
            name: c?.name || '',
            character_name: c?.character_name || '',
            billing_order: Number(c?.billing_order) || i + 1,
          }))
        : [];
      const seededCrew: CrewRow[] = Array.isArray(json.crew)
        ? json.crew.map((c: any) => ({
            person_id: c?.person_id ?? c?.people?.id ?? null,
            name: c?.name || '',
            role: c?.role || '',
          }))
        : [];
      setCast(seededCast);
      setCrew(seededCrew);
      crewLatest.current = { cast: seededCast, crew: seededCrew };
      crewDirty.current = false;
      setCastCrewStatus('idle');
      setCastCrewError('');
      // Existing films already carry a runtime in minutes; show it until the
      // probe readout (a re-encode) supersedes it.
      if (f.runtime) setRuntimeSeconds(Math.round(Number(f.runtime) * 60));
      setNoFormalCastState(!!(f.metadata?.no_formal_cast ?? false));
      setPosters({
        poster_url: f.poster_url || '',
        poster_promo_url: f.poster_promo_url || '',
        landscape_poster_url: f.landscape_poster_url || '',
        landscape_promo_url: f.landscape_promo_url || '',
      });
      const seededFrames = Array.isArray(f.frames) && f.frames.length ? f.frames : (f.hero_url ? [f.hero_url] : []);
      setFrames(seededFrames);
      setActiveFrameIndex(Number.isInteger(f.active_frame_index)
        ? Math.min(Math.max(f.active_frame_index, 0), Math.max(seededFrames.length - 1, 0))
        : 0);
      setExtras(Array.isArray(f.extras) ? f.extras : []);
      setTrailerUrl(f.trailer_url || '');
      setTrailerUrl(f.trailer_url || '');
      const meta = (f.metadata && typeof f.metadata === 'object') ? (f.metadata as Record<string, unknown>) : {};
      const tracksRec = (meta.tracks && typeof meta.tracks === 'object') ? (meta.tracks as Record<string, unknown>) : {};
      setTrackAudio(Array.isArray(tracksRec.audio) ? (tracksRec.audio as { key?: string; lang?: string; kind?: string; label?: string }[]).filter(function (e) { return !!e.lang; }).map(function (e, i) { return { key: e.key || ('a-t' + (i + 1) + '-' + (e.kind || '2')), lang: e.lang || 'zxx', kind: e.kind || '2', label: e.label || '' }; }) : []);
      const seededSubs = Array.isArray(tracksRec.subtitles)
        ? (tracksRec.subtitles as unknown as { lang?: string; label?: string; url?: string }[]).filter(function (s) { return !!s.url; }).map(function (s) { return { lang: s.lang || '', label: s.label || 'Subtitles', url: s.url || '' }; })
        : (Array.isArray(meta.subtitles) ? (meta.subtitles as unknown as { lang?: string; label?: string; url?: string }[]).filter(function (s) { return !!s.url; }).map(function (s) { return { lang: s.lang || '', label: s.label || 'Subtitles', url: s.url || '' }; }) : []);
      setSidecarSubs(seededSubs);
      const seededEmb = Array.isArray(tracksRec.subtitles)
        ? (tracksRec.subtitles as unknown as { lang?: string; label?: string; url?: string }[]).filter(function (s) { return !s.url; }).map(function (s) { return { lang: s.lang || '', label: s.label || 'Subtitles' }; })
        : [];
      setEmbeddedLabels(seededEmb);
      if (f.slug) seedSlug.current = String(f.slug);
      if (f.status) setSeedStatus(String(f.status));
      if (f.video_url || f.movie_file_url || f.source_url) setVideoReady(true);
      if (editFilmId !== f.id) {
        // In-session replacement (rare); reset the published flag so the saved screen re-shows.
        setPublished(false);
      }
      setLoadingEdit(false);
    })();
    return () => { cancelled = true; };
  }, [editFilmId]);

  const submitFilm = useCallback(async (selected: File, resumeState?: import('@/lib/uploadSource').ResumeState) => {
    setVideoFile(selected);
    setError('');
    setUploading(true);
    setUploadPct(0);
    setBusy('creating');
    // Allow the user to cancel the multipart upload from the Source tab.
    abortRef.current = new AbortController();
    try {
      const supabase = (await import('@/lib/supabase/client')).createClient();

      let targetId = filmId;
      if (!targetId) {
        // New upload: create the film row first so there is something to key on.
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { setError('You must be logged in'); setUploading(false); setBusy('idle'); return; }

        const { data: film, error: filmError } = await (supabase.from('films') as any).insert({
          title: 'Untitled Film',
          slug: `untitled-${Date.now()}`,
          year: '',
          synopsis: null,
          genres: [],
          mood: [], themes: [], festivals: [],
          availability: 'free',
          status: 'draft',
          visibility: 'private',
          creator_id: user.id,
        }).select('id').single();
        if (filmError || !film) { setError(filmError?.message || 'Failed to create film'); setUploading(false); setBusy('idle'); return; }
        targetId = film.id;
        setFilmId(film.id);
        setDetails(prev => ({ ...prev, title: 'Untitled Film' }));
        firstTitle.current = true;
      }

      setBusy('uploading');
      const { column, url, error: uploadError } = await uploadSource(targetId!, selected, {
        onProgress: (up, total) => setUploadPct(total ? Math.round((up / total) * 100) : 0),
        signal: abortRef.current?.signal,
        resumeState, // Pass resume state to uploadSource
      });
      if (uploadError) { setError(uploadError); setUploading(false); setBusy('idle'); return; }

      // Track source_url separately from the streaming columns so a later
      // re-encode can re-pull the raw upload without touching the live URL.
      // Fall back gracefully if the source_url column isn't migrated yet.
      let urlErr: any;
      ({ error: urlErr } = await (supabase.from('films') as any)
        .update({ [column]: url, source_url: url })
        .eq('id', targetId!));
      if (urlErr && /source_url/.test(urlErr.message)) {
        ({ error: urlErr } = await (supabase.from('films') as any)
          .update({ [column]: url })
          .eq('id', targetId!));
      }
      if (urlErr) { setError(urlErr.message); setUploading(false); setBusy('idle'); return; }

      setBusy('queued');
      const { error: enqErr } = await enqueueTranscode(targetId!);
      if (enqErr) { setError(enqErr); setUploading(false); setBusy('idle'); return; }

      // videoReady is NOT set here. For new uploads it must flip only when the
      // status API reports status === 'promoted' (Phase 2 §5) — a film can't be
      // published until the pipeline has genuinely reached terminal success.
      // FilmWizard owns that: it watches ingest.status and calls w.setVideoReady
      // when the job promotes.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
    setUploading(false);
  }, [filmId]);

  const finalize = useCallback(async () => {
    if (!filmId) return { ok: false as const, error: 'No film yet' };
    if (!details.title.trim()) return { ok: false as const, error: 'Add a title before continuing' };
    if (!posters.poster_url) return { ok: false as const, error: 'Upload the clean poster before continuing' };
    if (details.genres.length === 0) return { ok: false as const, error: 'Add at least one genre before continuing' };
    if (cast.length === 0 && !noFormalCast) return { ok: false as const, error: 'Add a cast member or mark "no formal cast" before continuing' };
    if (!crew.some(c => c.name.trim() && c.role.trim().toLowerCase() === 'director')) return { ok: false as const, error: 'Add a director before continuing' };

    const supabase = (await import('@/lib/supabase/client')).createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false as const, error: 'You must be logged in' };

    // Flush the debounced saves (film columns + cast/crew) before we commit the
    // status change, so Publish never ships stale or missing credits.
    const crewErr = await flushAll();
    if (crewErr) return { ok: false as const, error: crewErr };

    const filmPatch: Record<string, unknown> = {
      title: details.title.trim(),
      year: details.year || '',
      synopsis: details.synopsis || null,
      original_title: details.original_title || null,
      genres: details.genres,
      language: details.language || null,
      origin_country: details.origin_country || null,
      // films.runtime is owned by the pipeline (Stage 5 promotion writes the
      // probe's runtime_seconds). Never patch it from the form.
      tagline: details.tagline || null,
      studio: details.studio || null,
      movement: details.movement || null,
      festivals: details.festivals,
      awards: details.awards || null,
      film_type: details.film_type,
      mood: details.mood,
      themes: details.themes,
      availability: distribution.model === 'subscription' ? 'subscription' : distribution.model === 'premiere' || distribution.model === 'rental' ? 'rental' : 'free',
      distribution_model: distribution.model,
      premiere_date: distribution.premiereDate ? toUTCISO(distribution.premiereDate) : null,
      streaming_date: distribution.streamingDate ? toUTCISO(distribution.streamingDate) : null,
      distribution_countries: distribution.countries,
      distribution_countries_mode: distribution.countries.length > 0 ? distribution.countriesMode : 'include',
    };

    // A premiere film's own window (premiere_date -> streaming_date) IS its
    // release, so it never uses the generic release_at schedule.
    const isPremiere = distribution.model === 'premiere';
    const scheduled = !isPremiere && distribution.releaseMode === 'schedule' && !!distribution.releaseAt;
    filmPatch.release_at = scheduled ? toUTCISO(distribution.releaseAt) : null;

    if (mode === 'creator') {
      // Creators can edit their presentation details but not curator/rating flags.
      const { data: cur } = await (supabase.from('films') as any)
        .select('filmmaker_notes, rating, arthouse')
        .eq('id', filmId).single();
      filmPatch.filmmaker_notes = cur?.filmmaker_notes || null;
      filmPatch.rating = cur?.rating || null;
      filmPatch.arthouse = cur?.arthouse ?? false;
    } else {
      filmPatch.filmmaker_notes = details.filmmaker_notes || null;
      filmPatch.rating = details.rating || null;
      filmPatch.arthouse = details.arthouse;
    }

    // Editing a published/approved film saves in place (slug, status and
    // visibility are preserved so the live film is never re-created). Creators
    // editing a draft or rejected film are re-submitting it for review.
    const resubmitting = mode === 'creator'
      && (isEdit ? ['draft', 'rejected'].includes(seedStatus || '') : true);

    // Release scheduling: a scheduled film is stored PUBLISHED with a future
    // release_at — RLS hides it from non-owners until the time passes, then it
    // auto-appears (no worker). 'unreleased' stays APPROVED (reviewed, not
    // live, not scheduled). Applies to admins and to creators editing an
    // approved/published film; fresh creator submissions stay submitted.
    const releaseControlled = mode === 'admin'
      || (isEdit && ['approved', 'published'].includes(seedStatus || ''));
    if (releaseControlled) {
      if (isPremiere || distribution.releaseMode === 'now' || scheduled) {
        filmPatch.status = 'published';
        filmPatch.published_at = new Date().toISOString();
      } else {
        filmPatch.status = 'approved';
      }
    }

    if (isEdit) {
      if (resubmitting) {
        Object.assign(filmPatch, { status: 'submitted' });
      }
    } else {
      filmPatch.slug = await uniqueSlug(supabase, slugifyTitle(details.title));
      if (mode === 'admin') {
        // status already reflects release mode above
        filmPatch.visibility = 'public';
      } else {
        Object.assign(filmPatch, { status: 'submitted' });
      }
    }

    const { error } = await (supabase.from('films') as any).update(filmPatch).eq('id', filmId);
    if (error) return { ok: false as const, error: error.message };

    if (resubmitting) {
      await (supabase.from('submissions') as any).insert({ film_id: filmId, submitter_id: user.id, status: 'pending' });
    }

    try { (await import('@/lib/films')).clearCache(); } catch { /* noop */ }

    setPublished(true);
    return { ok: true as const };
  }, [filmId, details, posters, distribution, mode, isEdit, seedStatus, cast, crew, noFormalCast, flushAll]);

  const reset = useCallback(() => {
    setDetails(EMPTY_DETAILS);
    setDistribution(EMPTY_DISTRIBUTION);
    setCast([]);
    setCrew([]);
    setNoFormalCastState(false);
    setPosters({});
    setFrames([]);
    setActiveFrameIndex(0);
    setExtras([]);
    setTrailerUrl('');
    setVideoFile(null);
    setVideoReady(false);
    setUploading(false);
    setUploadPct(0);
    setFilmId(null);
    setError('');
    setSaving(false);
    setSavedAt(null);
    setEditError('');
    setLoadingEdit(false);
    setBusy('idle');
    setPublished(false);
    seedSlug.current = null;
    setSeedStatus(null);
    setTrackAudio([]);
    setSidecarSubs([]);
    setEmbeddedLabels([]);
    pendingRef.current = {};
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
    setRuntimeSeconds(null);
    setCastCrewStatus('idle');
    setCastCrewError('');
    crewLatest.current = { cast: [], crew: [] };
    crewDirty.current = false;
    crewQueue.current = null;
    if (crewTimer.current) { clearTimeout(crewTimer.current); crewTimer.current = null; }
    firstTitle.current = true;
  }, []);

  const cancelUpload = useCallback(async () => {
    const id = filmId;
    // Abort an in-flight multipart upload immediately.
    abortRef.current?.abort();
    abortRef.current = null;
    setUploading(false);
    setBusy('idle');
    setError('');

    // If a queue job exists (not yet succeeded), delete the draft film + source
    // so a Cancel actually cancels the process, not just stops the upload bar.
    // Edit mode is deliberately exempt — you never delete a published film here.
    if (!isEdit && id != null) {
      try {
        const supabase = (await import('@/lib/supabase/client')).createClient();
        await (supabase.from('films') as any).delete().eq('id', id);
      } catch { /* best-effort */ }
    }
    reset();
  }, [filmId, isEdit, reset]);

  const saveNow = useCallback(async () => {
    if (!filmId) return { ok: false as const, error: 'No film yet' };
    setSaving(true);
    try {
      // Flush every pending autosave column first so a pressed Save button is
      // never a lie — genres/keywords/anything typed gets written before the
      // four guaranteed columns below. Cast & crew have their own endpoint and
      // are flushed by the same call.
      const crewErr = await flushAll();
      if (crewErr) return { ok: false as const, error: crewErr };
      const supabase = (await import('@/lib/supabase/client')).createClient();
      const patch: Record<string, unknown> = {
        title: details.title.trim(),
        original_title: details.original_title,
        year: details.year,
        synopsis: details.synopsis,
      };
      if (!isEdit && seedSlug.current == null) {
        patch.slug = await uniqueSlug(supabase, slugifyTitle(details.title) || 'film');
      }
      const { error } = await (supabase.from('films') as any).update(patch).eq('id', filmId);
      if (error) {
        const msg = error.message || 'Save failed';
        setError(msg);
        return { ok: false as const, error: msg };
      }
      setSavedAt(Date.now());
      setError('');
      return { ok: true as const };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      setError(msg);
      return { ok: false as const, error: msg };
    } finally {
      setSaving(false);
    }
  }, [filmId, details, isEdit, seedSlug, flushAll]);

  // Per-tab essential-field readiness (UX spec §4). Director is a hard gate.
  // Track metadata persistence: overwrites films.metadata.tracks (labels +
  // sidecar subtitles) and keeps metadata.subtitles in sync for the player.
  const persistTracksMeta = useCallback(function (audio: TrackName[], subs: SidecarSubtitle[], emb: NameOverride[]) {
    if (!filmId) return;
    if (tracksTimer.current) clearTimeout(tracksTimer.current);
    tracksTimer.current = setTimeout(async function () {
      const supabase = (await import('@/lib/supabase/client')).createClient();
      const { data: cur } = await (supabase.from('films') as any).select('metadata').eq('id', filmId).single();
      const meta = (cur?.metadata && typeof cur.metadata === 'object') ? { ...cur.metadata } : {};
      const subEntries = [
        ...emb.map(function (e) { return { lang: e.lang, label: e.label, url: null, source: 'embedded' }; }),
        ...subs.map(function (s) { return { lang: s.lang, label: s.label, url: s.url, source: 'sidecar' }; }),
      ];
      meta.tracks = { audio, subtitles: subEntries };
      meta.subtitles = subs;
      await (supabase.from('films') as any).update({ metadata: meta }).eq('id', filmId);
    }, 600);
  }, [filmId]);

  const setEmbeddedSubLabel = useCallback(function (lang: string, label: string) {
    const next = [...embeddedLabels.filter(function (p) { return p.lang !== lang; }), { lang, label }];
    setEmbeddedLabels(next);
    persistTracksMeta(trackAudio, sidecarSubs, next);
  }, [embeddedLabels, trackAudio, sidecarSubs, persistTracksMeta]);

  const setAudioTrackLabel = useCallback(function (key: string, lang: string, kind: string, label: string) {
    const next = [...trackAudio.filter(function (p) { return p.key !== key; }), { key, lang, kind, label }];
    setTrackAudio(next);
    persistTracksMeta(next, sidecarSubs, embeddedLabels);
  }, [trackAudio, sidecarSubs, embeddedLabels, persistTracksMeta]);

  const addSubtitle = useCallback(function (s: SidecarSubtitle) {
    const next = [...sidecarSubs, s];
    setSidecarSubs(next);
    persistTracksMeta(trackAudio, next, embeddedLabels);
  }, [sidecarSubs, trackAudio, embeddedLabels, persistTracksMeta]);

  const updateSubtitle = useCallback(function (i: number, patch: Partial<SidecarSubtitle>) {
    const next = sidecarSubs.map(function (s, idx) { return idx === i ? { ...s, ...patch } : s; });
    setSidecarSubs(next);
    persistTracksMeta(trackAudio, next, embeddedLabels);
  }, [sidecarSubs, trackAudio, embeddedLabels, persistTracksMeta]);

  const removeSubtitle = useCallback(function (i: number) {
    const next = sidecarSubs.filter(function (_, idx) { return idx !== i; });
    setSidecarSubs(next);
    persistTracksMeta(trackAudio, next, embeddedLabels);
  }, [sidecarSubs, trackAudio, embeddedLabels, persistTracksMeta]);
  const directorPresent = crew.some(c => c.name.trim() && c.role.trim().toLowerCase() === 'director');
  const readiness = {
    source: isEdit ? true : videoReady,
    details: !!details.title.trim(),
    visuals: !!posters.poster_url,
    genres: details.genres.length > 0,
    cast: cast.length > 0 || noFormalCast,
    crew: directorPresent,
    distribution: !!distribution.model, // always set (defaults to 'free')
    extras: true, // Extras is the one exempt tab (no essential field)
  };

  return {
    mode,
    isEdit,
    seedStatus,
    loadingEdit,
    editError,
    details, setDetailsPatch,
    distribution, setDistributionPatch,
    cast, setCast: setCastRows,
    crew, setCrew: setCrewRows,
    castCrewStatus, castCrewError, flushCastCrew, flushAll,
    runtimeSeconds, setProbeRuntime,
    noFormalCast, setNoFormalCast,
    directorPresent, readiness,
    posters, setPoster,
    frames, activeFrameIndex, setFramesAndActive,
    extras, setExtrasList,
    trailerUrl, setTrailer,
    videoFile, videoReady, uploading, uploadPct, filmId, error, busy, published,
    saving, savedAt,
    setError, setVideoReady,
    trackAudio, setAudioTrackLabel,
    sidecarSubs, addSubtitle, updateSubtitle, removeSubtitle,
    embeddedLabels, setEmbeddedSubLabel,
    submitFilm, finalize, reset, cancelUpload, saveNow,
  };
}

export type FilmDraftApi = ReturnType<typeof useFilmDraft>;