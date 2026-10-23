import { existsSync } from 'fs';
import {
  createSupabase, createR2, PUBLIC_BASE,
  uploadFile, listKeys,
} from './lib/ingest-core.mjs';

const args = process.argv.slice(2);
const getArg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const filePath = getArg('--file');
const TIMEOUT_MS = (Number(getArg('--timeout-min')) || 20) * 60 * 1000;
if (!filePath || !existsSync(filePath)) { console.error('usage: node scripts/_e2e-pipeline.mjs --file <path> [--timeout-min n]'); process.exit(1); }

const supabase = createSupabase();
const r2 = createR2();

// 1. create the test film row
const { data: film, error: fe } = await supabase
  .from('films')
  .insert({
    title: 'E2E Pipeline',
    slug: `e2e-pipeline-${Date.now().toString(36)}`,
    year: '2026',
    genres: ['Test'],
    synopsis: '6-stage pipeline end-to-end verification.',
    language: 'English',
    origin_country: '—',
    arthouse: false,
    status: 'draft',
    visibility: 'private',
    views: 0,
    earnings: 0,
    metadata: {},
  })
  .select('id')
  .single();
if (fe) { console.error(`film insert failed: ${fe.message}`); process.exit(1); }
const filmId = film.id;
console.log(`created film id=${filmId}`);

// 2. upload source to R2 exactly where upload/complete points source_url
//    (extension comes from the real file so .mkv/.mov sources are supported)
const ext = filePath.split('.').pop().toLowerCase();
const srcKey = `sources/${filmId}/source.${ext}`;
await uploadFile(r2, srcKey, filePath);
const sourceUrl = `${PUBLIC_BASE}/${srcKey}`;

// 3. enqueue a real job (what /api/transcode/enqueue does)
const { data: job, error: je } = await supabase
  .from('transcode_jobs')
  .insert({ film_id: filmId, status: 'queued', source_url: sourceUrl, requested_preset: 'standard', worker_id: null })
  .select('id')
  .single();
if (je) { console.error(`enqueue failed: ${je.message}`); process.exit(1); }
const jobId = job.id;
console.log(`enqueued job ${jobId} -> ${sourceUrl}`);

// 4. poll until a terminal status
const started = Date.now();
let last = '';
let final;
for (;;) {
  await new Promise((r) => setTimeout(r, 4000));
  const { data: row } = await supabase.from('transcode_jobs').select('*').eq('id', jobId).maybeSingle();
  if (!row) { console.error('job row disappeared'); process.exit(1); }
  const line = `job ${jobId}: status=${row.status} stage=${row.stage ?? ''} ${row.stage_pct ?? ''}% ${row.error ? 'ERR=' + row.error.slice(0, 120) : ''}`;
  if (line !== last) { console.log(line); last = line; }
  if (['promoted', 'failed', 'failed_probe', 'failed_stage1', 'failed_stage2', 'failed_stage3', 'failed_stage4', 'failed_budget_overshoot', 'failed_promotion', 'rejected_budget', 'pending_manual_review'].includes(row.status)) { final = row; break; }
  if (Date.now() - started > TIMEOUT_MS) { console.error('TIMEOUT'); process.exit(1); }
}

if (final.status !== 'promoted') {
  console.error(`JOB FAILED: status=${final.status}`);
  process.exit(1);
}

// 5. verify wiring + ladder
const { data: f2 } = await supabase.from('films').select('id,title,status,video_url').eq('id', filmId).single();
console.log('film.video_url =', f2?.video_url);
const masterUrl = `${PUBLIC_BASE}/cmaf/${filmId}/${jobId}/master.m3u8`;
const master = await (await fetch(masterUrl)).text();
console.log('--- master.m3u8 ---');
console.log(master.trim());
const ladderKeys = await listKeys(r2, `cmaf/${filmId}/${jobId}/`);
console.log(`ladder keys: ${ladderKeys.length}`);
console.log(ladderKeys.slice(0, 12).join('\n'));
console.log(`PROMOTED job=${jobId} film=${filmId}`);