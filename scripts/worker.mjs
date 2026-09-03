import { hostname } from 'os';
import { join } from 'path';
import { createWriteStream, mkdirSync, rmSync } from 'fs';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { createSupabase, createR2, BUCKET, PUBLIC_BASE, getWorkDir } from './lib/ingest-core.mjs';

import { runStage0 } from './lib/stage0-probe.mjs';
import { runStage1 } from './lib/stage1-standard.mjs';
import { runStage2 } from './lib/stage2-hq.mjs';
import { runStage3 } from './lib/stage3-audio.mjs';
import { runStage4 } from './lib/stage4-package.mjs';
import { runStage5 } from './lib/stage5-promote.mjs';

// ---------------------------------------------------------------------------
// queue-driven transcoder worker (6-Stage Pipeline)
//   env: POLL_MS (default 5000)
// Polls transcode_jobs (status=queued), claims one job at a time (SKIP LOCKED).
// Stages:
//   0: probe -> select preset + check budget
//   1: standard encode (480p/720p H.264)
//   2: hq encode (1080p/4K HEVC+VP9)
//   3: audio encode (stereo + 5.1 passthrough/matrix)
//   4: package (CMAF segmentation + HLS/DASH)
//   5: promote -> live, DB wire, garbage collect
// ---------------------------------------------------------------------------
const supabase = createSupabase();
const r2 = createR2();
const POLL_MS = Number(process.env.POLL_MS || 5000);
const WORKER_ID = `${hostname()}-${process.pid}`;

// Thread caps for concurrent encode stages (P1).
// HQ gets the majority — HEVC slow preset dominates. Standard and audio share remainder.
const THREADS = {
  hq: Number(process.env.TRANSCODE_THREADS_HQ || 12),
  standard: Number(process.env.TRANSCODE_THREADS_STANDARD || 4),
  audio: Number(process.env.TRANSCODE_THREADS_AUDIO || 2),
};

// Max concurrent jobs across all stages (P2).
const MAX_CONCURRENT_JOBS = Number(process.env.MAX_CONCURRENT_JOBS || 1);
let activeJobs = 0;

async function claimJob() {
  const { data, error } = await supabase.rpc('claim_transcode_job', { worker: WORKER_ID });
  if (!error) {
    // RPC returns SETOF — unwrap the single claimed row
    return Array.isArray(data) && data.length ? data[0] : null;
  }
  // fallback: inline claim (single-process dev) if RPC missing
  const { data: row } = await supabase
    .from('transcode_jobs')
    .select('*')
    .in('status', ['queued', 'queued_for_encode', 'stage123_complete', 'packaged'])
    .order('id')
    .limit(1)
    .maybeSingle();

  if (!row) return null;

  // Let status remain unchanged if mid-pipeline, just claim it
  const updatePayload = { worker_id: WORKER_ID, updated_at: new Date().toISOString() };
  if (row.status === 'queued') {
    updatePayload.status = 'probing';
    updatePayload.started_at = updatePayload.updated_at;
  }

  const { data: claimed, error: updErr } = await supabase
    .from('transcode_jobs')
    .update(updatePayload)
    .eq('id', row.id)
    .select('*')
    .maybeSingle();

  if (updErr || !claimed) return null;
  return claimed;
}

async function setJobStatus(id, status, extra = {}) {
  await supabase
    .from('transcode_jobs')
    .update({ status, updated_at: new Date().toISOString(), ...extra })
    .eq('id', id);
}

// Fine-grained progress columns (stage / stage_label / stage_pct / total_pct).
// Throttled so a hot 4K encode doesn't hammer Postgres.
const stageThrottles = new Map();
async function setJobStage(id, { stage, label, stagePct, totalPct }) {
  const now = Date.now();
  const last = stageThrottles.get(id) || 0;
  const always = stagePct != null && stagePct >= 100;
  if (!always && now - last < 1500) return;
  stageThrottles.set(id, now);
  const patch = {
    stage,
    stage_label: label,
    updated_at: new Date().toISOString(),
  };
  if (stagePct != null) patch.stage_pct = Math.round(stagePct * 10) / 10;
  if (totalPct != null) patch.total_pct = Math.round(totalPct * 10) / 10;
  await supabase.from('transcode_jobs').update(patch).eq('id', id);
}

