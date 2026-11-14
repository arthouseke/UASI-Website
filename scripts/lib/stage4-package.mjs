// Stage 4: CMAF Packaging (Shaka Packager)
// Spec: Stage 4 (all sections)
// Package video+audio into CMAF segments with HLS+DASH manifests.
// Output goes directly to the permanent path cmaf/<filmId>/<jobId>/.
// Budget counter increments here once actual packaged bytes are known.

import { spawn } from 'child_process';
import { readdirSync, statSync, existsSync, readFileSync } from 'fs';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { EFFECTIVE_CAP_BYTES } from './presets.mjs';
import { BUCKET } from './ingest-core.mjs';

class Stage4Error extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'Stage4Error';
    this.code = code;
  }
}

/**
 * Read the Stage-3 track manifests. They map encoded file → { lang, label } so
 * every audio rendition is tagged with the correct language + display label
 * (the player's audio switcher keys on these). Falls back to {} when absent
 * (old jobs, or stages running before the manifests existed).
 */
function readTrackManifest(path) {
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf-8'));
    if (Array.isArray(parsed)) {
      const byFile = {};
      for (const entry of parsed) if (entry?.file) byFile[entry.file] = entry;
      return byFile;
    }
  } catch { /* missing/invalid — treat as empty */ }
  return {};
}

/**
 * Packager input values are comma-split; quote anything that isn't a plain
 * token so labels with spaces/parens survive parsing (Shaka Packager accepts
 * double-quoted values).
 */
function quotePackagerValue(v) {
  return v.includes(',') ? `"${v.replace(/"/g, "'")}"` : v;
}

/**
 * Stage 4 is the one long stretch of the pipeline that writes no progress:
 * Shaka Packager runs for a while, then ~0.8GB is uploaded. `claim_transcode_job`
 * (00051) only releases an in-flight job after 15 minutes of silence, so a slow
 * packager/upload would look abandoned and a second worker would be entitled to
 * steal a live job. Touch `updated_at` while we work and the staleness gate
 * keeps meaning "the worker died", not "the worker is busy".
 *
 * Returns a stop function. Failures are swallowed — a lost heartbeat must never
 * fail an encode that is otherwise fine.
 */
function startHeartbeat(supabase, jobId, everyMs = 30000) {
  const timer = setInterval(() => {
    supabase.from('transcode_jobs')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', jobId)
      .then(() => {}, () => {});
  }, everyMs);
  if (typeof timer.unref === 'function') timer.unref();
  return () => clearInterval(timer);
}

/**
 * Run Stage 4: Package all rungs/tracks into CMAF with dual manifests
 * Output: cmaf/<filmId>/<jobId>/ (permanent, no masters/)
 */
