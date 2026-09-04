// Stage 3: Audio Ladder Encode (Stereo + 5.1 where applicable)
// Spec: Stage 3 (all sections)
// Audio-only elementary streams with proper downmix matrices

import { ffmpeg } from './ingest-core.mjs';
import { mkdirSync } from 'fs';
import { join } from 'path';

/**
 * Run Stage 3: Encode audio ladder.
 * @param {number} threads - Thread cap (AAC is near-zero CPU, minimal allocation)
 */
export async function runStage3(supabase, job, sourcePath, workDir, threads = 2) {
  console.log(`[stage3] job ${job.id}: encoding audio ladder (threads=${threads})`);

  try {
    // Get source metadata + preset
    const { data: assets } = await supabase.from('film_assets')
      .select('audio_channels, audio_channel_layout, audio_codec')
      .eq('film_id', job.film_id)
      .eq('kind', 'source')
      .single();

    if (!assets) throw new Error('source asset not found');

    // A source may contain no audio stream at all (video-only films, silent
    // exports). `audio_channels` is 0 and `audio_codec` null in that case —
    // do NOT fall back to stereo; the pipeline ships video-only and Stage 4
    // packages without an audio track.
    const hasAudio = !!assets.audio_codec && Number(assets.audio_channels) > 0;
    const sourceChannels = hasAudio ? Number(assets.audio_channels) : 0;
    const preset = job.selected_preset || 'premium';

    const stagingDir = join(workDir, 'audio');
    mkdirSync(stagingDir, { recursive: true });

    // Video-only source — skip the audio encode entirely (§1).
    if (!hasAudio) {
      console.log(`[stage3] job ${job.id}: no audio stream in source — skipping audio track (video-only film)`);
      await supabase.from('transcode_jobs').update({
        stage3_status: 'complete',
        stage3_pct: 100,
      }).eq('id', job.id);
      console.log(`[stage3] job ${job.id}: COMPLETE (video-only)`);
      return;
    }

    // Eligibility (spec 3.3)
    const generate5_1 = sourceChannels >= 6 && ['premium', 'standard'].includes(preset);

    if (sourceChannels <= 2) {
      // Mono or stereo source — passthrough
      await encodePrimary(sourcePath, stagingDir, sourceChannels, job.id, threads);
    } else if (sourceChannels === 6) {
      // 5.1 source
      await encode5_1Source(sourcePath, stagingDir, generate5_1, job.id, threads);
    } else if (sourceChannels === 8) {
      // 7.1 source
      await encode7_1Source(sourcePath, stagingDir, generate5_1, job.id, threads);
    } else {
      // Unrecognized layout — auto-downmix to stereo
      console.warn(`[stage3] unrecognized channel layout (${sourceChannels}ch) — auto-downmixing to stereo`);
      await encodeAutoDownmix(sourcePath, stagingDir, job.id, threads);
    }

    // Mark complete
    await supabase.from('transcode_jobs').update({
      stage3_status: 'complete',
      stage3_pct: 100,
    }).eq('id', job.id);

    console.log(`[stage3] job ${job.id}: COMPLETE`);

  } catch (err) {
    console.error(`[stage3] job ${job.id} FAILED: ${err.message}`);
    await supabase.from('transcode_jobs').update({
      status: 'failed_stage3',
      stage3_status: 'failed',
      error: err.message,
    }).eq('id', job.id);
    throw err;
  }
}

/**
 * Mono or stereo passthrough (spec 3.5)
 */
async function encodePrimary(sourcePath, stagingDir, channels, jobId, threads) {
  const bitrate = channels === 1 ? '128k' : '256k';
  const outPath = join(stagingDir, 'primary_aac.mp4');

  console.log(`[stage3] job ${jobId}: encoding primary (${channels}ch passthrough, ${bitrate})...`);

  await ffmpeg([
    '-y', '-i', sourcePath,
    '-map', '0:a:0',
    '-vn', '-sn',
    '-c:a', 'aac',
    '-b:a', bitrate,
    '-ar', '48000',
    '-ac', String(channels),
    '-threads', String(threads),
    '-f', 'mp4',
    outPath,
  ]);

  console.log(`[stage3] primary complete → ${outPath}`);
}

