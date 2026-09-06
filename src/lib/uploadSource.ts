import { createClient } from '@/lib/supabase/client';

// Source upload helpers for the upload screens.
// All sources go to R2 via multipart upload with XHR progress tracking.
// Single-part uploads (files <1GB) still use the multipart API with one part
// so the client gets the same progress interface for all file sizes.
//
// Returns 'movie_file_url' (R2 public URL) for all uploads.

export const MULTIPART_THRESHOLD_BYTES = 1024 * 1024 * 1024; // 1GB — single part below, multiple parts above

export interface UploadSourceResult {
  column: 'movie_file_url';
  url: string;
  error?: string;
}

interface StartUploadResponse {
  uploadId: string;
  key: string;
  partSize: number;
  parts: { part: number; url: string }[];
}

export async function uploadSourceR2(
  filmId: number,
  file: File,
  opts?: { onProgress?: (uploaded: number, total: number) => void; signal?: AbortSignal },
): Promise<Omit<UploadSourceResult, 'column'>> {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { url: '', error: 'You must be logged in' };

    // Fetch a FRESH token immediately before each API call. The access token
    // captured up front can expire (or be rotated by auto-refresh) during the
    // long multi-part PUT phase, which previously made `/api/upload/complete`
    // fail with 401 "Unauthorized" right at the end of a large upload.
    async function api<T>(path: string, body: unknown): Promise<T> {
      const { data: { session: s } } = await supabase.auth.getSession();
      const token = s?.access_token;
      if (!token) throw new Error('Your session expired — please retry the upload.');
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) throw new Error('Your session expired — please retry the upload.');
        throw new Error((json as any).error || `Request failed (${res.status})`);
      }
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

export async function uploadSource(
  filmId: number,
  file: File,
  opts?: { onProgress?: (uploaded: number, total: number) => void; signal?: AbortSignal },
): Promise<UploadSourceResult> {
  // All sources go to R2 via the multipart upload API, regardless of size.
  // Files <1GB use a single part; larger files use multiple 1GB parts.
  const { url, error } = await uploadSourceR2(filmId, file, opts);
  return error ? { column: 'movie_file_url', url: '', error } : { column: 'movie_file_url', url };
}