export async function runStage4(supabase, job, workDir, r2) {
  console.log(`[stage4] job ${job.id}: packaging CMAF`);

  try {
    const videoDir = join(workDir, 'video');
    const audioDir = join(workDir, 'audio');
    const cmafDir = join(workDir, 'cmaf');

    // Build dynamic input list from intermediate files
    const inputs = [];

    // Video rungs
    const videoFiles = readdirSync(videoDir).filter(f => f.endsWith('.mp4'));
    for (const file of videoFiles) {
      const name = file.replace('.mp4', '');
      inputs.push(
        `in=${join(videoDir, file)},stream=video,` +
        `init_segment=${join(cmafDir, name, 'init.mp4')},` +
        `segment_template=${join(cmafDir, name, 'seg_$Number$.m4s')}`
      );
    }

    // Audio tracks (video-only sources have no audio dir — package without it).
    // Every file gets its language + label from the Stage-3 audio manifest so
    // the player can list and switch between multiple audio tracks (the 5.1
    // downmix + discrete surround renditions share one language group).
    const audioFiles = existsSync(audioDir) ? readdirSync(audioDir).filter(f => f.endsWith('.mp4')) : [];
    const audioManifest = readTrackManifest(join(workDir, 'audio-manifest.json'));
    const audioLangs = [];
    for (const file of audioFiles) {
      const name = file.replace(/\.mp4$/, '');
      const info = audioManifest[file] || {};
      const lang = info.lang || 'zxx';
      const parts = [
        `in=${join(audioDir, file)}`,
        'stream=audio',
        `language=${lang}`,
      ];
      if (info.label) parts.push(`hls_name=${quotePackagerValue(String(info.label))}`);
      // Distinct HLS group per source track: enables audio switching even when
      // two tracks share LANGUAGE= (Shaka lists one AudioTrack per group).
      if (info.group) parts.push(`hls_group_id=${info.group}`);
      parts.push(`init_segment=${join(cmafDir, name, 'init.mp4')}`);
      parts.push(`segment_template=${join(cmafDir, name, 'seg_$Number$.m4s')}`);
      inputs.push(parts.join(','));
      if (!audioLangs.includes(lang)) audioLangs.push(lang);
    }

    // Embedded subtitles — WebVTT extracted by Stage 3, packaged as selectable
    // text tracks (EXT-X-MEDIA SUBTITLES in HLS, text AdaptationSet in DASH).
    // Never burned into the picture.
    const subsDir = join(workDir, 'subs');
    const subFiles = existsSync(subsDir) ? readdirSync(subsDir).filter(f => f.endsWith('.vtt')) : [];
    const subManifest = readTrackManifest(join(workDir, 'subtitle-manifest.json'));
    const textLangs = [];
    for (const file of subFiles) {
      const name = file.replace(/\.vtt$/, '');
      const info = subManifest[file] || {};
      const lang = info.lang || 'zxx';
      const parts = [
        `in=${join(subsDir, file)}`,
        'stream=text',
        'format=webvtt',
        `language=${lang}`,
      ];
      if (info.label) parts.push(`hls_name=${quotePackagerValue(String(info.label))}`);
      // Text segments are self-initializing — Shaka Packager rejects an
      // init_segment for segmented subtitles (must use segment_template only).
      // These are plain WebVTT (format=webvtt above), not ISO-BMFF — give them
      // a .vtt extension, not the .m4s pattern used for boxed audio/video
      // segments. The proxy already serves .vtt as-is; it only rewrites .m4s,
      // which is exactly wrong for a text file wearing that extension.
      parts.push(`segment_template=${join(cmafDir, name, 'seg_$Number$.vtt')}`);
      inputs.push(parts.join(','));
      if (!textLangs.includes(lang)) textLangs.push(lang);
    }

    console.log(`[stage4] packaging ${inputs.length} tracks (${audioFiles.length} audio, ${subFiles.length} text)...`);

    // Run Shaka Packager — dual HLS + DASH manifests, no standalone masters.
    // default_language/default_text_language mirror the source's primary
    // stream so the player preselects the right rendition.
    const packagerArgs = [...inputs, '--segment_duration', '4'];
    if (audioLangs.length > 0) packagerArgs.push('--default_language', audioLangs[0]);
    if (textLangs.length > 0) packagerArgs.push('--default_text_language', textLangs[0]);
    packagerArgs.push(
      '--hls_master_playlist_output', join(cmafDir, 'master.m3u8'),
      '--mpd_output', join(cmafDir, 'master.mpd'),
    );
    const stopPackagingBeat = startHeartbeat(supabase, job.id);
    try {
      await runPackager(packagerArgs);
    } finally {
      stopPackagingBeat();
    }

    // Measure actual bytes
    const actualBytes = measureDir(cmafDir);
    console.log(`[stage4] packaged size: ${(actualBytes / 1e9).toFixed(2)}GB`);

    // Budget validation
    const { data: budget } = await supabase.from('storage_budget').select('used_bytes').eq('id', 1).single();
    const remaining = EFFECTIVE_CAP_BYTES - (budget?.used_bytes || 0);

    if (actualBytes > remaining) {
      await supabase.from('transcode_jobs').update({
        status: 'failed_budget_overshoot',
        stage4_status: 'failed',
        actual_bytes: actualBytes,
        error: 'budget overshoot',
      }).eq('id', job.id);

      console.error(`[stage4] job ${job.id}: BUDGET OVERSHOOT — ${(actualBytes / 1e9).toFixed(2)}GB > ${(remaining / 1e9).toFixed(2)}GB remaining`);
      throw new Stage4Error('BUDGET_OVERSHOOT', 'budget overshoot');
    }

    // Upload CMAF directly to R2 at permanent path cmaf/<filmId>/<jobId>/
    console.log(`[stage4] uploading CMAF to R2...`);
    const stopUploadBeat = startHeartbeat(supabase, job.id);
    try {
      await uploadCmafToR2(r2, cmafDir, job.film_id, job.id);
    } finally {
      stopUploadBeat();
    }

    const { data: charge, error: chargeError } = await supabase.rpc('finalize_transcode_stage4', {
      p_job_id: job.id,
      p_actual_bytes: actualBytes,
    });

    if (chargeError) {
      if (/budget overshoot/i.test(chargeError.message || '')) {
        await supabase.from('transcode_jobs').update({
          status: 'failed_budget_overshoot',
          stage4_status: 'failed',
          actual_bytes: actualBytes,
          error: chargeError.message,
        }).eq('id', job.id);
        throw new Stage4Error('BUDGET_OVERSHOOT', chargeError.message);
      }
      throw new Stage4Error('STAGE4_FINALIZE', `budget finalize failed: ${chargeError.message}`);
    }

    const chargedDelta = Number(charge?.delta_bytes ?? 0);
    console.log(`[stage4] job ${job.id}: COMPLETE (charged ${(chargedDelta / 1e9).toFixed(2)}GB)`);

  } catch (err) {
    console.error(`[stage4] job ${job.id} FAILED: ${err.message}`);

    if (err?.code === 'BUDGET_OVERSHOOT') throw err;

    const { data: current } = await supabase
      .from('transcode_jobs')
      .select('status')
      .eq('id', job.id)
      .maybeSingle();
    const currentStatus = current?.status;
    const alreadyTerminal = currentStatus === 'rejected_budget'
      || currentStatus === 'pending_manual_review'
      || currentStatus?.startsWith('failed');

    if (alreadyTerminal) {
      console.warn(`[stage4] job ${job.id}: preserving terminal status ${currentStatus}`);
    } else {
      await supabase.from('transcode_jobs').update({
        status: 'failed_stage4',
        stage4_status: 'failed',
        error: err.message,
      }).eq('id', job.id);
    }

    throw err;
  }
}

