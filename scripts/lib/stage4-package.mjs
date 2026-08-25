// Stage 4: CMAF Packaging (Shaka Packager)
// Spec: Stage 4 (all sections)
// Package video+audio into CMAF segments with HLS+DASH manifests

import { spawn } from 'child_process';
import { readdirSync, statSync } from 'fs';
import { join } from 'path';
import { EFFECTIVE_CAP_BYTES } from './presets.mjs';
import { incrementBudget } from './budget.mjs';

/**
 * Run Stage 4: Package all rungs/tracks into CMAF with dual manifests
 * Spec: Stage 4 §4.4, 4.8
 */
export async function runStage4(supabase, job, workDir) {
  console.log(`[stage4] job ${job.id}: packaging CMAF`);

  try {
    const videoDir = join(workDir, 'video');
    const audioDir = join(workDir, 'audio');
    const cmafDir = join(workDir, 'cmaf');

    // Build dynamic input list (spec 4.4)
    const inputs = [];

    // Video rungs
    const videoFiles = readdirSync(videoDir).filter(f => f.endsWith('.mp4'));
    for (const file of videoFiles) {
      const name = file.replace('.mp4', '');
      inputs.push(
        `in=${join(videoDir, file)},stream=video,` +
        `init_segment=${join(cmafDir, 'video', name, 'init.mp4')},` +
        `segment_template=${join(cmafDir, 'video', name, 'seg_$Number$.m4s')}`
      );
    }

    // Audio tracks
    const audioFiles = readdirSync(audioDir).filter(f => f.endsWith('.mp4'));
    for (const file of audioFiles) {
      const name = file.replace('_aac.mp4', '');
      inputs.push(
        `in=${join(audioDir, file)},stream=audio,` +
        `init_segment=${join(cmafDir, 'audio', name, 'init.mp4')},` +
        `segment_template=${join(cmafDir, 'audio', name, 'seg_$Number$.m4s')}`
      );
    }

    console.log(`[stage4] packaging ${inputs.length} tracks...`);

    // Run Shaka Packager (spec 4.4)
    await runPackager([
      ...inputs,
      '--segment_duration', '4',
      '--hls_master_playlist_output', join(cmafDir, 'master.m3u8'),
      '--mpd_output', join(cmafDir, 'manifest.mpd'),
    ]);

    // Measure actual bytes (spec 4.8)
    const actualBytes = measureDir(cmafDir);
    console.log(`[stage4] packaged size: ${(actualBytes / 1e9).toFixed(2)}GB`);

    // Budget validation (spec 4.8)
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

    // Increment budget counter (spec 5.4 correction)
    await incrementBudget(supabase, actualBytes);

    // Mark complete
    await supabase.from('transcode_jobs').update({
      status: 'stage4_complete',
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
