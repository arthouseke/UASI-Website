// Stage 4: CMAF Packaging (Shaka Packager)
// Spec: Stage 4 (all sections)
// Package video+audio into CMAF segments with HLS+DASH manifests.
// Output goes directly to the permanent path cmaf/<filmId>/<jobId>/.
// Budget counter increments here once actual packaged bytes are known.

import { spawn } from 'child_process';
import { readdirSync, statSync, existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { EFFECTIVE_CAP_BYTES } from './presets.mjs';
import { incrementBudget } from './budget.mjs';
import { BUCKET } from './ingest-core.mjs';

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

    // Audio tracks (video-only sources have no audio dir — package without it)
    const audioFiles = existsSync(audioDir) ? readdirSync(audioDir).filter(f => f.endsWith('.mp4')) : [];
    for (const file of audioFiles) {
      const name = file.replace('_aac.mp4', '');
      inputs.push(
        `in=${join(audioDir, file)},stream=audio,` +
        `init_segment=${join(cmafDir, name, 'init.mp4')},` +
        `segment_template=${join(cmafDir, name, 'seg_$Number$.m4s')}`
      );
    }

    console.log(`[stage4] packaging ${inputs.length} tracks...`);

    // Run Shaka Packager — dual HLS + DASH manifests, no standalone masters
    await runPackager([
      ...inputs,
      '--segment_duration', '4',
      '--hls_master_playlist_output', join(cmafDir, 'master.m3u8'),
      '--mpd_output', join(cmafDir, 'master.mpd'),
    ]);

    // Measure actual bytes
    const actualBytes = measureDir(cmafDir);
    console.log(`[stage4] packaged size: ${(actualBytes / 1e9).toFixed(2)}GB`);

    // Budget validation
    const { data: budget } = await supabase.from('storage_budget').select('used_bytes').eq('id', 1).single();
    const remaining = EFFECTIVE_CAP_BYTES - (budget?.used_bytes || 0);

    if (actualBytes > remaining) {
      await supabase.from('transcode_jobs').update({
        status: 'failed_budget_overshoot',
        actual_bytes: actualBytes,
      }).eq('id', job.id);

      console.error(`[stage4] job ${job.id}: BUDGET OVERSHOOT — ${(actualBytes / 1e9).toFixed(2)}GB > ${(remaining / 1e9).toFixed(2)}GB remaining`);
      throw new Error('budget overshoot');
    }

    // Budget counter increments HERE — this is when bytes actually land in R2
    await incrementBudget(supabase, actualBytes);

    // Upload CMAF directly to R2 at permanent path cmaf/<filmId>/<jobId>/
    console.log(`[stage4] uploading CMAF to R2...`);
    await uploadCmafToR2(r2, cmafDir, job.film_id, job.id);

    // Record packaged size + mark stage4 complete. Status stays 'packaging' —
    // the worker flips it to 'promoting' before running Stage 5 (canonical model).
    await supabase.from('transcode_jobs').update({
      stage4_status: 'complete',
      actual_bytes: actualBytes,
    }).eq('id', job.id);

    console.log(`[stage4] job ${job.id}: COMPLETE`);

  } catch (err) {
    console.error(`[stage4] job ${job.id} FAILED: ${err.message}`);
    await supabase.from('transcode_jobs').update({
      status: 'failed_stage4',
      stage4_status: 'failed',
      error: err.message,
    }).eq('id', job.id);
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
 */
async function uploadCmafToR2(r2, cmafDir, filmId, jobId) {
  const mime = await import('mime-types');

  const uploadFile = async (localPath, remoteKey) => {
    const data = await readFile(localPath);
    const contentType = mime.default.lookup(localPath) || 'application/octet-stream';

    let cacheControl = 'public, max-age=31536000, immutable';
    if (localPath.endsWith('.m3u8') || localPath.endsWith('.mpd')) {
      cacheControl = 'public, max-age=60';
    }

    await r2.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: remoteKey,
      Body: data,
      ContentType: contentType,
      CacheControl: cacheControl,
    }));
  };

  const uploadRecursive = async (dir, prefix) => {
    try {
      const entries = readdirSync(dir, { withFileTypes: true });
      const tasks = [];

      for (const entry of entries) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
          await uploadRecursive(fullPath, `${prefix}${entry.name}/`);
        } else {
          tasks.push(uploadFile(fullPath, `${prefix}${entry.name}`));
        }
      }

      await Promise.all(tasks);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  };

  const prefix = `cmaf/${filmId}/${jobId}/`;
  await uploadRecursive(cmafDir, prefix);
  console.log(`[stage4] CMAF uploaded to ${prefix}`);
}