// Download source from R2 or public URL with progress tracking.
// Prefers direct R2 access (faster) when the URL matches the R2_PUBLIC_URL,
// falls back to HTTP fetch with 2-hour timeout for other URLs.
async function download(url, dest, onProgress) {
  // Try direct R2 access if the URL matches our R2 bucket
  if (PUBLIC_BASE && url.startsWith(PUBLIC_BASE)) {
    const key = url.replace(`${PUBLIC_BASE}/`, '');
    console.log(`[download] Direct R2 access: ${key}`);

    try {
      const { Body, ContentLength } = await r2.send(new GetObjectCommand({
        Bucket: BUCKET,
        Key: key
      }));

      const total = ContentLength || 0;
      let received = 0;

      // Convert AWS SDK stream to Node.js readable stream with progress
      const nodeStream = Readable.from(Body);
      const progressStream = new Readable({
        async read() {
          for await (const chunk of nodeStream) {
            received += chunk.length;
            if (onProgress && total) {
              onProgress(Math.min(100, (received / total) * 100));
            }
            this.push(chunk);
          }
          this.push(null);
        }
      });

      await pipeline(progressStream, createWriteStream(dest));
      console.log(`[download] Complete: ${(received / 1024 / 1024).toFixed(2)} MB`);
      return;
    } catch (err) {
      console.warn(`[download] R2 direct access failed: ${err.message}, falling back to HTTP`);
    }
  }

  // Check if we already have partial data for resume
  let existingBytes = 0;
  try {
    const { statSync } = await import('fs');
    if (statSync(dest).isFile()) {
      existingBytes = statSync(dest).size;
    }
  } catch (e) {
    // File doesn't exist yet, start from 0
  }

  // Fallback: HTTP download with 2-hour timeout
  console.log(existingBytes > 0 
    ? `[download] HTTP fetch RESUME from ${existingBytes}: ${url}` 
    : `[download] HTTP fetch: ${url}`);
    
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2 * 60 * 60 * 1000); // 2 hours

  try {
    const headers = {};
    if (existingBytes > 0) {
      headers['Range'] = `bytes=${existingBytes}-`;
    }

    const res = await fetch(url, { headers, signal: controller.signal });
    
    // 206 Partial Content is expected when resuming. 416 means we already have the whole file.
    if (existingBytes > 0 && res.status === 416) {
      console.log(`[download] Already completely downloaded.`);
      return; 
    }
    
    if (!res.ok || !res.body) {
      throw new Error(`download failed ${res.status} ${url}`);
    }

    // Determine total file size (Content-Length on a 206 is just the remaining length)
    const contentRange = res.headers.get('content-range');
    const total = contentRange 
      ? Number(contentRange.split('/')[1]) // e.g. "bytes 100-200/500" -> 500
      : Number(res.headers.get('content-length') || 0) + existingBytes;
      
    let received = existingBytes;

    const stream = new ReadableStream({
      start(controller) {
        const reader = res.body.getReader();
        const pump = async () => {
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) {
                console.log(`[download] Complete: ${(received / 1024 / 1024).toFixed(2)} MB`);
                controller.close();
                break;
              }
              received += value.byteLength;
              if (onProgress && total) {
                onProgress(Math.min(100, (received / total) * 100));
              }
              controller.enqueue(value);
            }
          } catch (err) { controller.error(err); }
        };
        pump();
      },
    });

    // If existingBytes > 0 AND the server actually gave us partial content (206), append. 
    // Otherwise, we got standard 200 OK so we overwrite.
    const flags = (existingBytes > 0 && res.status === 206) ? 'a' : 'w';
    await pipeline(stream, createWriteStream(dest, { flags }));
  } finally {
    clearTimeout(timeout);
  }
}

