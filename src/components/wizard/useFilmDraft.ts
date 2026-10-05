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
  name: string;
  character_name: string;
  billing_order: number;
}

export interface CrewRow {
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
  runtime: string;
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
  tagline: '', synopsis: '', runtime: '', studio: '', movement: '', festivals: [],
  awards: '', mood: [], themes: [], film_type: 'Film', rating: '',
  arthouse: false, filmmaker_notes: '',
};

export const EMPTY_DISTRIBUTION: DistributionState = {
  model: 'free', premiereDate: '', streamingDate: '', countries: [], releaseMode: 'now', releaseAt: '',
};

function slugifyTitle(t: string): string {
  return (t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) || 'film';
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

  const saveCastCrew = useCallback((nextCast: CastRow[], nextCrew: CrewRow[]) => {
    if (!filmId) return;
    if (crewTimer.current) clearTimeout(crewTimer.current);
    crewTimer.current = setTimeout(async () => {
      const supabase = (await import('@/lib/supabase/client')).createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      await fetch('/api/films/cast-crew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ film_id: filmId, cast: nextCast, crew: nextCrew }),
      });
    }, 600);
  }, [filmId]);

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
        runtime: f.runtime ? String(f.runtime) : '',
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
        releaseMode: hasRelease ? 'schedule' : (seedStatus === 'approved' ? 'unreleased' : 'now'),
        releaseAt: hasRelease ? toLocalInput(String(f.release_at)) : '',
      });
      const seededCast: CastRow[] = Array.isArray(json.cast)
        ? json.cast.map((c: any, i: number) => ({
            name: c?.name || '', character_name: c?.character_name || '', billing_order: Number(c?.billing_order) || i + 1,
          }))
        : [];
      const seededCrew: CrewRow[] = Array.isArray(json.crew)
        ? json.crew.map((c: any) => ({ name: c?.name || '', role: c?.role || '' }))
        : [];
      setCast(seededCast);
      setCrew(seededCrew);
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

    const filmPatch: Record<string, unknown> = {
      title: details.title.trim(),
      year: details.year || '',
      synopsis: details.synopsis || null,
      original_title: details.original_title || null,
      genres: details.genres,
      language: details.language || null,
      origin_country: details.origin_country || null,
      runtime: details.runtime ? parseInt(details.runtime, 10) || null : null,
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
  }, [filmId, details, posters, distribution, mode, isEdit, seedStatus, cast, crew, noFormalCast]);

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
      // four guaranteed columns below.
      await flushSave();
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
  }, [filmId, details, isEdit, seedSlug, flushSave]);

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
    cast, setCast: (next: CastRow[]) => { setCast(next); saveCastCrew(next, crew); },
    crew, setCrew: (next: CrewRow[]) => { setCrew(next); saveCastCrew(cast, next); },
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