/**
 * 5.1 source → stereo downmix + 5.1 passthrough (spec 3.5)
 */
async function encode5_1Source(sourcePath, stagingDir, include5_1, jobId, threads) {
  const primaryPath = join(stagingDir, 'primary_aac.mp4');
  const surroundPath = join(stagingDir, '5.1_aac.mp4');

  console.log(`[stage3] job ${jobId}: encoding 5.1 source → stereo + ${include5_1 ? '5.1' : 'no 5.1 (compact)'}...`);

  const filterComplex = `[0:a]pan=stereo|FL=FL+0.707*FC+0.707*BL|FR=FR+0.707*FC+0.707*BR[a2]`;

  if (include5_1) {
    // Two outputs: 5.1 passthrough + stereo downmix
    await ffmpeg([
      '-y', '-i', sourcePath,
      '-filter_complex', filterComplex,
      '-map', '0:a', '-c:a', 'aac', '-b:a', '384k', '-ar', '48000', '-ac', '6', '-threads', String(threads), surroundPath,
      '-map', '[a2]', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-threads', String(threads), primaryPath,
    ]);
    console.log(`[stage3] 5.1 + stereo complete`);
  } else {
    // Compact preset: stereo only
    await ffmpeg([
      '-y', '-i', sourcePath,
      '-filter_complex', filterComplex,
      '-map', '[a2]', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-threads', String(threads), primaryPath,
    ]);
    console.log(`[stage3] stereo only (compact) complete`);
  }
}

/**
 * 7.1 source → chained downmix (7.1 → 5.1 → stereo) (spec 3.5)
 */
async function encode7_1Source(sourcePath, stagingDir, include5_1, jobId, threads) {
  const primaryPath = join(stagingDir, 'primary_aac.mp4');
  const surroundPath = join(stagingDir, '5.1_aac.mp4');

  console.log(`[stage3] job ${jobId}: encoding 7.1 source → chained downmix...`);

  // Chained: 7.1 → 5.1 → stereo
  const filterComplex =
    `[0:a]pan=5.1|FL=FL|FR=FR|FC=FC|LFE=LFE|BL=0.707*BL+0.707*SL|BR=0.707*BR+0.707*SR[a51]; ` +
    `[a51]pan=stereo|FL=FL+0.707*FC+0.707*BL|FR=FR+0.707*FC+0.707*BR[a2]`;

  if (include5_1) {
    await ffmpeg([
      '-y', '-i', sourcePath,
      '-filter_complex', filterComplex,
      '-map', '[a51]', '-c:a', 'aac', '-b:a', '384k', '-ar', '48000', '-threads', String(threads), surroundPath,
      '-map', '[a2]', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-threads', String(threads), primaryPath,
    ]);
    console.log(`[stage3] 7.1 → 5.1 + stereo complete`);
  } else {
    await ffmpeg([
      '-y', '-i', sourcePath,
      '-filter_complex', filterComplex,
      '-map', '[a2]', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-threads', String(threads), primaryPath,
    ]);
    console.log(`[stage3] 7.1 → stereo (compact) complete`);
  }
}

/**
 * Unrecognized layout → auto-downmix to stereo (spec 3.5)
 */
async function encodeAutoDownmix(sourcePath, stagingDir, jobId, threads) {
  const primaryPath = join(stagingDir, 'primary_aac.mp4');

  console.log(`[stage3] job ${jobId}: auto-downmixing to stereo...`);

  await ffmpeg([
    '-y', '-i', sourcePath,
    '-map', '0:a:0',
    '-vn', '-sn',
    '-c:a', 'aac',
    '-b:a', '256k',
    '-ar', '48000',
    '-ac', '2',
    '-threads', String(threads),
    '-f', 'mp4',
    primaryPath,
  ]);

  console.log(`[stage3] auto-downmix complete → ${primaryPath}`);
}
