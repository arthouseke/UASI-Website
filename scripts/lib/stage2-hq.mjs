// Stage 2: HQ Tier Encode (1080p/4K HEVC+VP9)
// Spec: Stage 2 (all sections)
// Video-only encodes for quality-chasing tier (pure CRF, 10-bit)

import { ffmpegProgress } from './ingest-core.mjs';
import { SEGMENT_DURATION_SECONDS } from './presets.mjs';
import { mkdirSync } from 'fs';
import { join } from 'path';

/**
 * Run Stage 2: Encode 1080p/4K HEVC/VP9 HQ tier
 * @param {number} threads - Thread cap (gets majority — HEVC slow preset dominates)
 * @param {Function} onPct - Optional (pct) => void progress reporter
 */
export async function runStage2(supabase, job, sourcePath, workDir, threads = 12, onPct) {
  console.log(`[stage2] job ${job.id}: encoding HQ tier (threads=${threads})`);

  try {
    // Get source metadata + preset
    const { data: assets } = await supabase.from('film_assets')
      .select('source_height, frame_rate, runtime_seconds, source_bit_depth, color_primaries, color_transfer, color_space, color_range, hdr_format')
      .eq('film_id', job.film_id)
      .eq('kind', 'source')
      .single();

    if (!assets) throw new Error('source asset not found');

    const sourceHeight = assets.source_height;
    const preset = job.selected_preset || 'premium';
    const fps = assets.frame_rate || 24;
    const durationSec = assets.runtime_seconds || 0;
    const gop = Math.round(fps * SEGMENT_DURATION_SECONDS);

    const stagingDir = join(workDir, 'video');
    mkdirSync(stagingDir, { recursive: true });

    // Define potential rungs
    const allRungs = [
      { name: '1080p_hevc', height: 1080, codec: 'hevc', crf: 18 },
      { name: '1080p_vp9',  height: 1080, codec: 'vp9',  crf: 26 },
      { name: '4k_hevc',    height: 2160, codec: 'hevc', crf: 18 },
      { name: '4k_vp9',     height: 2160, codec: 'vp9',  crf: 26 },
    ];

    // Eligibility check (spec 2.3)
    const eligible = [];

    // 1080p HEVC: Premium, Standard, Compact
    if (sourceHeight >= 1080) eligible.push(allRungs[0]);

    // 1080p VP9: Premium, Standard
    if (sourceHeight >= 1080 && ['premium', 'standard'].includes(preset)) eligible.push(allRungs[1]);

    // 4K HEVC: Premium only
    if (sourceHeight >= 2160 && preset === 'premium') eligible.push(allRungs[2]);

    // 4K VP9: Premium only. Broad-browser 4K is carried by VP9 (Chrome/Edge on
    // Windows decode VP9 everywhere, while HEVC needs the OS codec pack), so a
    // Windows viewer still gets a 4K rung. HEVC stays for devices that have it.
    if (sourceHeight >= 2160 && preset === 'premium') eligible.push(allRungs[3]);

    if (eligible.length === 0) {
      console.log(`[stage2] job ${job.id}: COMPLETE — no HQ rungs eligible (source < 1080p)`);
      await supabase.from('transcode_jobs').update({ stage2_status: 'complete', stage2_pct: 100 }).eq('id', job.id);
      return;
    }

    // Color/HDR params (spec 2.4)
    const colorPrimaries = assets.color_primaries || 'bt709';
    const colorTransfer = assets.color_transfer || 'bt709';
    const colorSpace = assets.color_space || 'bt709';
    const colorRange = assets.color_range === 'pc' ? 'pc' : 'tv';

    // Source-adaptive bit depth (decision): native 8-bit SDR sources get 8-bit
    // encodes (main / VP9 profile 0) — same CRF quality, smaller + faster. HDR
    // or ≥10-bit sources keep 10-bit (main10 / VP9 profile 2) for banding headroom.
    const source10Bit = Number(assets.source_bit_depth || 8) > 8;
    const isHdr = ['hdr10', 'hlg'].includes(assets.hdr_format);
    const tenBit = source10Bit || isHdr;
    const pixFmt = tenBit ? 'yuv420p10le' : 'yuv420p';
    const x265Profile = tenBit ? 'main10' : 'main';
    const vp9Profile = tenBit ? '2' : '0';

    const hdrParams = isHdr ? ':hdr10=1' : '';

    const encodeOpts = {
      sourcePath,
      stagingDir,
      gop,
      durationSec,
      jobId: job.id,
      colorPrimaries,
      colorTransfer,
      colorSpace,
      colorRange,
      hdrParams,
      threads,
      onPct,
      pixFmt,
      x265Profile,
      vp9Profile,
      tenBit,
    };

    // Encode HEVC rungs first, VP9 last (avoid core contention with row-mt)
    const hevcRungs = eligible.filter(r => r.codec === 'hevc');
    const vp9Rungs = eligible.filter(r => r.codec === 'vp9');

    for (const rung of hevcRungs) {
      await encodeHevc(rung, encodeOpts);
    }
    for (const rung of vp9Rungs) {
      await encodeVp9(rung, encodeOpts);
    }

    // Mark complete
    await supabase.from('transcode_jobs').update({
      stage2_status: 'complete',
      stage2_pct: 100,
    }).eq('id', job.id);

    console.log(`[stage2] job ${job.id}: COMPLETE — ${eligible.length} HQ rungs encoded`);

  } catch (err) {
    console.error(`[stage2] job ${job.id} FAILED: ${err.message}`);
    await supabase.from('transcode_jobs').update({
      status: 'failed_stage2',
      stage2_status: 'failed',
      error: err.message,
    }).eq('id', job.id);
    throw err;
  }
}

