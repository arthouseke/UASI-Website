// Stage 5: Promotion (Pointer Flip)
// No copying happens here. Promotion is a single DB transaction.
// The packaged CMAF already lives at its permanent path cmaf/<filmId>/<jobId>/.
// Promotion just points films.video_url at it.

import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { BUCKET, PUBLIC_BASE, getSecret } from './ingest-core.mjs';

/**
 * Run Stage 5: Pointer-flip promotion + source cleanup.
 * Budget was already incremented in Stage 4.
 */
export async function runStage5(supabase, r2, job, workDir) {
  console.log(`[stage5] job ${job.id}: promoting to live (pointer flip)`);

  try {
    const filmId = job.film_id;

    // ── 1. Build the permanent URLs ──
    const cmafPath = `cmaf/${filmId}/${job.id}`;
    const hlsUrl = `${PUBLIC_BASE}/${cmafPath}/master.m3u8`;
    const dashUrl = `${PUBLIC_BASE}/${cmafPath}/master.mpd`;

    // ── 2. Record the OLD job ID before flipping, for later GC ──
    const { data: curFilm } = await supabase.from('films')
      .select('video_url, metadata').eq('id', filmId).single();

    let metadata = {};
    try {
      metadata = (curFilm?.metadata && typeof curFilm.metadata === 'object') ? curFilm.metadata : {};
    } catch { /* noop */ }

    // Store old version info so a GC script can clean it after the grace window
    const previousVersions = Array.isArray(metadata.previous_versions)
      ? metadata.previous_versions
      : [];

    if (curFilm?.video_url) {
      // Extract old job ID from the URL pattern cmaf/<filmId>/<oldJobId>/master.m3u8
      const oldMatch = curFilm.video_url.match(/cmaf\/\d+\/(\d+)\//);
      if (oldMatch && oldMatch[1] !== String(job.id)) {
        previousVersions.push({
          job_id: parseInt(oldMatch[1]),
          url: curFilm.video_url,
          superseded_at: new Date().toISOString(),
        });
      }
    }

    metadata.previous_versions = previousVersions;
    metadata.promoted_at = new Date().toISOString();
    metadata.hls_url = hlsUrl;
    metadata.dash_url = dashUrl;

    // ── 3. Pointer flip — single DB transaction ──
    const update = {
      video_url: hlsUrl,
      dash_url: dashUrl,
      metadata,
    };

    // Runtime is derived data: the Stage-0 probe wrote film_assets
    // .runtime_seconds, so promotion is the one place that stamps films.runtime
    // (whole minutes). The wizard never edits it; a re-encode refreshes it.
    const { data: sourceAsset } = await supabase.from('film_assets')
      .select('runtime_seconds')
      .eq('film_id', filmId)
      .eq('kind', 'source')
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    const runtimeSeconds = Number(sourceAsset?.runtime_seconds);
    if (Number.isFinite(runtimeSeconds) && runtimeSeconds > 0) {
      update.runtime = Math.max(1, Math.round(runtimeSeconds / 60));
      // Exact seconds too: films.runtime is whole minutes, so a 2m21s short
      // would otherwise read "2m" on the film page.
      metadata.runtime_seconds = Number(runtimeSeconds.toFixed(2));
    }

    const { error } = await supabase.from('films').update(update).eq('id', filmId);

    if (error) throw new Error(`film update failed: ${error.message}`);

    console.log(`[stage5] films.video_url → ${hlsUrl}`);
    console.log(`[stage5] films.dash_url  → ${dashUrl}`);
    if (update.runtime) console.log(`[stage5] films.runtime   → ${update.runtime} min`);

    // ── 4. Delete source file (unless retention is requested) ──
    // DELETE_SOURCE may live in the process env OR .env.local: the worker is
    // launched as `node scripts/worker.mjs` (no --env-file), so fall back to
    // the file-based read like getWorkDir does. Default when unset = delete.
    const deleteSource = (process.env.DELETE_SOURCE ?? getSecret('DELETE_SOURCE')) !== '0';
    if (deleteSource) {
      console.log(`[stage5] deleting source file...`);

      // Find the source key from the job
      const { data: jobData } = await supabase.from('transcode_jobs')
        .select('source_url').eq('id', job.id).single();

      if (jobData?.source_url) {
        try {
          const sourceKey = new URL(jobData.source_url).pathname.replace(/^\//, '');
          await r2.send(new DeleteObjectsCommand({
            Bucket: BUCKET,
            Delete: { Objects: [{ Key: sourceKey }], Quiet: true },
          }));
          console.log(`[stage5] source deleted: ${sourceKey}`);
        } catch (sourceErr) {
          console.warn(`[stage5] source delete failed (non-fatal): ${sourceErr.message}`);
        }
      }
    }

    // ── 5. Mark the job complete ──
    await supabase.from('transcode_jobs').update({
      status: 'promoted',
      finished_at: new Date().toISOString(),
    }).eq('id', job.id);

    console.log(`[stage5] job ${job.id}: COMPLETE`);

  } catch (err) {
    // Do NOT set a terminal status here — the worker's runPromotion wrapper owns
    // the retry/terminal state (queued_for_promotion → failed_promotion) so the
    // two never fight. Just surface the error and rethrow.
    console.error(`[stage5] job ${job.id} FAILED: ${err.message}`);
    throw err;
  }
}