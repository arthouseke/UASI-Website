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
  // Mirrors the DB function (00051): only freshly-queued work is claimable
  // unconditionally; in-flight statuses need 15 minutes of silence first.
  const staleBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { data: queuedRow } = await supabase
    .from('transcode_jobs')
    .select('*')
    .eq('status', 'queued')
    .order('id')
    .limit(1)
    .maybeSingle();

  let row = queuedRow || null;
  if (!row) {
    const { data: encodeRow } = await supabase
      .from('transcode_jobs')
      .select('*')
      .eq('status', 'queued_for_encode')
      .order('id')
      .limit(1)
      .maybeSingle();
    row = encodeRow || null;
  }
  if (!row) {
    // A live worker keeps updated_at fresh (<=1.5s); only a dead one goes stale.
    const { data: staleInFlight } = await supabase
      .from('transcode_jobs')
      .select('*')
      .in('status', ['probing', 'encoding', 'packaging', 'promoting'])
      .lt('updated_at', staleBefore)
      .order('id')
      .limit(1)
      .maybeSingle();
    row = staleInFlight || null;
  }
  if (!row) {
    // Promotion retries are gated on next_retry_at so backoff is real.
    const { data: promo } = await supabase
      .from('transcode_jobs')
      .select('*')
      .eq('status', 'queued_for_promotion')
      .order('id')
      .limit(10);
    row = (promo || []).find(j => !j.next_retry_at || new Date(j.next_retry_at).getTime() <= Date.now()) || null;
  }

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

// ---- Encoding sub-progress + weighted total (Phase 1 §3) ----
// While status='encoding', stage1/2/3_pct are reported independently, and
// total_pct is a weighted aggregate: Standard .15, HQ .70, Audio .15.
const STAGE_WEIGHTS = [0.15, 0.70, 0.15];
const stagePctCache = new Map(); // `${id}:${n}` -> 0..100
const encodeThrottles = new Map();

async function setStageProgress(id, stageNum, pct) {
  const key = `${id}:${stageNum}`;
  stagePctCache.set(key, Math.max(0, Math.min(100, Number(pct) || 0)));
  const now = Date.now();
  const last = encodeThrottles.get(key) || 0;
  const always = stagePctCache.get(key) >= 100;
  if (!always && now - last < 1500) return;
  encodeThrottles.set(key, now);

  const pcts = STAGE_WEIGHTS.map((_, i) => stagePctCache.get(`${id}:${i + 1}`) ?? 0);
  const encodingPct = pcts.reduce((sum, p, i) => sum + p * STAGE_WEIGHTS[i], 0);
  // Scale the weighted encode percent into the 25-90 band (§3).
  const totalPct = 25 + encodingPct * 0.65;

  const patch = {
    [`stage${stageNum}_pct`]: Math.round(stagePctCache.get(key) * 10) / 10,
    total_pct: Math.round(totalPct * 10) / 10,
    updated_at: new Date().toISOString(),
  };
  await supabase.from('transcode_jobs').update(patch).eq('id', id);
}

// ---- Promotion retry (Phase 1 §4) ----
// The promotion transaction is idempotent, so a transient DB failure shouldn't
// need a human. Retry up to 3 times with exponential backoff, then surface a
// real terminal state (failed_promotion). Backoff is made real via a
// next_retry_at timestamp that gates the claim query.
const PROMOTION_BACKOFF_SEC = [5, 30, 120];

