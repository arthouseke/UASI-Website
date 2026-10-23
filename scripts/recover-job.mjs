#!/usr/bin/env node
//
// recover-job.mjs — job recovery toolkit for the cloud-transcoder pipeline.
//
// Recover a transcode job that died mid-pipeline without losing its work dir.
// All encode flags below are byte-for-byte the same argv stage1/stage2 build,
// so a re-encoded rung is indistinguishable from one the worker produced.
//
// Usage:
//   node scripts/recover-job.mjs validate  <jobId>             probe every on-disk artifact; report OK/CORRUPT/MISSING
//   node scripts/recover-job.mjs encode    <jobId> <rung>      re-encode ONE video rung (480p_h264|720p_h264|1080p_hevc|1080p_vp9|4k_hevc|4k_vp9)
//   node scripts/recover-job.mjs resume    <jobId>             snapshots budget, then flips the job to the claimable status
//                                                              so the live worker auto-resumes packaging -> promotion
//   node scripts/recover-job.mjs reconcile <jobId>             legacy only: undo a stale pre-upload budget charge
//
// Why resume uses status 'queued_for_encode' and not 'packaging':
//   claim_transcode_job claims queued/queued_for_encode/encoding/packaging/
//   promoting, plus stale probing and due promotion retries. processJob routes
//   into Stage 4 only from 'packaging'. Claiming a job at 'queued_for_encode'
//   whose stage1/2/3 are already 'complete' makes the SAME processJob
//   invocation skip the encodes, advance to 'packaging', run Stage 4 and
//   promote — one uninterrupted pass.
//
import { join } from 'path';
import { existsSync, readdirSync, statSync, readFileSync, writeFileSync } from 'fs';
import { createSupabase, getWorkDir, probeRaw, ffmpegProgress, getSecret } from './lib/ingest-core.mjs';
import { SEGMENT_DURATION_SECONDS } from './lib/presets.mjs';

const HELP = `Usage: node scripts/recover-job.mjs <validate|encode|resume|reconcile> <jobId> [rung]`;

// ---------------------------------------------------------------------------
// rung definitions (mirror stage1-standard.mjs + stage2-hq.mjs eligibility)
// ---------------------------------------------------------------------------
function expectedRungs(sourceHeight, preset) {
  const rungs = [];
  const add = (r) => rungs.push(r);
  // Stage 1: standard floor (never upscale)
  add({ name: '480p_h264', height: 480, codec: 'h264', crf: 21, maxrate: '3750k', bufsize: '7500k', stage: 1 });
  if (sourceHeight >= 720) add({ name: '720p_h264', height: 720, codec: 'h264', crf: 20, maxrate: '6750k', bufsize: '13500k', stage: 1 });
  // Stage 2: HQ tier
  if (sourceHeight >= 1080) add({ name: '1080p_hevc', height: 1080, codec: 'hevc', crf: 18, stage: 2 });
  if (sourceHeight >= 1080 && ['premium', 'standard'].includes(preset)) add({ name: '1080p_vp9', height: 1080, codec: 'vp9', crf: 26, stage: 2 });
  if (sourceHeight >= 2160 && preset === 'premium') {
    add({ name: '4k_hevc', height: 2160, codec: 'hevc', crf: 18, stage: 2 });
    add({ name: '4k_vp9', height: 2160, codec: 'vp9', crf: 26, stage: 2 });
  }
  return rungs;
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
async function loadJob(supabase, id) {
  const { data, error } = await supabase.from('transcode_jobs').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(`load job ${id}: ${error.message}`);
  if (!data) throw new Error(`job ${id} not found`);
  return data;
}

// Some films carry duplicate 'source' rows (probe re-runs) — never use .single().
async function loadSourceMeta(supabase, filmId) {
  const { data, error } = await supabase
    .from('film_assets').select('*').eq('film_id', filmId).eq('kind', 'source').order('id').limit(1);
  if (error) throw new Error(`load source meta: ${error.message}`);
  if (!data || !data.length) throw new Error('source asset not found');
  return data[0];
}

function workDirFor(job) {
  return join(getWorkDir(), `worker-${job.film_id}-${job.id}`);
}

function measureDir(dir) {
  let total = 0;
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const p = join(dir, entry.name);
      total += entry.isDirectory() ? measureDir(p) : statSync(p).size;
    }
  } catch { /* dir missing = 0 */ }
  return total;
}

