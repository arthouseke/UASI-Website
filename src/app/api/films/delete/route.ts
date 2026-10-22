import { NextRequest, NextResponse } from 'next/server';
import { DeleteObjectsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { createServiceClient } from '@/lib/supabase/server';
import { getServerActor, actorCan } from '@/lib/serverAuth';
import { requireAal2 } from '@/lib/adminMfa';
import { createR2ServerClient, r2Bucket } from '@/lib/uploadServer';

// POST { film_id: number }
// Deletes a film and all its associated data (transcode jobs, assets, submissions),
// frees its R2 media (source file, promoted ladder, staging leftovers, legacy
// masters/progressive), and decrements the storage_budget counter so the freed
// space is immediately reclaimed. Only the creator or an admin can delete a film.
export async function POST(request: NextRequest) {
  const supabase = createServiceClient();

  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = userData.user.id;

  let body: { film_id?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }

  const filmId = Number(body.film_id);
  if (!Number.isInteger(filmId) || filmId <= 0) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }

  // Check permissions: creator or admin
  const { data: film } = await (supabase.from('films') as any)
    .select('creator_id')
    .eq('id', filmId)
    .single();
  if (!film) {
    return NextResponse.json({ error: 'Film not found' }, { status: 404 });
  }

  const actor = await getServerActor(supabase, userId);
  const isAdmin = actorCan(actor, 'content.films');

  if (!isAdmin && film.creator_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (isAdmin) {
    const mfaGate = await requireAal2(request, userId);
    if (mfaGate) return mfaGate;
  }

  // ---------------------------------------------------------------------------
  // Free R2 media + decrement the storage budget (source, ladder, staging, and
  // any legacy masters/progressive prefixes) BEFORE removing the DB rows.
  // ---------------------------------------------------------------------------
  try {
    const r2 = createR2ServerClient();
    const prefixes = [
      `sources/${filmId}/`,
      `ladder/${filmId}/`,
      `staging/${filmId}/`,
      `masters/${filmId}/`,
      `progressive/${filmId}/`,
    ];

    const objects: { Key: string; Size: number }[] = [];
    for (const prefix of prefixes) {
      objects.push(...(await listAllKeys(r2, prefix)));
    }

    if (objects.length > 0) {
      await deleteObjects(r2, objects.map(o => o.Key));

      const freedBytes = objects.reduce((sum, o) => sum + (o.Size || 0), 0);
      if (freedBytes > 0) {
        const { data: budget } = await (supabase.from('storage_budget') as any)
          .select('used_bytes').eq('id', 1).single();
        const newUsed = Math.max(0, (budget?.used_bytes || 0) - freedBytes);
        await (supabase.from('storage_budget') as any)
          .update({ used_bytes: newUsed, updated_at: new Date().toISOString() })
          .eq('id', 1);
        console.log(`[films/delete] freed ${(freedBytes / 1e9).toFixed(2)}GB of R2 storage; budget now ${(newUsed / 1e9).toFixed(2)}GB`);
      }
    }
  } catch (r2Error) {
    console.error(`[films/delete] R2 cleanup failed for film ${filmId}:`, r2Error);
    // Continue with DB deletion — orphaned R2 objects are harmless but the film row must go.
  }

  // Delete associated data first (cascading deletes may handle some, but be explicit)
  await (supabase.from('transcode_jobs') as any).delete().eq('film_id', filmId);
  await (supabase.from('film_assets') as any).delete().eq('film_id', filmId);
  await (supabase.from('submissions') as any).delete().eq('film_id', filmId);
  await (supabase.from('cast_crew') as any).delete().eq('film_id', filmId);
  await (supabase.from('watch_history') as any).delete().eq('film_id', filmId);
  await (supabase.from('watchlist') as any).delete().eq('film_id', filmId);

  // Finally delete the film itself
  const { error: deleteError } = await (supabase.from('films') as any)
    .delete()
    .eq('id', filmId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  // Clear the film cache
  try {
    (await import('@/lib/films')).clearCache();
  } catch {
    // noop
  }

  return NextResponse.json({ ok: true });
}

/** List every object (key + size) under a prefix, paginated. */
async function listAllKeys(r2: any, prefix: string): Promise<{ Key: string; Size: number }[]> {
  const objs: { Key: string; Size: number }[] = [];
  let token: string | undefined;
  while (true) {
    const res = await r2.send(new ListObjectsV2Command({
      Bucket: r2Bucket(),
      Prefix: prefix,
      ContinuationToken: token,
    }));
    if (res.Contents) {
      for (const o of res.Contents) {
        if (o.Key) objs.push({ Key: o.Key, Size: o.Size || 0 });
      }
    }
    if (!res.IsTruncated) break;
    token = res.NextContinuationToken;
  }
  return objs;
}

/** Delete objects in batches of 1000 (S3 API limit). */
async function deleteObjects(r2: any, keys: string[]): Promise<void> {
  const BATCH_SIZE = 1000;
  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    const batch = keys.slice(i, i + BATCH_SIZE);
    await r2.send(new DeleteObjectsCommand({
      Bucket: r2Bucket(),
      Delete: { Objects: batch.map(Key => ({ Key })), Quiet: true },
    }));
  }
}
