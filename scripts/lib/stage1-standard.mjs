// Stage 1: Standard Tier Encode (480p/720p H.264)
// Spec: Stage 1 (all sections)
// Video-only encodes for compatibility floor — decoded by everything

import { ffmpegProgress } from './ingest-core.mjs';
import { SEGMENT_DURATION_SECONDS } from './presets.mjs';
import { mkdirSync } from 'fs';
import { join } from 'path';

/**
 * Run Stage 1: Encode 480p/720p H.264 standard tier
 * @param {number} threads - Thread cap for this stage's ffmpeg invocations
 * @param {Function} onPct - Optional (pct) => void progress reporter
 */
export async function runStage1(supabase, job, sourcePath, workDir, threads = 4, onPct) {
  console.log(`[stage1] job ${job.id}: encoding standard tier (threads=${threads})`);

  try {
    // Get source metadata
    const { data: assets } = await supabase.from('film_assets')
      .select('source_height, frame_rate, runtime_seconds')
      .eq('film_id', job.film_id)
      .eq('kind', 'source')
      .single();

    if (!assets) throw new Error('source asset not found');

    const sourceHeight = assets.source_height;
    const fps = assets.frame_rate || 24;
    const durationSec = assets.runtime_seconds || 0;
    const gop = Math.round(fps * SEGMENT_DURATION_SECONDS);

    const stagingDir = join(workDir, 'video');
    mkdirSync(stagingDir, { recursive: true });

    // Define rungs (spec 1.4)
    const rungs = [
      { name: '480p', height: 480, crf: 21, maxrate: '3750k', bufsize: '7500k' },
      { name: '720p', height: 720, crf: 20, maxrate: '6750k', bufsize: '13500k' },
    ];

    // Filter by source height (spec 1.3 — never upscale)
    const eligible = rungs.filter(r => sourceHeight >= r.height);

    if (eligible.length === 0) {
      console.warn(`[stage1] source too low (${sourceHeight}p) — no standard rungs qualify`);
      // Fallback: single rung at source height (spec 1.3)
      eligible.push({
        name: `${sourceHeight}p`,
        height: sourceHeight,
        crf: 21,
        maxrate: '3750k',
        bufsize: '7500k',
      });
    }

    // Encode rungs sequentially (shared thread cap — concurrent across stages, not within)
    for (const rung of eligible) {
      await encodeRung(rung, {
        sourcePath,
        stagingDir,
        gop,
        durationSec,
        jobId: job.id,
        threads,
        onPct,
      });
    }

    // Mark complete
    await supabase.from('transcode_jobs').update({
      stage1_status: 'complete',
      stage1_pct: 100,
    }).eq('id', job.id);

    console.log(`[stage1] job ${job.id}: COMPLETE — ${eligible.length} rungs encoded`);

  } catch (err) {
    console.error(`[stage1] job ${job.id} FAILED: ${err.message}`);
    await supabase.from('transcode_jobs').update({
      status: 'failed_stage1',
      stage1_status: 'failed',
      error: err.message,
    }).eq('id', job.id);
    throw err;
  }
}

/**
 * Encode a single H.264 rung (spec 1.4)
 */
async function encodeRung(rung, { sourcePath, stagingDir, gop, durationSec, jobId, threads, onPct }) {
  const outPath = join(stagingDir, `${rung.name}_h264.mp4`);
  console.log(`[stage1] job ${jobId}: encoding ${rung.name}...`);

  await ffmpegProgress([
    '-y', '-i', sourcePath,
    '-vf', `scale=-2:${rung.height}`,
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-profile:v', 'high',
    '-level', '4.0',
    '-pix_fmt', 'yuv420p',
    '-crf', String(rung.crf),
    '-maxrate', rung.maxrate,
    '-bufsize', rung.bufsize,
    '-g', String(gop),
    '-keyint_min', String(gop),
    '-sc_threshold', '0',
    '-force_key_frames', 'expr:gte(t,n_forced*4)',
    '-threads', String(threads),
    '-an',
    '-movflags', '+faststart',
    '-f', 'mp4',
    outPath,
  ], {
    durationSec,
    onProgress: (pct) => {
      if (onPct) onPct(pct);
      if (pct % 10 < 1) {
        console.log(`[stage1] ${rung.name}: ${pct.toFixed(1)}%`);
      }
    },
  });

  console.log(`[stage1] ${rung.name} complete → ${outPath}`);
}
