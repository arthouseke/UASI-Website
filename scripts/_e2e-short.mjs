import { existsSync } from 'fs';
import {
  createSupabase, createR2, PUBLIC_BASE,
  uploadFile, listKeys, probe,
} from './lib/ingest-core.mjs';

// Phase 5 short-clip leg: enqueue a REAL transcode job through the queue and
// watch the already-running worker take it to `done`, then verify playback.
// Usage: node scripts/_e2e-short.mjs --file <path> [--timeout-min 15]

const args = process.argv.slice(2);
const getArg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const filePath = getArg('--file');
const TIMEOUT_MS = (Number(getArg('--timeout-min')) || 15) * 60 * 1000;
if (!filePath || !existsSync(filePath)) { console.error('usage: node scripts/_e2e-short.mjs --file <path>'); process.exit(1); }

const supabase = createSupabase();
const r2 = createR2();

// 1. create the test film row
const { data: film, error: fe } = await supabase
  .from('films')
  .insert({
    title: 'E2E Short Clip',
    slug: `player-test-e2e-short-${Date.now().toString(36)}`,
    year: '2026',
    genres: ['Test'],
    synopsis: 'Phase 5 E2E short-clip leg — enqueued through the real transcode queue.',
    language: 'English',
    origin_country: '—',
    arthouse: false,
    status: 'published',
    visibility: 'public',
    views: 0,
    earnings: 0,
    metadata: {},
  })
  .select('id')
  .single();
if (fe) { console.error(`film insert failed: ${fe.message}`); process.exit(1); }
const filmId = film.id;
console.log(`created film id=${filmId}`);

// 2. upload source to R2 (exactly where upload/complete points movie_file_url)
const srcKey = `sources/${filmId}/source.mp4`;
await uploadFile(r2, srcKey, filePath);
const sourceUrl = `${PUBLIC_BASE}/${srcKey}`;

// 3. enqueue a real job (what transcode/enqueue does)
const { data: job, error: je } = await supabase
  .from('transcode_jobs')
  .insert({ film_id: filmId, status: 'queued', source_url: sourceUrl, preset: 'fast', worker_id: null })
  .select('id')
  .single();
if (je) { console.error(`enqueue failed: ${je.message}`); process.exit(1); }
const jobId = job.id;
console.log(`enqueued job ${jobId} -> ${sourceUrl}`);

// 4. poll until done/failed
const info = await probe(filePath);
console.log(`source: ${info.width}x${info.height} ${info.durationSec.toFixed(1)}s audio=${info.hasAudio}`);
console.log(`waiting for worker (timeout ${TIMEOUT_MS / 60000}min, poll 5s)...`);
const started = Date.now();
let lastStatus = '';
let final;
for (;;) {
  await new Promise((r) => setTimeout(r, 5000));
  const { data: row } = await supabase.from('transcode_jobs').select('*').eq('id', jobId).maybeSingle();
  if (!row) { console.error('job row disappeared'); process.exit(1); }
  const line = `job ${jobId}: ${row.status}${row.stage ? ` [${row.stage} ${row.stage_pct ?? ''}% t=${row.total_pct ?? ''}%]` : ''}${row.error ? ` ERR=${row.error.slice(0, 140)}` : ''}`;
  if (line !== lastStatus) { console.log(line); lastStatus = line; }
  if (row.status === 'done' || row.status === 'failed') { final = row; break; }
  if (Date.now() - started > TIMEOUT_MS) { console.error('TIMEOUT waiting for job'); process.exit(1); }
}

if (final.status !== 'done') process.exit(1);

// 5. verify wiring + objects + watch page
const { data: f2 } = await supabase.from('films').select('id,title,status,video_url,movie_file_url,metadata').eq('id', filmId).single();
console.log('film.video_url =', f2.video_url);
const masterUrl = `${PUBLIC_BASE}/ladder/${filmId}/master.m3u8`;
const master = await (await fetch(masterUrl)).text();
console.log('--- master.m3u8 ---'); console.log(master.trim());
const ladderKeys = await listKeys(r2, `ladder/${filmId}/`);
console.log(`ladder keys: ${ladderKeys.length} (${ladderKeys.slice(0, 12).join(', ')}${ladderKeys.length > 12 ? ', …' : ''})`);
const masters = ladderKeys.filter((k) => k.endsWith('.m3u8'));
for (const k of masters) {
  const t = await (await fetch(`${PUBLIC_BASE}/${k}`)).text();
  const ts = t.split('\n').filter((l) => l && !l.startsWith('#')).length;
  console.log(`${k}: ${ts} media segments`);
}

try {
  const watch = await fetch(`http://localhost:3000/watch/${filmId}`, { redirect: 'manual' });
  const html = await watch.text();
  console.log(`watch page: HTTP ${watch.status} (${html.length} bytes, contains player=${/shaka|hls\.js|mux\.js|video/i.test(html)})`);
} catch (e) {
  console.log(`watch page check skipped: ${e.message}`);
}

console.log(`DONE job=${jobId} film=${filmId} watch=/watch/${filmId}`);