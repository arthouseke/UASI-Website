/**
 * Resolving the one URL a player is given.
 *
 * `/api/media/token` is the only place authorization is decided (session, the
 * film's public/release gate, owner/admin scope). This helper is the client half:
 * ask for the entry URL, and fall back to the film's stored URL *only* while the
 * Worker is not deployed yet — that bridge is what makes the migration
 * reversible, and it disappears the moment `MEDIA_ORIGIN` is set, because a
 * private bucket answers the stored URL with 403.
 *
 * Two answers are deliberately **not** bridged:
 *   401 — the caller has no session. Handing them a legacy public URL would
 *         reopen exactly the hole the token endpoint exists to close.
 *   404 — the film is missing *or* not this caller's. Same answer for both, so
 *         film ids cannot be probed, and no legacy URL is leaked either way.
 */

export async function fetchMediaEntry(
  filmId: number | null | undefined,
  fallback: string | null,
): Promise<string | null> {
  if (!filmId || !Number.isFinite(filmId) || filmId <= 0) return fallback;

  let response: Response;
  try {
    response = await fetch(`/api/media/token?film=${filmId}`, { cache: 'no-store' });
  } catch {
    return fallback;
  }

  if (response.status === 401 || response.status === 404) return null;

  if (response.ok) {
    try {
      const data = (await response.json()) as { url?: string | null };
      if (typeof data?.url === 'string' && data.url) return data.url;
    } catch {
      /* fall through to the legacy bridge */
    }
    // `{ url: null }` means the Worker is not configured, or the film has no
    // packaged ladder — both are the pre-cutover state, so the stored URL stands.
    return fallback;
  }

  return fallback;
}
