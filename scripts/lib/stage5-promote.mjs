// Stage 5: Promotion (Zero-Downtime Swap)
// Spec: Stage 5 (all sections)
// DB pointer flip + staging cleanup + source deletion

import { DeleteObjectsCommand, CopyObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { decrementBudget } from './budget.mjs';
import { BUCKET, PUBLIC_BASE } from './ingest-core.mjs';

/**
 * Run Stage 5: Promote staging to live, cleanup, decrement old budget
 * Spec: Stage 5 §5.2, 5.3, 5.4, 5.5
 */
export async function runStage5(supabase, r2, job, workDir) {
  console.log(`[stage5] job ${job.id}: promoting to live`);

  try {
    const filmId = job.film_id;
    const stagingPrefix = `staging/${filmId}/${job.id}/cmaf/`;
    const livePrefix = `ladder/${filmId}/`;

    // 1. List staging keys (spec 5.2)
    const stagingKeys = await listAllKeys(r2, stagingPrefix);
    console.log(`[stage5] staging has ${stagingKeys.length} objects`);

    // 2. List existing live keys for GC (spec 5.5)
    const oldLiveObjs = await listAllKeysWithSize(r2, livePrefix);
    const oldLiveKeys = oldLiveObjs.map(o => o.Key);
    console.log(`[stage5] live has ${oldLiveKeys.length} existing objects`);

    // 3. Promote in careful order (spec 5.2)
    console.log(`[stage5] copying staging → live...`);

    // First pass: segments & init files
    const segmentKeys = stagingKeys.filter(k =>
      k.endsWith('.m4s') || k.endsWith('init.mp4')
    );

    for (const key of segmentKeys) {
      const destKey = key.replace(stagingPrefix, livePrefix);
      await copyObject(r2, key, destKey);
    }

    // Second pass: rung playlists (all .m3u8 except the master)
    const rungPlaylists = stagingKeys.filter(k =>
      k.endsWith('.m3u8') && k !== `${stagingPrefix}master.m3u8`
    );

    for (const key of rungPlaylists) {
      const destKey = key.replace(stagingPrefix, livePrefix);
      await copyObject(r2, key, destKey);
    }

    // Third pass: master playlists (HLS + DASH)
    const masterKeys = stagingKeys.filter(k =>
      k === `${stagingPrefix}master.m3u8` ||
      k === `${stagingPrefix}manifest.mpd`
    );

    for (const key of masterKeys) {
      const destKey = key.replace(stagingPrefix, livePrefix);
      await copyObject(r2, key, destKey);
    }

    console.log(`[stage5] promotion complete — all ${stagingKeys.length} objects copied`);

    // 4. Wire database (spec 5.3)
    const hlsUrl = `${PUBLIC_BASE}/${livePrefix}master.m3u8`;
    const dashUrl = `${PUBLIC_BASE}/${livePrefix}manifest.mpd`;

    // Read-modify-write the jsonb metadata (supabase-js v2 has no .raw()).
    const { data: cur } = await supabase.from('films').select('metadata').eq('id', filmId).single();
    const metadata = {
      ...(cur?.metadata || {}),
      hls_url: hlsUrl,
      dash_url: dashUrl,
      promoted_at: new Date().toISOString(),
      job_id: job.id,
    };
    await supabase.from('films').update({
      video_url: hlsUrl,
      metadata,
    }).eq('id', filmId);

    console.log(`[stage5] films.video_url → ${hlsUrl}`);

    // 5. Garbage collect stale live objects (spec 5.5)
    const newLiveKeys = stagingKeys.map(k => k.replace(stagingPrefix, livePrefix));
    const staleKeys = oldLiveKeys.filter(k => !newLiveKeys.includes(k));

    if (staleKeys.length > 0) {
      console.log(`[stage5] deleting ${staleKeys.length} stale objects...`);

      // Measure stale bytes before deletion so the budget is decremented
      // accurately (spec 5.4). Sizes come from the live-object listing above.
      const sizeByKey = new Map(oldLiveObjs.map(o => [o.Key, o.Size || 0]));
      const deletedBytes = staleKeys.reduce((sum, k) => sum + (sizeByKey.get(k) || 0), 0);

      await deleteObjects(r2, staleKeys);
      // Decrement budget for deleted bytes (spec 5.4)
      if (deletedBytes > 0) {
        await decrementBudget(supabase, deletedBytes);
        console.log(`[stage5] decremented budget by ${(deletedBytes / 1e9).toFixed(2)}GB`);
      }
    }

    // 6. Delete staging prefix (spec 5.5)
    console.log(`[stage5] deleting staging prefix...`);
    await deletePrefix(r2, `staging/${filmId}/${job.id}/`);

    // 7. Delete source file (spec 5.5)
    if (process.env.DELETE_SOURCE !== '0') {
      console.log(`[stage5] deleting source file...`);
      const sourceKey = new URL(job.source_url).pathname.slice(1); // strip leading /
      await deleteObjects(r2, [sourceKey]);
      console.log(`[stage5] source deleted: ${sourceKey}`);
    }

    // 8. Mark complete (spec 5.6): promotion is a single atomic status flip.
    await supabase.from('transcode_jobs').update({
      status: 'promoted',
      finished_at: new Date().toISOString(),
    }).eq('id', job.id);

    console.log(`[stage5] job ${job.id}: COMPLETE`);

  } catch (err) {
    console.error(`[stage5] job ${job.id} FAILED: ${err.message}`);
    await supabase.from('transcode_jobs').update({
      status: 'failed_stage5',
      error: err.message,
    }).eq('id', job.id);
    throw err;
  }
}

/**
 * Copy single object (with retry)
 */
async function copyObject(r2, sourceKey, destKey, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      await r2.send(new CopyObjectCommand({
        Bucket: BUCKET,
        CopySource: `${BUCKET}/${sourceKey}`,
        Key: destKey,
        MetadataDirective: 'COPY',
      }));
      return;
    } catch (err) {
      if (i === retries - 1) throw err;
      console.warn(`[copyObject] retry ${i + 1}/${retries} for ${destKey}: ${err.message}`);
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

/**
 * List all keys under prefix (paginated)
 */
async function listAllKeys(r2, prefix) {
  const keys = [];
  let token = undefined;

  while (true) {
    const res = await r2.send(new ListObjectsV2Command({
      Bucket: BUCKET,
      Prefix: prefix,
      ContinuationToken: token,
    }));

    if (res.Contents) {
      keys.push(...res.Contents.map(o => o.Key));
    }

    if (!res.IsTruncated) break;
    token = res.NextContinuationToken;
  }

  return keys;
}

/**
 * List all objects under a prefix, including sizes (for budget decrement).
 */
async function listAllKeysWithSize(r2, prefix) {
  const objs = [];
  let token = undefined;

  while (true) {
    const res = await r2.send(new ListObjectsV2Command({
      Bucket: BUCKET,
      Prefix: prefix,
      ContinuationToken: token,
    }));

    if (res.Contents) {
      objs.push(...res.Contents.map(o => ({ Key: o.Key, Size: o.Size || 0 })));
    }

    if (!res.IsTruncated) break;
    token = res.NextContinuationToken;
  }

  return objs;
}

/**
 * Delete multiple objects (batched)
 */
async function deleteObjects(r2, keys) {
  if (keys.length === 0) return;

  const BATCH_SIZE = 1000; // S3 limit
  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    const batch = keys.slice(i, i + BATCH_SIZE);
    await r2.send(new DeleteObjectsCommand({
      Bucket: BUCKET,
      Delete: {
        Objects: batch.map(Key => ({ Key })),
        Quiet: true,
      },
    }));
  }
}

/**
 * Delete all objects under prefix (paginated)
 */
async function deletePrefix(r2, prefix) {
  const keys = await listAllKeys(r2, prefix);
  if (keys.length > 0) {
    await deleteObjects(r2, keys);
    console.log(`[deletePrefix] deleted ${keys.length} objects under ${prefix}`);
  }
}
