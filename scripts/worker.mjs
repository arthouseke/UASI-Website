import { tmpdir, hostname } from 'os';
import { join } from 'path';
import { createWriteStream, createReadStream, mkdirSync, rmSync } from 'fs';
import { pipeline } from 'stream/promises';
import { createHash } from 'crypto';
import {
  createSupabase, createR2, PUBLIC_BASE,
  probe, deletePrefix, transcode, swapStaged, writeSourceAsset, writeRungAssets, wireFilm,
} from './lib/ingest-core.mjs';

// ---------------------------------------------------------------------------
// queue-driven transcoder worker
//   env: POLL_MS (default 5000) | INGEST_PRESET (default medium)
// Polls transcode_jobs (status=queued), claims one job at a time (SKIP LOCKED),
// downloads the source, probes it, transcodes, uploads, and wires the film row.
// ---------------------------------------------------------------------------
const supabase = createSupabase();
const r2 = createR2();
const POLL_MS = Number(process.env.POLL_MS || 5000);
const WORKER_ID = `${hostname()}-${process.pid}`;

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
    .eq('status', 'queued')
    .order('id')
    .limit(1)
    .maybeSingle();
  if (!row) return null;
  const { data: claimed, error: updErr } = await supabase
    .from('transcode_jobs')
    .update({ status: 'probing', worker_id: WORKER_ID, started_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', row.id)
    .eq('status', 'queued')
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

async function download(url, dest, onProgress) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`download failed ${res.status} ${url}`);
  const total = Number(res.headers.get('content-length') || 0);
  let received = 0;
  const stream = new ReadableStream({
    start(controller) {
      const reader = res.body.getReader();
      const pump = async () => {
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) { controller.close(); break; }
            received += value.byteLength;
            if (onProgress) onProgress(total ? Math.min(100, (received / total) * 100) : null);
            controller.enqueue(value);
          }
        } catch (err) { controller.error(err); }
      };
      pump();
    },
  });
  await pipeline(stream, createWriteStream(dest));
}

async function sha256File(file) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return hash.digest('hex');
}

async function processJob(job) {
  const { id, film_id: filmId, source_url: sourceUrl } = job;
  const work = join(tmpdir(), `worker-${filmId}-${id}-${Date.now()}`);
  const srcPath = join(work, 'source');
  mkdirSync(work, { recursive: true });

  try {
    await setJobStatus(id, 'downloading');
    await setJobStage(id, { stage: 'downloading', label: 'Downloading source', stagePct: 0, totalPct: 0 });
    await download(sourceUrl, srcPath, (p) => {
      if (p != null) setJobStage(id, { stage: 'downloading', label: 'Downloading source', stagePct: p, totalPct: p * 0.08 });
    });

    await setJobStatus(id, 'probing');
    await setJobStage(id, { stage: 'probing', label: 'Extracting metadata', stagePct: 0, totalPct: 8 });
    const info = await probe(srcPath);
    info.sha256 = await sha256File(srcPath);
    await setJobStage(id, { stage: 'probing', label: 'Extracting metadata', stagePct: 100, totalPct: 10 });
    await writeSourceAsset(supabase, filmId, info);

    await setJobStatus(id, 'encoding');
    const { data: film } = await supabase.from('films').select('title').eq('id', filmId).single();

    // total_pct weights: download 8 / probe 2 / masters 25 / standard 25 / hq 30 / upload 10
    const PHASE_BASE = {
      encoding_masters: 10,
      encoding_standard: 35,
      encoding_hq: 60,
      uploading: 90,
    };
    const PHASE_WEIGHT = {
      encoding_masters: 0.25,
      encoding_standard: 0.25,
      encoding_hq: 0.30,
      uploading: 0.10,
    };
    // Build to a versioned staging prefix first. The existing (possibly live)
    // ladder/masters are left untouched until swapStaged() promotes the new
    // build, so a re-encode of a published film never leaves it streamless.
    const { ladderMeta, videoUrl, masterHevcUrl, masterH264Url } = await transcode({
      r2, info, filePath: srcPath, filmId, ladderMode: true, version: id,
      onProgress: (ev) => {
        const base = PHASE_BASE[ev.phase] ?? 90;
        const weight = PHASE_WEIGHT[ev.phase] ?? 0.10;
        setJobStage(id, {
          stage: ev.phase,
          label: ev.label,
          stagePct: ev.stagePct,
          totalPct: base + (ev.stagePct * weight),
        });
      },
    });

    await setJobStatus(id, 'uploading');
    await setJobStage(id, { stage: 'uploading', label: 'Promoting to CDN', stagePct: 0, totalPct: 95 });
    await swapStaged(r2, filmId, id);
    await setJobStage(id, { stage: 'uploading', label: 'Uploading to CDN', stagePct: 100, totalPct: 100 });

    await writeRungAssets(supabase, filmId, ladderMeta);

    await wireFilm(supabase, filmId, {
      info, videoUrl, masterHevcUrl, masterH264Url, ladderMeta,
      title: film?.title || `Film ${filmId}`,
    });

    // optionally drop the R2 source object (free plan: don't keep 5GB originals)
    if (process.env.DELETE_SOURCE !== '0') {
      try { await deletePrefix(r2, `sources/${filmId}/`); console.log(`[worker] job ${id}: deleted R2 source sources/${filmId}/`); }
      catch (e) { console.warn(`[worker] job ${id}: source cleanup skipped: ${e.message}`); }
    }

    // sweep any orphaned staging leftovers in case a swap partially failed
    try { await deletePrefix(r2, `staging/${filmId}/`); } catch { /* best-effort */ }

    await setJobStage(id, { stage: 'done', label: 'Ready to stream', stagePct: 100, totalPct: 100 });
    await setJobStatus(id, 'done', { finished_at: new Date().toISOString(), error: null, stage: 'done', stage_label: 'Ready to stream', stage_pct: 100, total_pct: 100 });
    console.log(`[worker] job ${id} done: film ${filmId} -> ${videoUrl}`);
  } catch (err) {
    console.error(`[worker] job ${id} FAILED: ${err.message}`);
    await setJobStatus(id, 'failed', { error: String(err.message || err), finished_at: new Date().toISOString(), stage: 'failed', stage_label: 'Processing failed' });
  } finally {
    try { rmSync(work, { recursive: true, force: true }); } catch { /* noop */ }
    stageThrottles.delete(id);
  }
}

console.log(`[worker] ${WORKER_ID} polling every ${POLL_MS}ms`);
while (true) {
  try {
    const job = await claimJob();
    if (job) {
      console.log(`[worker] job ${job.id}: film ${job.film_id} status=${job.status}`);
      await processJob(job);
    } else {
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  } catch (err) {
    console.error(`[worker] loop error: ${err.message}`);
    await new Promise((r) => setTimeout(r, POLL_MS * 2));
  }
}