/**
 * Run Shaka Packager binary
 */
function runPackager(args) {
  return new Promise((resolve, reject) => {
    const packagerPath = process.platform === 'win32' ? '.\\bin\\packager.exe' : './bin/packager';
    const proc = spawn(packagerPath, args);

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', d => {
      stdout += d.toString();
      console.log(`[packager] ${d.toString().trim()}`);
    });

    proc.stderr.on('data', d => {
      stderr += d.toString();
      console.log(`[packager] ${d.toString().trim()}`);
    });

    proc.on('error', reject);

    proc.on('close', code => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`packager exit ${code}: ${stderr.slice(-500)}`));
      }
    });
  });
}

/**
 * Measure directory size recursively
 */
function measureDir(dir) {
  let total = 0;

  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        total += measureDir(path);
      } else {
        total += statSync(path).size;
      }
    }
  } catch (err) {
    console.warn(`[measureDir] skipping ${dir}: ${err.message}`);
  }

  return total;
}

/**
 * Upload local CMAF directory to R2 at permanent cmaf/<filmId>/<jobId>/
 * Hardened: bounded concurrency (keeps socket pressure low) + per-file retry
 * with backoff so a transient TLS disconnect retries instead of failing the
 * whole job (the exact failure mode that triggered the recover-job toolkit).
 */
async function uploadCmafToR2(r2, cmafDir, filmId, jobId) {
  const mime = await import('mime-types');

  const uploadFile = async (localPath, remoteKey, attempt = 1) => {
    const data = await readFile(localPath);
    const contentType = mime.default.lookup(localPath) || 'application/octet-stream';

    let cacheControl = 'public, max-age=31536000, immutable';
    if (localPath.endsWith('.m3u8') || localPath.endsWith('.mpd')) {
      cacheControl = 'public, max-age=60';
    }

    try {
      await r2.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: remoteKey,
        Body: data,
        ContentType: contentType,
        CacheControl: cacheControl,
      }));
    } catch (err) {
      if (attempt >= 4) throw err;
      const backoff = 1000 * 2 ** (attempt - 1);
      console.warn(`[stage4] upload ${remoteKey} failed (${err.message}); retry ${attempt}/3 in ${backoff}ms`);
      await new Promise((r) => setTimeout(r, backoff));
      return uploadFile(localPath, remoteKey, attempt + 1);
    }
  };

  // Flatten the tree, then upload through a bounded worker pool (8 concurrent)
  // instead of firing every file at once — large bursts of PutObject calls were
  // a contributing factor in the TLS instability.
  const CONCURRENCY = 8;
  const files = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) walk(fullPath, `${prefix}${entry.name}/`);
      else files.push([fullPath, `${prefix}${entry.name}`]);
    }
  };
  try {
    walk(cmafDir, `cmaf/${filmId}/${jobId}/`);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }

  let i = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(CONCURRENCY, files.length)) }, async () => {
    while (i < files.length) {
      const [localPath, remoteKey] = files[i++];
      await uploadFile(localPath, remoteKey);
    }
  });
  await Promise.all(workers);
  console.log(`[stage4] CMAF uploaded (${files.length} files) → cmaf/${filmId}/${jobId}/`);
}