/**
 * Encode an HEVC rung (spec 2.5)
 */
async function encodeHevc(rung, opts) {
  const { sourcePath, stagingDir, gop, durationSec, jobId, colorPrimaries, colorTransfer, colorSpace, colorRange, hdrParams, threads, onPct, pixFmt, x265Profile } = opts;
  const outPath = join(stagingDir, `${rung.name}.mp4`);

  console.log(`[stage2] job ${jobId}: encoding ${rung.name} (${pixFmt})...`);

  await ffmpegProgress([
    '-y', '-i', sourcePath,
    '-vf', `scale=-2:${rung.height}`,
    '-c:v', 'libx265',
    '-preset', 'slow',
    '-pix_fmt', pixFmt,
    '-crf', String(rung.crf),
    '-threads', String(threads),
    '-x265-params', `profile=${x265Profile}:repeat-headers=1:colorprim=${colorPrimaries}:transfer=${colorTransfer}:colormatrix=${colorSpace}${hdrParams}`,
    '-color_primaries', colorPrimaries,
    '-color_trc', colorTransfer,
    '-colorspace', colorSpace,
    '-color_range', colorRange,
    '-g', String(gop),
    '-keyint_min', String(gop),
    '-sc_threshold', '0',
    '-force_key_frames', 'expr:gte(t,n_forced*4)',
    '-an', // no audio (spec 2.1)
    '-movflags', '+faststart',
    '-f', 'mp4',
    outPath,
  ], {
    durationSec,
    onProgress: (pct) => {
      if (onPct) onPct(pct);
      if (pct % 10 < 1) console.log(`[stage2] ${rung.name}: ${pct.toFixed(1)}%`);
    },
  });

  console.log(`[stage2] ${rung.name} complete → ${outPath}`);
}

/**
 * Encode a VP9 rung (spec 2.5)
 */
async function encodeVp9(rung, opts) {
  const { sourcePath, stagingDir, gop, durationSec, jobId, colorPrimaries, colorTransfer, colorSpace, colorRange, threads, onPct, pixFmt, vp9Profile } = opts;
  const outPath = join(stagingDir, `${rung.name}.mp4`);

  console.log(`[stage2] job ${jobId}: encoding ${rung.name} (${pixFmt})...`);

  await ffmpegProgress([
    '-y', '-i', sourcePath,
    '-vf', `scale=-2:${rung.height}`,
    '-c:v', 'libvpx-vp9',
    '-profile:v', vp9Profile,
    '-pix_fmt', pixFmt,
    '-crf', String(rung.crf),
    '-b:v', '0', // crucial for true CRF (spec 2.5)
    '-cpu-used', '2',
    '-row-mt', '1', // crucial for speed (spec 2.5)
    '-threads', String(threads),
    '-g', String(gop),
    '-keyint_min', String(gop),
    '-color_primaries', colorPrimaries,
    '-color_trc', colorTransfer,
    '-colorspace', colorSpace,
    '-color_range', colorRange,
    '-an',
    '-f', 'mp4',
    outPath,
  ], {
    durationSec,
    onProgress: (pct) => {
      if (onPct) onPct(pct);
      if (pct % 10 < 1) console.log(`[stage2] ${rung.name}: ${pct.toFixed(1)}%`);
    },
  });

  console.log(`[stage2] ${rung.name} complete → ${outPath}`);
}
