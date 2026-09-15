import { createClient } from '@/lib/supabase/client';

// Shared media model + helpers for posters, frames, trailers and extras.
// Images are always UPLOADED (never linked) and stored at full resolution.

export type ExtraKind = 'bts' | 'documentary' | 'interview' | 'featurette' | 'other';

export interface ExtraItem {
  id: string;
  kind: ExtraKind;
  label: string;
  url: string;
  source: 'upload' | 'link';
  thumbnail?: string | null;
  hlsUrl?: string | null;
}

export const EXTRA_KINDS: { value: ExtraKind; label: string }[] = [
  { value: 'bts', label: 'Behind the Scenes' },
  { value: 'documentary', label: 'Documentary' },
  { value: 'interview', label: 'Interview' },
  { value: 'featurette', label: 'Featurette' },
  { value: 'other', label: 'Other' },
];

export interface FilmMediaPatch {
  poster_url?: string | null;
  poster_promo_url?: string | null;
  landscape_poster_url?: string | null;
  landscape_promo_url?: string | null;
  frames?: string[];
  active_frame_index?: number;
  trailer_url?: string | null;
  extras?: ExtraItem[];
}

export const MAX_FRAMES = 10;

const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25MB

/** Reject non-image / SVG uploads before they reach the public film-images
 *  bucket (SVG/HTML in a public bucket is a stored-XSS vector). */
export function validateImageFile(file: File): string | null {
  const ok = file.type === 'image/png'
    || file.type === 'image/jpeg'
    || file.type === 'image/webp'
    || file.type === 'image/gif'
    || file.type === 'image/avif';
  if (!ok) return 'Only PNG, JPG, WEBP, GIF or AVIF images are allowed.';
  if (file.size > MAX_IMAGE_BYTES) return 'Image must be under 25MB.';
  return null;
}

export function newExtraId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `x-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function legacyToExtras(bts: string[] | null | undefined): ExtraItem[] {
  return (bts || [])
    .filter(Boolean)
    .map((url, i) => ({ id: `legacy-${i}`, kind: 'bts' as const, label: '', url, source: 'upload' as const }));
}

// Upload an image at full resolution (no resizing/compression) to the
// `film-images` bucket, namespaced under the user's folder.
export async function uploadFilmImage(file: File, folder: string, name?: string): Promise<{ url: string; error?: string }> {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { url: '', error: 'You must be logged in' };

    const imgErr = validateImageFile(file);
    if (imgErr) return { url: '', error: imgErr };

    const ext = (file.name.split('.').pop() || 'png').toLowerCase();
    const base = name || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const path = `${user.id}/${folder}/${base}.${ext}`;

    const { error } = await supabase.storage.from('film-images').upload(path, file, {
      cacheControl: '3600',
      upsert: true,
    });
    if (error) return { url: '', error: error.message };

    const { data: { publicUrl } } = supabase.storage.from('film-images').getPublicUrl(path);
    return { url: publicUrl };
  } catch (err) {
    return { url: '', error: err instanceof Error ? err.message : 'Image upload failed' };
  }
}

// Upload a trailer/extra video to the `films` bucket (progressive playback for
// now; HLS transit is a follow-up once the worker supports per-asset jobs).
export async function uploadFilmVideo(filmId: number, file: File): Promise<{ url: string; error?: string }> {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { url: '', error: 'You must be logged in' };

    const ext = file.name.split('.').pop() || 'mp4';
    const path = `${user.id}/${filmId}/extra-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('films').upload(path, file);
    if (error) return { url: '', error: error.message };

    const { data: { publicUrl } } = supabase.storage.from('films').getPublicUrl(path);
    return { url: publicUrl };
  } catch (err) {
    return { url: '', error: err instanceof Error ? err.message : 'Video upload failed' };
  }
}


// Subtitle files for the upload wizard (sidecar tracks the player renders over
// the stream; embedded tracks stay in the manifest). Text-only: SRT/VTT/ASS/SSA.
export async function uploadSubtitle(filmId: number, file: File): Promise<{ url: string; error?: string }> {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { url: '', error: 'You must be logged in' };

    const ext = (file.name.split('.').pop() || 'srt').toLowerCase();
    if (!['srt', 'vtt', 'ass', 'ssa'].includes(ext)) {
      return { url: '', error: 'Only SRT, VTT, ASS or SSA subtitle files are allowed.' };
    }
    if (file.size > 5 * 1024 * 1024) return { url: '', error: 'Subtitle file must be under 5MB.' };

    const path = user.id + '/' + filmId + '/sub-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
    const { error } = await supabase.storage.from('films').upload(path, file, { upsert: true });
    if (error) return { url: '', error: error.message };

    const { data: { publicUrl } } = supabase.storage.from('films').getPublicUrl(path);
    return { url: publicUrl };
  } catch (err) {
    return { url: '', error: err instanceof Error ? err.message : 'Subtitle upload failed' };
  }
}

// Persist any subset of the film media fields. When frames / the active frame
// change, hero_url is kept in sync with the active frame so existing surfaces
// (browse columns, landing hero slides, film page) keep working unchanged.
export async function updateFilmMedia(filmId: number, patch: FilmMediaPatch): Promise<{ error?: string }> {
  try {
    const supabase = createClient();
    const row: Record<string, unknown> = {};

    if (patch.poster_url !== undefined) row.poster_url = patch.poster_url;
    if (patch.poster_promo_url !== undefined) row.poster_promo_url = patch.poster_promo_url;
    if (patch.landscape_poster_url !== undefined) row.landscape_poster_url = patch.landscape_poster_url;
    if (patch.landscape_promo_url !== undefined) row.landscape_promo_url = patch.landscape_promo_url;
    if (patch.trailer_url !== undefined) row.trailer_url = patch.trailer_url;
    if (patch.extras !== undefined) row.extras = patch.extras;

    if (patch.frames !== undefined) row.frames = patch.frames;
    if (patch.active_frame_index !== undefined) row.active_frame_index = patch.active_frame_index;

    if (patch.frames !== undefined || patch.active_frame_index !== undefined) {
      const frames = patch.frames ?? (await currentFrames(filmId));
      const idx = patch.active_frame_index ?? (await currentActiveIndex(filmId));
      const active = frames.length > 0 ? frames[Math.min(Math.max(idx, 0), frames.length - 1)] : null;
      row.hero_url = active || null;
    }

    if (Object.keys(row).length === 0) return {};

    const { error } = await (supabase.from('films') as any).update(row).eq('id', filmId);
    return error ? { error: error.message } : {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Failed to save media' };
  }
}

async function currentFrames(filmId: number): Promise<string[]> {
  const supabase = createClient();
  const { data } = await (supabase.from('films') as any).select('frames').eq('id', filmId).single();
  return Array.isArray(data?.frames) ? data.frames : [];
}

async function currentActiveIndex(filmId: number): Promise<number> {
  const supabase = createClient();
  const { data } = await (supabase.from('films') as any).select('active_frame_index').eq('id', filmId).single();
  return Number.isInteger(data?.active_frame_index) ? data.active_frame_index : 0;
}