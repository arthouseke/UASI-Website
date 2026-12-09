import { createClient } from '@/lib/supabase/client';

// Source upload helpers for the upload screens.
// All sources go to R2 via multipart upload with XHR progress tracking.
// Single-part uploads (files <1GB) still use the multipart API with one part
// so the client gets the same progress interface for all file sizes.
//
// Returns 'movie_file_url' (R2 public URL) for all uploads.
//
// **Resumable uploads:** State persisted to localStorage after each part.
// If page reloads/navigates away, upload can resume from last completed part.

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

export interface ResumeState {
  filmId: number;
  uploadId: string;
  key: string;
  fileName: string;
  fileSize: number;
  partSize: number;
  totalParts: number;
  completedParts: { part: number; etag: string }[];
  lastUpdated: number;
}

function getResumeKey(filmId: number): string {
  return `upload_resume_${filmId}`;
}

export function saveResumeState(state: ResumeState): void {
  try {
    localStorage.setItem(getResumeKey(state.filmId), JSON.stringify(state));
  } catch (e) {
    console.warn('[uploadSource] Failed to save resume state:', e);
  }
}

export function loadResumeState(filmId: number): ResumeState | null {
  try {
    const saved = localStorage.getItem(getResumeKey(filmId));
    if (!saved) return null;
    const state = JSON.parse(saved) as ResumeState;
    // Expire stale resume states (older than 7 days)
    if (Date.now() - state.lastUpdated > 7 * 24 * 60 * 60 * 1000) {
      clearResumeState(filmId);
      return null;
    }
    return state;
  } catch (e) {
    console.warn('[uploadSource] Failed to load resume state:', e);
    return null;
  }
}

export function clearResumeState(filmId: number): void {
  try {
    localStorage.removeItem(getResumeKey(filmId));
  } catch (e) {
    console.warn('[uploadSource] Failed to clear resume state:', e);
  }
}

export function canResumeUpload(filmId: number, file: File): ResumeState | null {
  const saved = loadResumeState(filmId);
  if (!saved) return null;
  // Validate file matches saved upload
  if (saved.fileName !== file.name || saved.fileSize !== file.size) {
    clearResumeState(filmId);
    return null;
  }
  // Must have some completed parts to resume
  if (saved.completedParts.length === 0) return null;
  return saved;
}

export async function uploadSourceR2(
  filmId: number,
  file: File,
  opts?: { 
    onProgress?: (uploaded: number, total: number) => void; 
    signal?: AbortSignal;
    resumeState?: ResumeState; // Pass saved state to resume
  },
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
      if (!token) throw new Error('Your session expired. Sign in again and retry the upload.');
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) throw new Error('Your session expired. Sign in again and retry the upload.');
        throw new Error((json as any).error || `Request failed (${res.status})`);
      }
      return json as T;
    }

    // Resume from saved state if provided, otherwise start fresh
    let uploadId: string;
    let partSize: number;
    let start: StartUploadResponse;
    const etags: { part: number; etag: string }[] = [];
    
    if (opts?.resumeState) {
      // Resuming - reuse saved uploadId and parts
      uploadId = opts.resumeState.uploadId;
      partSize = opts.resumeState.partSize;
      etags.push(...opts.resumeState.completedParts);
      // Reconstruct start response for part URLs (need fresh presigned URLs)
      start = await api<StartUploadResponse>('/api/upload/start', {
        film_id: filmId, filename: file.name, size: file.size,
      });
      // Override uploadId with saved one (backend should handle resume)
      uploadId = opts.resumeState.uploadId;
      console.log(`[uploadSource] Resuming upload: ${etags.length}/${opts.resumeState.totalParts} parts already uploaded`);
    } else {
      // Fresh upload
      start = await api<StartUploadResponse>('/api/upload/start', {
        film_id: filmId, filename: file.name, size: file.size,
      });
      uploadId = start.uploadId;
      partSize = start.partSize;
    }

    let uploadedBytes = opts?.resumeState ? opts.resumeState.completedParts.length * partSize : 0;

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
        // A status of 0 means the browser never got a response at all, which for
        // a presigned R2 PUT is almost always the bucket's CORS rule refusing
        // this origin's preflight (or a dropped connection) — not a bad file.
        xhr.onerror = () => reject(new Error(
          `Part ${part} upload failed. The request never reached storage. `
          + 'That is usually this page\'s origin missing from the bucket CORS policy, or a dropped connection.',
        ));
        xhr.onabort = () => reject(new Error('Upload cancelled'));
        opts?.signal?.addEventListener('abort', () => xhr.abort(), { once: true });
        xhr.send(blob);
      });
    }

    for (const { part } of start.parts) {
      if (opts?.signal?.aborted) throw new Error('Upload cancelled');
      
      // Skip already-uploaded parts when resuming
      const alreadyUploaded = etags.find(e => e.part === part);
      if (alreadyUploaded) {
        console.log(`[uploadSource] Skipping part ${part} (already uploaded)`);
        // Update progress to reflect skipped part
        uploadedBytes = Math.min(part * partSize, file.size);
        opts?.onProgress?.(uploadedBytes, file.size);
        continue;
      }
      
      const startByte = (part - 1) * partSize;
      const endByte = Math.min(part * partSize, file.size);
      const blob = file.slice(startByte, endByte);
      const etag = await putPart(part, blob);
      etags.push({ part, etag });
      
      // Save resume state after each successful part
      saveResumeState({
        filmId,
        uploadId,
        key: start.key,
        fileName: file.name,
        fileSize: file.size,
        partSize,
        totalParts: start.parts.length,
        completedParts: etags,
        lastUpdated: Date.now(),
      });
    }

    const complete = await api<{ url: string }>('/api/upload/complete', {
      film_id: filmId, filename: file.name, size: file.size, uploadId, parts: etags,
    });
    
    // Clear resume state on successful completion
    clearResumeState(filmId);
    
    return { url: complete.url };
  } catch (err) {
    // Don't clear resume state on error - allow resume
    return { url: '', error: err instanceof Error ? err.message : 'Upload failed' };
  }
}

export async function uploadSource(
  filmId: number,
  file: File,
  opts?: { 
    onProgress?: (uploaded: number, total: number) => void; 
    signal?: AbortSignal;
    resumeState?: ResumeState;
  },
): Promise<UploadSourceResult> {
  // All sources go to R2 via the multipart upload API, regardless of size.
  // Files <1GB use a single part; larger files use multiple 1GB parts.
  const { url, error } = await uploadSourceR2(filmId, file, opts);
  return error ? { column: 'movie_file_url', url: '', error } : { column: 'movie_file_url', url };
}