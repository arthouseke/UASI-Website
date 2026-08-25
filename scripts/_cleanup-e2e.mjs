import { createSupabase, createR2, deletePrefix } from './lib/ingest-core.mjs';

const FILM_ID = 593;
const JOB_ID = 5;

const sb = createSupabase();
const r2 = createR2();

// R2 objects
for (const prefix of [`ladder/${FILM_ID}/`, `sources/${FILM_ID}/`, `subs/${FILM_ID}/`, `films/${FILM_ID}.mp4`, `films/${FILM_ID}-h264.mp4`]) {
  const n = await deletePrefix(r2, prefix);
  console.log(`R2 cleared ${prefix}: ${n} objects`);
}

// DB rows
const { error: je } = await sb.from('transcode_jobs').delete().eq('id', JOB_ID);
console.log(`job ${JOB_ID} deleted: ${je ? je.message : 'ok'}`);
const { error: fe } = await sb.from('films').delete().eq('id', FILM_ID);
console.log(`film ${FILM_ID} deleted: ${fe ? fe.message : 'ok'}`);

// confirm
const { data: j } = await sb.from('transcode_jobs').select('id').eq('id', JOB_ID);
const { data: f } = await sb.from('films').select('id').eq('id', FILM_ID);
console.log(`verify: job rows=${j?.length ?? 0} film rows=${f?.length ?? 0}`);