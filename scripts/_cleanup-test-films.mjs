import { createSupabase, createR2, deletePrefix, listKeys } from './lib/ingest-core.mjs';

const FILM_IDS = [573, 574, 575, 576, 577, 579];
const sb = createSupabase();
const r2 = createR2();

for (const id of FILM_IDS) {
  const prefixes = [`ladder/${id}/`, `sources/${id}/`, `subs/${id}/`, `staging/${id}/`, `films/${id}.mp4`, `films/${id}-h264.mp4`];
  for (const p of prefixes) {
    try {
      const n = await deletePrefix(r2, p);
      if (n > 0) console.log(`R2 ${p}: ${n} objects`);
    } catch (e) { console.log(`R2 ${p}: skip (${e.message})`); }
  }
  // films metadata row also references artwork in the films bucket — probe the film row first
  const { data: f } = await sb.from('films').select('id,poster_url,portrait_url,backdrop_url').eq('id', id).maybeSingle();
  if (f) {
    for (const [k, v] of Object.entries(f)) {
      if (v && typeof v === 'string' && v.includes('storage.googleapis.com')) {
        const m = v.match(/\/object\/public\/([^?]+)/);
        if (m) { try { await deletePrefix(r2, `artwork/${id}/`); } catch {} }
      }
    }
    await sb.from('films').delete().eq('id', id);
    console.log(`film ${id} deleted`);
  } else {
    console.log(`film ${id}: already gone`);
  }
}

// verify
const { data: rows } = await sb.from('films').select('id,title,status').in('id', FILM_IDS);
console.log('remaining:', JSON.stringify(rows ?? []));
const { data: j } = await sb.from('transcode_jobs').select('id,film_id').in('film_id', FILM_IDS);
console.log('orphan jobs:', JSON.stringify(j ?? []));