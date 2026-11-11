import { NextRequest, NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import type { Database } from '@/lib/supabase/types';
import { buildMediaEntryUrl, MANIFEST_TTL_SECONDS, mediaOrigin, mediaSigningSecret } from '@/lib/mediaToken';
import { resolveLadder } from '@/lib/mediaUrl';

type FilmRow = Database['public']['Tables']['films']['Row'];

/**
 * The hand-written `Database` type does not satisfy supabase-js's schema
 * constraints, so an explicit column list resolves to `never`. Naming the row
 * shape from the same `Row` type keeps the columns real (a typo in the select
 * still breaks the `Pick`) without an `any` anywhere.
 */
type GateFilm = Pick<FilmRow, 'id' | 'creator_id' | 'status' | 'release_at' | 'video_url'>;
type GateProfile = Pick<Database['public']['Tables']['profiles']['Row'], 'super_admin'>;
type PermissionRow = Pick<Database['public']['Tables']['admin_permissions']['Row'], 'permission_key'>;

/**
 * GET /api/media/token?film=636 → { url, scope, expiresIn }
 *
 * Mints the single entry URL a player is given. Everything after that lives on
 * the Worker: it verifies this token, mints its own child tokens while
 * rewriting the manifest, and serves the bytes out of a private bucket.
 *
 * Authorization is decided here and nowhere else, because this is the only side
 * that can read the session cookie and the film's release gate:
 *   public — published (or public) AND released
 *   owner  — the film's creator, or an admin with `content.films`
 *   else   — 404, the same answer a missing film gets, so ids cannot be probed
 */
export async function GET(request: NextRequest) {
  const filmId = Number(request.nextUrl.searchParams.get('film'));
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ url: null, error: 'film required' }, { status: 400 });
  }

  // Playback is a member action. An anonymous caller gets no token, which is the
  // whole difference between this and the public bucket it replaces.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ url: null, error: 'unauthorized' }, { status: 401 });
  }

  // Service role: the gate is applied below, and the row must be readable even
  // when it is a draft the caller owns but RLS would hide from everyone else.
  const service = createServiceClient();
  const { data: film } = (await service
    .from('films')
    .select('id,creator_id,status,release_at,video_url')
    .eq('id', filmId)
    .maybeSingle()) as unknown as { data: GateFilm | null };

  if (!film) {
    return NextResponse.json({ url: null, error: 'not found' }, { status: 404 });
  }

  const released = !film.release_at || new Date(film.release_at).getTime() <= Date.now();
  // Matches the gate `films-server.ts` applies server-side, which also accepts a
  // legacy `public` status that predates the `FilmStatus` union.
  const status: string = film.status;
  const publiclyVisible = (status === 'published' || status === 'public') && released;

  let scope: 'public' | 'owner' | null = publiclyVisible ? 'public' : null;

  if (!scope) {
    if (film.creator_id === user.id) {
      scope = 'owner';
    } else {
      const { data: profile } = (await service
        .from('profiles')
        .select('super_admin')
        .eq('id', user.id)
        .maybeSingle()) as unknown as { data: GateProfile | null };

      if (profile?.super_admin === true) {
        scope = 'owner';
      } else {
        const { data: permissions } = (await service
          .from('admin_permissions')
          .select('permission_key')
          .eq('user_id', user.id)) as unknown as { data: PermissionRow[] | null };

        if ((permissions || []).some((p) => p.permission_key === 'content.films')) {
          scope = 'owner';
        }
      }
    }
  }

  if (!scope) {
    return NextResponse.json({ url: null, error: 'not found' }, { status: 404 });
  }

  if (!mediaOrigin() || !mediaSigningSecret()) {
    // Rollout step 1: the Worker is not deployed yet, so the client falls back to
    // the stored public URL. Flipping MEDIA_ORIGIN is the cutover.
    return NextResponse.json({ url: null, reason: 'media worker not configured' });
  }

  const ladder = resolveLadder(film.video_url);
  if (!ladder || ladder.filmId === null || !ladder.jobId || ladder.filmId !== filmId) {
    return NextResponse.json({ url: null, reason: 'no packaged manifest' });
  }

  const url = buildMediaEntryUrl({
    filmId,
    jobId: ladder.jobId,
    manifestKey: ladder.key,
    scope,
    userId: user.id,
  });

  return NextResponse.json(
    { url, scope, expiresIn: MANIFEST_TTL_SECONDS },
    { headers: { 'cache-control': 'no-store' } },
  );
}