async function runPromotion(supabase, r2, job, work) {
  const attempt = Number(job.promotion_retries || 0);
  try {
    await runStage5(supabase, r2, job, work);
    return { ok: true };
  } catch (err) {
    const retries = attempt + 1;
    const message = String(err.message || err);
    if (retries >= 3) {
      await setJobStatus(job.id, 'failed_promotion', {
        error: message,
        promotion_retries: retries,
        finished_at: new Date().toISOString(),
      });
      await setJobStage(job.id, { stage: 'failed_promotion', label: 'Publishing failed', stagePct: 0, totalPct: 0 });
      console.error(`[worker] job ${job.id} promotion FAILED permanently after ${retries} attempts: ${message}`);
      return { ok: false, permanent: true };
    }
    const backoff = PROMOTION_BACKOFF_SEC[retries - 1] ?? 120;
    const nextRetry = new Date(Date.now() + backoff * 1000).toISOString();
    await setJobStatus(job.id, 'queued_for_promotion', {
      error: message,
      promotion_retries: retries,
      next_retry_at: nextRetry,
    });
    await setJobStage(job.id, { stage: 'queued_for_promotion', label: `Retrying publish (${retries}/3)`, stagePct: 0, totalPct: 90 });
    console.warn(`[worker] job ${job.id} promotion attempt ${retries} failed; retrying in ${backoff}s: ${message}`);
    return { ok: false, permanent: false };
  }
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
    // Also entered from a claimed `encoding` job: a worker that died mid-encode
    // leaves the job at `encoding` with only some stageN_status rows complete,
    // and the stale-claim gate hands it to the next worker. Gating on
    // `queued_for_encode` alone made that claim a no-op, so the poll loop
    // re-claimed it instantly and spun. A claimed `encoding` job now resumes:
    // every stage whose stageN_status is not 'complete' runs, the finished ones
    // are skipped (stage1/2/3 write their own artifacts, and runStageN is what
    // marks them complete).
    if (currentJob.status === 'queued_for_encode' || currentJob.status === 'encoding') {
      if (currentJob.status === 'queued_for_encode') {
        await setJobStatus(id, 'encoding');
      }
      // Only claim the 25% "preparing rungs" label when there is encoding left
      // to do — a resumed job whose stages are all complete must not have its
      // progress walked backwards on the way to packaging.
      const encodePending = ['stage1_status', 'stage2_status', 'stage3_status']
        .some((k) => currentJob[k] !== 'complete');
      if (encodePending) {
        await setJobStage(id, { stage: 'encoding', label: 'Encoding — preparing rungs', stagePct: 0, totalPct: 25 });
      }

      const stages = [];

      if (currentJob.stage1_status !== 'complete') {
        stages.push(
          (async () => {
            await supabase.from('transcode_jobs').update({ stage1_status: 'running' }).eq('id', id);
            await runStage1(supabase, currentJob, srcPath, work, THREADS.standard, (pct) => {
              setStageProgress(id, 1, pct);
            });
          })().then(() => console.log(`[worker] stage1 done`))
        );
      }

      if (currentJob.stage2_status !== 'complete') {
        stages.push(
          (async () => {
            await supabase.from('transcode_jobs').update({ stage2_status: 'running' }).eq('id', id);
            await runStage2(supabase, currentJob, srcPath, work, THREADS.hq, (pct) => {
              setStageProgress(id, 2, pct);
            });
          })().then(() => console.log(`[worker] stage2 done`))
        );
      }

      if (currentJob.stage3_status !== 'complete') {
        stages.push(
          (async () => {
            await supabase.from('transcode_jobs').update({ stage3_status: 'running' }).eq('id', id);
            await runStage3(supabase, currentJob, srcPath, work, THREADS.audio, (pct) => {
              setStageProgress(id, 3, pct);
            });
          })().then(() => console.log(`[worker] stage3 done`))
        );
      }

      if (stages.length > 0) {
        // allSettled (not all): a stage failing must NOT reject-and-teardown the
        // work dir underneath its siblings. Let Standard/HQ/Audio each finish
        // naturally (Phase 1 §2), then handle the terminal state below.
        const results = await Promise.allSettled(stages);
        for (const r of results) {
          if (r.status === 'rejected') {
            console.error(`[worker] encode stage rejected: ${r.reason?.message || r.reason}`);
          }
        }
      }

      // A stage failure already flipped the job to the matching failed_stageN.
      // Let that terminal state stand — loudly; otherwise advance to packaging.
      const { data: afterEncode } = await supabase.from('transcode_jobs').select('*').eq('id', id).single();
      const failedStage = ['failed_stage1', 'failed_stage2', 'failed_stage3'].find(s => s === afterEncode.status);
      if (failedStage) {
        console.error(`[worker] job ${id} terminated at ${failedStage}: ${afterEncode.error || 'unknown error'}`);
        stageThrottles.delete(id);
        return;
      }

      await setJobStatus(id, 'packaging');
      const { data: data2 } = await supabase.from('transcode_jobs').select('*').eq('id', id).single();
      currentJob = data2;
    }

    // -------------------------------------------------------------------------
    // Stage 4: Packaging
    // -------------------------------------------------------------------------
    if (currentJob.status === 'packaging') {
      await setJobStage(id, { stage: 'packaging', label: 'Packaging CMAF Segments', stagePct: 0, totalPct: 90 });

      // Resume-safe: a worker restart mid-packaging must not re-run Shaka
      // Packager. Only package if stage4 isn't already complete; Stage 4's
      // finalize RPC charges only the uncharged delta, so a resumed package
      // cannot double-charge.
      if (currentJob.stage4_status !== 'complete') {
        await runStage4(supabase, currentJob, work, r2);
      }

      await setJobStatus(id, 'promoting');
      await setJobStage(id, { stage: 'promoting', label: 'Promoting to live', stagePct: 100, totalPct: 97 });
      const { data: data3 } = await supabase.from('transcode_jobs').select('*').eq('id', id).single();
      currentJob = data3;
    }

    // -------------------------------------------------------------------------
    // Stage 5: Promote (pointer flip — with retry + backoff)
    // -------------------------------------------------------------------------
    if (currentJob.status === 'promoting' || currentJob.status === 'queued_for_promotion') {
      await setJobStatus(id, 'promoting');

      const result = await runPromotion(supabase, r2, currentJob, work);
      if (!result.ok) {
        stageThrottles.delete(id);
        return;
      }

      await setJobStage(id, { stage: 'promoted', label: 'Ready to stream', stagePct: 100, totalPct: 100 });
      console.log(`[worker] job ${id} done: film ${filmId}`);
    }

  } catch (err) {
    // Respect a terminal failure the stage already wrote (failed_probe,
    // failed_stageN, rejected_budget, failed_promotion, ...). Only fall back
    // to the generic 'failed' when nothing more specific was recorded.
    const { data: curj } = await supabase.from('transcode_jobs').select('status').eq('id', id).single();
    const alreadyTerminal = curj?.status === 'rejected_budget'
      || curj?.status === 'pending_manual_review'
      || curj?.status?.startsWith('failed')
      || curj?.status === 'queued_for_promotion';
    if (!alreadyTerminal) {
      console.error(`[worker] job ${id} FAILED: ${err.message}`);
      await setJobStatus(id, 'failed', {
        error: String(err.message || err),
        finished_at: new Date().toISOString(),
      });
      await setJobStage(id, { stage: 'failed', label: 'Processing failed', stagePct: 0, totalPct: 0 });
    } else {
      // A stage already wrote the terminal state — surface it loudly rather
      // than letting the job go quiet under a sibling's tail-end output.
      console.error(`[worker] job ${id} ended at ${curj?.status}: ${curj?.error || err.message}`);
    }
  } finally {
    // Recoverability guard: only wipe the work dir once a job fully RESOLVED
    // (promoted). Terminal failures keep their intermediates on disk so
    // scripts/recover-job.mjs can re-encode a bad rung and resume — otherwise
    // every failure burns a full re-transcode. A DB read failure defaults to
    // KEEPING the dir (leak beats data loss).
    let finalStatus = null;
    try {
      const { data: fin } = await supabase.from('transcode_jobs').select('status').eq('id', id).maybeSingle();
      finalStatus = fin?.status ?? null;
    } catch { /* keep work dir */ }
    if (finalStatus === 'promoted') {
      try { rmSync(work, { recursive: true, force: true }); } catch { /* noop */ }
    } else {
      console.warn(`[worker] job ${id} ended ${finalStatus || 'unknown'} — work dir kept for recovery: ${work}`);
    }
    stageThrottles.delete(id);
    encodeThrottles.delete(id);
    for (const k of [...stagePctCache.keys()]) if (k.startsWith(`${id}:`)) stagePctCache.delete(k);
    activeJobs = Math.max(0, activeJobs - 1);
  }
}

