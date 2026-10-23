import { createClient } from '@/lib/supabase/client';

// Client-side helper: after a film row exists with a source file, tell the
// backend to create a transcode job for the worker.
export async function enqueueTranscode(filmId: number, preset = 'premium'): Promise<{ jobId?: number; error?: string }> {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return { error: 'You must be logged in' };

    const res = await fetch('/api/transcode/enqueue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ film_id: filmId, preset }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { error: json.error || `Enqueue failed (${res.status})` };
    return { jobId: json.job?.id };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Enqueue failed' };
  }
}

export async function resumeTranscodeStage(jobId: number): Promise<{ error?: string; validation?: string }> {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return { error: 'You must be logged in' };

    const res = await fetch('/api/transcode/retry-stage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ job_id: jobId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        error: json.error || `Resume failed (${res.status})`,
        validation: typeof json.validation === 'string' ? json.validation : undefined,
      };
    }
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Resume failed' };
  }
}
