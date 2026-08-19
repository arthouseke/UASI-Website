import { createClient } from '@/lib/supabase/client';

// Source upload helpers for the upload screens.
// Small files go to Supabase Storage (`films` bucket) exactly as before.
// Large files go straight to R2 in ≤1GB parts using a server-issued multipart
// upload — Supabase Storage caps single objects at 1GB on the free plan, which
// would block features like 5GB+ 4K sources.
//
// Returns the films column to populate: `video_url` (Supabase) or
// `movie_file_url` (R2). Enqueue resolves either as the transcode source.

export const DIRECT_UPLOAD_MIN_BYTES = 900 * 1024 * 1024; // ~900MB — below Supabase's 1GB object cap

export interface UploadSourceResult {
  column: 'video_url' | 'movie_file_url';
  url: string;
  error?: string;
}

interface StartUploadResponse {
  uploadId: string;
  key: string;
  partSize: number;
  parts: { part: number; url: string }[];
}

export async function uploadSourceDirect(
  filmId: number,
  file: File,
  opts?: { onProgress?: (uploaded: number, total: number) => void; signal?: AbortSignal },
): Promise<Omit<UploadSourceResult, 'column'>> {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return { url: '', error: 'You must be logged in' };

    async function api<T>(path: string, body: unknown): Promise<T> {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as any).error || `Request failed (${res.status})`);
      return json as T;
    }

    const start = await api<StartUploadResponse>('/api/upload/start', {
      film_id: filmId, filename: file.name, size: file.size,
    });
    const uploadId = start.uploadId;
    const partSize = start.partSize;

    const etags: { part: number; etag: string }[] = [];
    let uploadedBytes = 0;

    function putPart(part: number, blob: Blob): Promise<string> {
      return new Promise((resolve, reject) => {
        const url = start.parts.find(p => p.part === part)!.url;
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', url);
        xhr.responseType = 'text';
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            uploadedBytes = (part - 1) * partSize + ev.loaded;
            opts?.onProgress?.(Math.min(uploadedBytes, file.size), file.size);
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const etagHeader = xhr.getResponseHeader('ETag') || xhr.getResponseHeader('etag');
            if (!etagHeader) return reject(new Error(`Part ${part} returned no ETag`));
            uploadedBytes = Math.min(part * partSize, file.size);
            opts?.onProgress?.(uploadedBytes, file.size);
            resolve(etagHeader.replace(/^"|"$/g, ''));
          } else {
            reject(new Error(`Part ${part} upload failed (${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error(`Part ${part} upload failed (network error)`));
        xhr.onabort = () => reject(new Error('Upload cancelled'));
        opts?.signal?.addEventListener('abort', () => xhr.abort(), { once: true });
        xhr.send(blob);
      });
    }

    for (const { part } of start.parts) {
      if (opts?.signal?.aborted) throw new Error('Upload cancelled');
      const startByte = (part - 1) * partSize;
      const endByte = Math.min(part * partSize, file.size);
      const blob = file.slice(startByte, endByte);
      const etag = await putPart(part, blob);
      etags.push({ part, etag });
    }

    const complete = await api<{ url: string }>('/api/upload/complete', {
      film_id: filmId, filename: file.name, size: file.size, uploadId, parts: etags,
    });
    return { url: complete.url };
  } catch (err) {
    return { url: '', error: err instanceof Error ? err.message : 'Upload failed' };
  }
}

export async function uploadSourceSupabase(
  filmId: number,
  file: File,
): Promise<Omit<UploadSourceResult, 'column'>> {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { url: '', error: 'You must be logged in' };

    const ext = file.name.split('.').pop() || 'mp4';
    const path = `${user.id}/${filmId}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('films').upload(path, file);
    if (error) return { url: '', error: error.message };
    const { data: { publicUrl } } = supabase.storage.from('films').getPublicUrl(path);
    return { url: publicUrl };
  } catch (err) {
    return { url: '', error: err instanceof Error ? err.message : 'Upload failed' };
  }
}

export async function uploadSource(
  filmId: number,
  file: File,
  opts?: { onProgress?: (uploaded: number, total: number) => void; signal?: AbortSignal },
): Promise<UploadSourceResult> {
  if (file.size > DIRECT_UPLOAD_MIN_BYTES) {
    const { url, error } = await uploadSourceDirect(filmId, file, opts);
    return error ? { column: 'movie_file_url', url: '', error } : { column: 'movie_file_url', url };
  }
  const { url, error } = await uploadSourceSupabase(filmId, file);
  return error ? { column: 'video_url', url: '', error } : { column: 'video_url', url };
}