function readTrackManifest(path) {
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function statePath(job) {
  // Keep the snapshot OUTSIDE worker-<filmId>-<jobId>/ — the worker deletes the
  // work dir on promotion, and reconcile must still read its baseline afterwards.
  return join(getWorkDir(), `recover-${job.id}-state.json`);
}

function writeState(job, payload) {
  writeFileSync(statePath(job), JSON.stringify(payload, null, 2), 'utf-8');
  console.log(`[recover] state written -> ${statePath(job)}`);
}

function readState(job) {
  try {
    return JSON.parse(readFileSync(statePath(job), 'utf-8'));
  } catch (err) {
    throw new Error(`no recover-state.json for job ${job.id} - run 'resume' first (${err.message})`);
  }
}

// ---------------------------------------------------------------------------
// validate: probe every intermediate, compare to expectations
// ---------------------------------------------------------------------------
async function validateJob(supabase, job, verbose = true) {
  const meta = await loadSourceMeta(supabase, job.film_id);
  const work = workDirFor(job);
  const sourcePath = join(work, 'source');
  const problems = [];

  if (!existsSync(sourcePath)) {
    problems.push(`MISSING source: ${sourcePath}`);
  } else {
    try {
      const src = await probeRaw(sourcePath);
      if (!src.streams.find((s) => s.codec_type === 'video')) problems.push(`CORRUPT source: no video stream`);
    } catch (err) {
      problems.push(`CORRUPT source: ${err.message.slice(0, 100)}`);
    }
  }

  const rungs = expectedRungs(meta.source_height, job.selected_preset || job.requested_preset);
  for (const rung of rungs) {
    const file = join(work, 'video', `${rung.name}.mp4`);
    if (!existsSync(file)) { problems.push(`MISSING video ${rung.name}.mp4`); continue; }
    try {
      const json = await probeRaw(file);
      const vs = json.streams?.find((s) => s.codec_type === 'video');
      const duration = Number(json.format?.duration || 0);
      const bad = [];
      if (!vs) bad.push('no video stream');
      if (vs && vs.codec_name !== rung.codec) bad.push(`codec=${vs.codec_name} (want ${rung.codec})`);
      if (vs && vs.height !== rung.height) bad.push(`height=${vs.height} (want ${rung.height})`);
      if (duration < meta.runtime_seconds * 0.99) bad.push(`duration=${duration.toFixed(2)}s (want ~${meta.runtime_seconds})`);
      if (verbose) console.log(`  ${bad.length ? 'BAD ' : 'OK  '} ${rung.name}.mp4  ${vs ? `${vs.width}x${vs.height} ${vs.codec_name} ${vs.pix_fmt}` : 'no-video'}${bad.length ? '  - ' + bad.join(', ') : ''}`);
      if (bad.length) problems.push(`CORRUPT video ${rung.name}.mp4: ${bad.join(', ')}`);
    } catch (err) {
      problems.push(`CORRUPT video ${rung.name}.mp4: ${err.message.slice(0, 100)}`);
      if (verbose) console.log(`  BAD  ${rung.name}.mp4  - ${err.message.slice(0, 100)}`);
    }
  }

  // Audio tracks (from the Stage-3 manifest when present, else scan the dir).
  const audioDir = join(work, 'audio');
  const audioManifest = readTrackManifest(join(work, 'audio-manifest.json'));
  const listedAudio = audioManifest.map((e) => e.file).filter(Boolean);
  const audioFiles = listedAudio.length
    ? listedAudio
    : existsSync(audioDir) ? readdirSync(audioDir).filter((f) => f.endsWith('.mp4')) : [];
  for (const file of audioFiles) {
    const p = join(audioDir, file);
    if (!existsSync(p)) { problems.push(`MISSING audio ${file}`); continue; }
    try {
      const json = await probeRaw(p);
      const as = json.streams?.find((s) => s.codec_type === 'audio');
      const duration = Number(json.format?.duration || 0);
      const bad = [];
      if (!as) bad.push('no audio stream');
      if (as && as.codec_name !== 'aac') bad.push(`codec=${as.codec_name} (want aac)`);
      if (duration < meta.runtime_seconds * 0.99) bad.push(`duration=${duration.toFixed(2)}s`);
      if (verbose) console.log(`  ${bad.length ? 'BAD ' : 'OK  '} audio/${file}  ${as ? `${as.channel_layout || as.channels}ch ${as.codec_name}` : 'no-audio'}${bad.length ? '  - ' + bad.join(', ') : ''}`);
      if (bad.length) problems.push(`CORRUPT audio ${file}: ${bad.join(', ')}`);
    } catch (err) { problems.push(`CORRUPT audio ${file}: ${err.message.slice(0, 100)}`); }
  }

  // Subtitles (.vtt, plain text).
  const subsDir = join(work, 'subs');
  const subManifest = readTrackManifest(join(work, 'subtitle-manifest.json'));
  const listedSubs = subManifest.map((e) => e.file).filter(Boolean);
  const subFiles = listedSubs.length
    ? listedSubs
    : existsSync(subsDir) ? readdirSync(subsDir).filter((f) => f.endsWith('.vtt')) : [];
  for (const file of subFiles) {
    const p = join(subsDir, file);
    if (!existsSync(p)) { problems.push(`MISSING subs ${file}`); continue; }
    const head = readFileSync(p, 'utf-8').slice(0, 64);
    const ok = head.startsWith('WEBVTT');
    if (verbose) console.log(`  ${ok ? 'OK  ' : 'BAD '} subs/${file}${ok ? '' : '  - not a WebVTT file'}`);
    if (!ok) problems.push(`CORRUPT subs ${file}: not WebVTT`);
  }

  // Manifests
  for (const m of ['audio-manifest.json', 'subtitle-manifest.json']) {
    const p = join(work, m);
    const ok = existsSync(p);
    if (verbose) console.log(`  ${ok ? 'OK  ' : 'BAD '} ${m}`);
    if (!ok) problems.push(`MISSING ${m}`);
  }

  console.log(`\n[recover] validate ${job.id}: ${problems.length ? problems.length + ' problem(s)' : 'ALL ARTIFACTS VALID'}`);
  if (verbose && problems.length) for (const p of problems) console.log(`  - ${p}`);
  return { ok: problems.length === 0, problems, meta };
}

// ---------------------------------------------------------------------------
// encode: re-encode one rung with stage-identical flags
// ---------------------------------------------------------------------------
async function encodeRung(supabase, job, rungName) {
  const allRungs = [
    { name: '480p_h264', height: 480, codec: 'h264', crf: 21, maxrate: '3750k', bufsize: '7500k', stage: 1 },
    { name: '720p_h264', height: 720, codec: 'h264', crf: 20, maxrate: '6750k', bufsize: '13500k', stage: 1 },
    { name: '1080p_hevc', height: 1080, codec: 'hevc', crf: 18, stage: 2 },
    { name: '1080p_vp9', height: 1080, codec: 'vp9', crf: 26, stage: 2 },
    { name: '4k_hevc', height: 2160, codec: 'hevc', crf: 18, stage: 2 },
    { name: '4k_vp9', height: 2160, codec: 'vp9', crf: 26, stage: 2 },
  ];
  const rung = allRungs.find((r) => r.name === rungName);
  if (!rung) throw new Error(`unknown rung '${rungName}'`);

  const meta = await loadSourceMeta(supabase, job.film_id);
  const work = workDirFor(job);
  const sourcePath = join(work, 'source');
  if (!existsSync(sourcePath)) throw new Error(`source missing: ${sourcePath}`);

  const gop = Math.round((meta.frame_rate || 24) * SEGMENT_DURATION_SECONDS);
  const durationSec = meta.runtime_seconds || 0;
  const outPath = join(work, 'video', `${rung.name}.mp4`);
  const stage = rung.stage;
  const threadEnv = stage === 1 ? 'TRANSCODE_THREADS_STANDARD' : 'TRANSCODE_THREADS_HQ';
  const threads = Number(process.env[threadEnv] || getSecret(threadEnv) || (stage === 1 ? 4 : 12));

  const colorPrimaries = meta.color_primaries || 'bt709';
  const colorTransfer = meta.color_transfer || 'bt709';
  const colorSpace = meta.color_space || 'bt709';
  const colorRange = meta.color_range === 'pc' ? 'pc' : 'tv';
  const tenBit = Number(meta.source_bit_depth || 8) > 8 || ['hdr10', 'hlg'].includes(meta.hdr_format);
  const pixFmt = tenBit ? 'yuv420p10le' : 'yuv420p';

  let args;
  if (stage === 1) {
    args = [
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
    ];
  } else if (rung.codec === 'hevc') {
    const x265Profile = tenBit ? 'main10' : 'main';
    const hdrParams = ['hdr10', 'hlg'].includes(meta.hdr_format) ? ':hdr10=1' : '';
    args = [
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
      '-an',
      '-movflags', '+faststart',
      '-f', 'mp4',
      outPath,
    ];
  } else {
    // VP9 - stage2 passes no +faststart/sc_threshold/force_key_frames for VP9.
    const vp9Profile = tenBit ? '2' : '0';
    args = [
      '-y', '-i', sourcePath,
      '-vf', `scale=-2:${rung.height}`,
      '-c:v', 'libvpx-vp9',
      '-profile:v', vp9Profile,
      '-pix_fmt', pixFmt,
      '-crf', String(rung.crf),
      '-b:v', '0',
      '-cpu-used', '2',
      '-row-mt', '1',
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
    ];
  }

  console.log(`[recover] job ${job.id}: encoding ${rungName} (${pixFmt}, gop=${gop}, threads=${threads}) -> ${outPath}`);
  await ffmpegProgress(args, {
    durationSec,
    onProgress: (pct) => {
      if (pct % 10 < 1) console.log(`[recover] ${rungName}: ${pct.toFixed(1)}%`);
    },
  });

  // Self-verify before claiming success.
  const json = await probeRaw(outPath);
  const vs = json.streams?.find((s) => s.codec_type === 'video');
  const duration = Number(json.format?.duration || 0);
  const good = vs && vs.codec_name === rung.codec && vs.height === rung.height && duration >= durationSec * 0.99;
  console.log(`[recover] VERIFY ${rungName}: ${vs ? `${vs.width}x${vs.height} ${vs.codec_name} ${vs.pix_fmt} ${duration.toFixed(2)}s` : 'no-video'} - ${good ? 'PASS' : 'FAIL'}`);
  if (!good) process.exit(1);
  console.log(`[recover] ENCODE COMPLETE ${rungName}`);
}

// ---------------------------------------------------------------------------
// resume: snapshot legacy reconcile state + flip job to claimable status
// ---------------------------------------------------------------------------
async function resumeJob(supabase, job) {
  const work = workDirFor(job);
  if (!existsSync(join(work, 'source'))) throw new Error(`work dir missing for job ${job.id}: ${work}`);

  if (!job.status.startsWith('failed')) {
    throw new Error(`job ${job.id} status is '${job.status}' - only terminal failed jobs can be resumed`);
  }

  // Gate: every artifact must be valid BEFORE the live worker can touch it
  // (an invalid rung would fail Shaka Packager and trigger the finally rmSync).
  const { ok, problems } = await validateJob(supabase, job, true);
  if (!ok) {
    console.error(`[recover] resume blocked - fix artifacts first:`);
    for (const p of problems) console.error(`  - ${p}`);
    console.error(`[recover] re-encode a rung with:  node scripts/recover-job.mjs encode ${job.id} <rung>`);
    process.exit(2);
  }

  // Snapshot budget for legacy reconciliation. New jobs charge atomically in
  // finalize_transcode_stage4, so this is only a fallback for old failures.
  const { data: budget } = await supabase.from('storage_budget').select('used_bytes').eq('id', 1).single();
  const snapshot = {
    jobId: job.id,
    filmId: job.film_id,
    budget_used_snapshot: budget?.used_bytes || 0,
    cmaf_bytes_at_snapshot: measureDir(join(work, 'cmaf')),
    at: new Date().toISOString(),
  };
  writeState(job, snapshot);
  console.log(`[recover] budget snapshot: used_bytes=${snapshot.budget_used_snapshot} cmaf_bytes=${snapshot.cmaf_bytes_at_snapshot}`);

  // Flip to the claimable resume status. ALL encode stages read 'complete',
  // so processJob skips encodes and runs packaging -> promotion in one pass.
  const update = {
    status: 'queued_for_encode',
    stage: 'queued_for_encode',
    stage_label: 'Encoding complete - resuming packaging',
    stage_pct: 100,
    total_pct: 75,
    stage0_status: 'complete',
    stage1_status: 'complete',
    stage1_pct: 100,
    stage2_status: 'complete',
    stage2_pct: 100,
    stage3_status: 'complete',
    stage3_pct: 100,
    stage4_status: null,
    error: null,
    finished_at: null,
    worker_id: null,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from('transcode_jobs').update(update).eq('id', job.id);
  if (error) throw new Error(`resume update failed: ${error.message}`);

  console.log(`[recover] job ${job.id} -> 'queued_for_encode' (stage1/2/3 complete)`);
  console.log(`[recover] live worker should claim within ~5s; stage4 will re-package, re-upload and promote.`);
  console.log(`[recover] budget reconcile is only needed for legacy jobs (budget_charged_bytes = 0).`);
}

// ---------------------------------------------------------------------------
// reconcile: legacy recovery for jobs that charged before the atomic RPC.
//   Before resume: used = U0_true + A_stale (one failed charge)
//   After resume:  used = U0_true + A_stale + A_new (stage4 charged a NEW time)
//   Target:        U0_true + A_new  =  snapshot.used - snapshot.cmaf + actual_bytes
// New jobs return early because budget_charged_bytes > 0.
// ---------------------------------------------------------------------------
async function reconcileJob(supabase, job) {
  if (job.status !== 'promoted') {
    throw new Error(`job ${job.id} status is '${job.status}' - reconcile only after promotion`);
  }
  if (Number(job.budget_charged_bytes || 0) > 0) {
    console.log(`[recover] job ${job.id} was charged atomically - reconcile not needed`);
    return;
  }
  const state = readState(job);
  const newBytes = job.actual_bytes;
  if (newBytes == null) throw new Error(`job ${job.id}.actual_bytes is null - stage4 never recorded a size`);

  const target = state.budget_used_snapshot - state.cmaf_bytes_at_snapshot + newBytes;
  const { data: budget } = await supabase.from('storage_budget').select('used_bytes').eq('id', 1).single();
  const current = budget?.used_bytes || 0;

  console.log(`[recover] reconcile job ${job.id}:`);
  console.log(`  snapshot used       ${state.budget_used_snapshot}`);
  console.log(`  cmaf at snapshot    ${state.cmaf_bytes_at_snapshot}`);
  console.log(`  actual_bytes now    ${newBytes}`);
  console.log(`  target used         ${target}`);
  console.log(`  current used        ${current}`);

  if (current === target) {
    console.log(`[recover] budget already correct - no change`);
    return;
  }
  const { error } = await supabase.from('storage_budget').update({ used_bytes: target }).eq('id', 1);
  if (error) throw new Error(`budget update failed: ${error.message}`);
  console.log(`[recover] budget corrected: ${current} -> ${target} (delta ${target - current})`);
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------
const [cmd, jobIdArg, rungName] = process.argv.slice(2);
if (!['validate', 'encode', 'resume', 'reconcile'].includes(cmd) || !jobIdArg) {
  console.error(HELP);
  process.exit(1);
}
const jobId = Number(jobIdArg);
if (!Number.isInteger(jobId) || jobId <= 0) { console.error(`bad jobId: ${jobIdArg}`); process.exit(1); }

const supabase = createSupabase();
const job = await loadJob(supabase, jobId);

if (cmd === 'validate') {
  await validateJob(supabase, job, true);
} else if (cmd === 'encode') {
  await encodeRung(supabase, job, rungName);
} else if (cmd === 'resume') {
  await resumeJob(supabase, job);
} else if (cmd === 'reconcile') {
  await reconcileJob(supabase, job);
}