console.log(`[worker] ${WORKER_ID} polling every ${POLL_MS}ms (max ${MAX_CONCURRENT_JOBS} concurrent job${MAX_CONCURRENT_JOBS > 1 ? 's' : ''})`);

// Hot-spin guard. A claim that results in no progress used to re-enter the loop
// with no delay, because claimJob() only sleeps when it returns null — that is
// how one stuck job produced ~350 claims in seconds. The DB-side stale gate
// (00051) is the real fix; this is the belt-and-braces for any future no-op
// claim path, so a worker can never hammer the same row in a tight loop.
const RECLAIM_GUARD_MS = 3000;
let lastClaim = { id: null, at: 0 };

while (true) {
  try {
    // Gate: don't claim if we're at capacity
    if (activeJobs >= MAX_CONCURRENT_JOBS) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      continue;
    }

    const job = await claimJob();
    if (job) {
      const recentlyClaimed = job.id === lastClaim.id && Date.now() - lastClaim.at < RECLAIM_GUARD_MS;
      if (recentlyClaimed) {
        console.warn(`[worker] job ${job.id} re-claimed ${Date.now() - lastClaim.at}ms after the last claim at status=${job.status} — backing off instead of spinning`);
        await new Promise((r) => setTimeout(r, POLL_MS));
        continue;
      }
      lastClaim = { id: job.id, at: Date.now() };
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

// ---------------------------------------------------------------------------
// process-level resilience: log — don't die on — stray rejections. The poll
// loop already try/catches, but an un-awaited rejection or a synchronous throw
// inside a stage would otherwise kill a long-running single instance mid-upload.
// ---------------------------------------------------------------------------
process.on('unhandledRejection', (reason) => {
  console.error(`[worker] unhandledRejection: ${reason instanceof Error ? reason.stack || reason.message : String(reason)}`);
});
process.on('uncaughtException', (err) => {
  console.error(`[worker] uncaughtException: ${err.stack || err.message}`);
});
