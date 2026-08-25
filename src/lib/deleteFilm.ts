import { createClient } from '@/lib/supabase/client';

// Client-side helper to delete a film and all its associated data.
// Returns { ok: true } on success or { error: string } on failure.
export async function deleteFilm(filmId: number): Promise<{ ok?: boolean; error?: string }> {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return { error: 'You must be logged in' };

    const res = await fetch('/api/films/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ film_id: filmId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { error: json.error || `Delete failed (${res.status})` };
    return { ok: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Delete failed' };
  }
}