async function processJob(job) {
  const { id, film_id: filmId, source_url: sourceUrl, status } = job;
  const work = join(getWorkDir(), `worker-${filmId}-${id}`);
  const srcPath = join(work, 'source');
  mkdirSync(work, { recursive: true });

  try {
    let currentJob = job;

    // -------------------------------------------------------------------------
    // Stage 0: Download + Probe
    // -------------------------------------------------------------------------
    if (['queued', 'probing'].includes(currentJob.status)) {
      await setJobStatus(id, 'probing');
      await setJobStage(id, { stage: 'downloading', label: 'Downloading source', stagePct: 0, totalPct: 0 });

      await download(sourceUrl, srcPath, (p) => {
        if (p != null) setJobStage(id, { stage: 'downloading', label: 'Downloading source', stagePct: p, totalPct: p * 0.08 });
      });

      await setJobStage(id, { stage: 'probing', label: 'Extracting metadata', stagePct: 0, totalPct: 8 });

      const res = await runStage0(supabase, currentJob, srcPath);

      // Stop if downgraded or rejected
      if (res.status !== 'queued_for_encode') {
        const stageLabel = res.status === 'rejected_budget' ? 'Rejected: Insufficient storage' : 'Pending Manual Review';
        await setJobStage(id, { stage: res.status, label: stageLabel, stagePct: 100, totalPct: 10 });
        stageThrottles.delete(id);
        return;
      }

      await setJobStage(id, { stage: 'probing', label: 'Extracting metadata', stagePct: 100, totalPct: 10 });
      const { data } = await supabase.from('transcode_jobs').select('*').eq('id', id).single();
      currentJob = data;
    }

    // -------------------------------------------------------------------------
    // Stages 1-3: Encoding (run concurrently, thread-capped)
    // -------------------------------------------------------------------------
    if (currentJob.status === 'queued_for_encode') {
      await setJobStatus(id, 'encoding');

      const stages = [];

      if (currentJob.stage1_status !== 'complete') {
        stages.push(
          runStage1(supabase, currentJob, srcPath, work, THREADS.standard).then(() => {
            console.log(`[worker] stage1 done`);
          })
        );
      }

      if (currentJob.stage2_status !== 'complete') {
        stages.push(
          runStage2(supabase, currentJob, srcPath, work, THREADS.hq).then(() => {
            console.log(`[worker] stage2 done`);
          })
        );
      }

      if (currentJob.stage3_status !== 'complete') {
        stages.push(
          runStage3(supabase, currentJob, srcPath, work, THREADS.audio).then(() => {
            console.log(`[worker] stage3 done`);
          })
        );
      }

      if (stages.length > 0) {
        await setJobStage(id, { stage: 'encoding', label: 'Encoding', stagePct: 0, totalPct: 30 });
        await Promise.all(stages);
      }

      await setJobStatus(id, 'stage123_complete');
      const { data } = await supabase.from('transcode_jobs').select('*').eq('id', id).single();
      currentJob = data;
    }

    // -------------------------------------------------------------------------
    // Stage 4: Packaging
    // -------------------------------------------------------------------------
    if (currentJob.status === 'stage123_complete') {
      await setJobStatus(id, 'packaging');
      await setJobStage(id, { stage: 'packaging', label: 'Packaging CMAF Segments', stagePct: 0, totalPct: 70 });

      await runStage4(supabase, currentJob, work, r2);

      await setJobStage(id, { stage: 'packaging', label: 'Packaging CMAF Segments', stagePct: 100, totalPct: 80 });
      const { data } = await supabase.from('transcode_jobs').select('*').eq('id', id).single();
      currentJob = data;
    }

    // -------------------------------------------------------------------------
    // Stage 5: Promote (pointer flip — no upload step)
    // -------------------------------------------------------------------------
    if (currentJob.status === 'packaged') {
      await setJobStatus(id, 'promoting');
      await setJobStage(id, { stage: 'promoting', label: 'Promoting to live', stagePct: 0, totalPct: 90 });

      await runStage5(supabase, r2, currentJob, work);

      await setJobStage(id, { stage: 'done', label: 'Ready to stream', stagePct: 100, totalPct: 100 });
      console.log(`[worker] job ${id} done: film ${filmId}`);
    }

  } catch (err) {
    if (err.message !== 'budget overshoot') {
      console.error(`[worker] job ${id} FAILED: ${err.message}`);
      await setJobStatus(id, 'failed', {
        error: String(err.message || err),
        finished_at: new Date().toISOString(),
      });
      await setJobStage(id, { stage: 'failed', label: 'Processing failed', stagePct: 0, totalPct: 0 });
    }
  } finally {
    try { rmSync(work, { recursive: true, force: true }); } catch { /* noop */ }
    stageThrottles.delete(id);
    activeJobs = Math.max(0, activeJobs - 1);
  }
}

console.log(`[worker] ${WORKER_ID} polling every ${POLL_MS}ms (max ${MAX_CONCURRENT_JOBS} concurrent job${MAX_CONCURRENT_JOBS > 1 ? 's' : ''})`);
while (true) {
  try {
    // Gate: don't claim if we're at capacity
    if (activeJobs >= MAX_CONCURRENT_JOBS) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      continue;
    }

    const job = await claimJob();
    if (job) {
      activeJobs++;
      console.log(`[worker] job ${job.id}: film ${job.film_id} status=${job.status} (active ${activeJobs}/${MAX_CONCURRENT_JOBS})`);
      // Don't await — allow concurrent job processing
      processJob(job).catch(err => {
        console.error(`[worker] job ${job.id} unhandled: ${err.message}`);
      });
    } else {
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  } catch (err) {
    console.error(`[worker] loop error: ${err.message}`);
    await new Promise((r) => setTimeout(r, POLL_MS * 2));
  }
}
