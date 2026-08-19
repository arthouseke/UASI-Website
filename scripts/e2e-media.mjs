// e2e-media.mjs — staged end-to-end check for the media fields v2 data layer.
//
//   node scripts/e2e-media.mjs precheck      schema read-only check BEFORE migration
//   node scripts/e2e-media.mjs postcheck     schema read-only check AFTER migration
//   node scripts/e2e-media.mjs roundtrip     full data round-trip (creates + cleans up a test film)
//
// Uses the service role key (bypasses RLS) and the same Supabase DB connection
// that scripts/run-migrations.mjs uses. All database rows/objects are cleaned up.

import { readFileSync } from 'fs';
import pg from 'pg';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { fileURLToPath } from 'url';

// ---------- connection/config ----------
const PGPASSWORD = encodeURIComponent('REDACTED');
const DB_URL = `postgresql://postgres.gddphwfrknwgekdxdvkn:${PGPASSWORD}@aws-0-eu-west-1.pooler.supabase.com:6543/postgres`;

const stdout = (line) => { console.log(line); };
const ENV_PATH = fileURLToPath(new URL('../.env.local', import.meta.url));
function loadEnv() {
  const out = {};
  for (const raw of readFileSync(ENV_PATH, 'utf-8').split(/\r?\n/)) {
    const m = raw.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

const REQUIRED_COLUMNS = ['hero_url', 'poster_url', 'backdrop_urls', 'bts', 'trailer_url', 'landscape_poster_url'];
const NEW_COLUMNS = ['poster_promo_url', 'landscape_promo_url', 'frames', 'active_frame_index', 'extras'];

async function pgClient() {
  const client = new pg.Client({ connectionString: DB_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();
  return client;
}

async function filmsColumns(client) {
  const { rows } = await client.query(
    `SELECT column_name, data_type, is_nullable FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'films' ORDER BY ordinal_position`
  );
  return rows;
}

// ---------- stages ----------
async function schemaCheck(stageName, expectNew) {
  const client = await pgClient();
  stdout(`--- ${stageName} ---`);
  const cols = await filmsColumns(client);
  const names = new Set(cols.map(c => c.column_name));
  stdout(`films columns (${cols.length}): ${[...names].sort().join(', ')}`);
  let ok = true;
  for (const c of REQUIRED_COLUMNS) {
    if (!names.has(c)) { stdout(`  ✗ MISSING legacy/required column: ${c}`); ok = false; }
  }
  for (const c of NEW_COLUMNS) {
    const present = names.has(c);
    if (expectNew && !present) { stdout(`  ✗ MISSING new column: ${c}`); ok = false; }
    if (!expectNew && present) { stdout(`  · (not migrated yet — expected) new column present: ${c}`); }
  }
  if (expectNew) {
    const { rows: [r] } = await client.query(
      `SELECT (SELECT count(*) FROM films WHERE frames <> '{}')::int AS backfilled_frames,
              (SELECT count(*) FROM films WHERE extras IS NOT NULL AND extras <> '[]'::jsonb)::int AS backfilled_extras`
    );
    stdout(`backfilled rows: frames=${r.backfilled_frames}, extras=${r.backfilled_extras}`);
  }
  await client.end();
  stdout(ok ? `RESULT: ${stageName} PASS` : `RESULT: ${stageName} FAIL`);
  if (!ok) process.exit(1);
}

async function roundtrip() {
  const env = loadEnv();
  const supabase = createSupabaseClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const slug = `e2e-media-test-${Date.now()}`;
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  stdout(`--- media data round-trip ---`);
  stdout(`test film slug: ${slug}`);

  const uploaded = [];
  try {
    // 0) clean any leftovers from a previous failed run
    const { data: leftovers, error: delErr } = await supabase
      .from('films').delete().ilike('slug', 'e2e-media-test-%').select('id');
    if (delErr) { stdout(`  ! cleanup delete failed (continuing): ${delErr.message}`); }
    else if (leftovers?.length) stdout(`  cleaned ${leftovers.length} leftover test film(s)`);

    // 1) upload two tiny images to the film-images bucket (service role)
    for (const name of ['frame-a.png', 'frame-b.png']) {
      const { data, error } = await supabase.storage
        .from('film-images')
        .upload(`e2e/${slug}/${name}`, png, { contentType: 'image/png', upsert: true });
      if (error) throw new Error(`image upload ${name} failed: ${error.message}`);
      const { data: pub } = supabase.storage.from('film-images').getPublicUrl(data.path);
      uploaded.push({ path: data.path, url: pub.publicUrl });
      stdout(`  uploaded ${name} → ${data.path}`);
    }
    const [imgA, imgB] = uploaded;

    // 2) create the test film with the FULL media v2 payload
    const extras = [
      { id: 'e2e-live-1', kind: 'bts', label: 'Live BTS Clip', url: imgB.url, source: 'upload', thumbnail: imgA.url },
      { id: 'e2e-live-2', kind: 'interview', label: 'Director Interview', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', source: 'link', thumbnail: imgA.url },
    ];
    const { data: film, error: insErr } = await supabase
      .from('films')
      .insert({
        title: 'E2E Media Test', slug, year: '2026', status: 'draft', visibility: 'unlisted',
        poster_url: imgA.url,
        poster_promo_url: imgA.url,
        landscape_poster_url: imgB.url,
        landscape_promo_url: imgB.url,
        frames: [imgA.url, imgB.url],
        active_frame_index: 1,
        trailer_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        extras,
      })
      .select('id,title,slug')
      .single();
    if (insErr) throw new Error(`film insert failed: ${insErr.message}`);
    stdout(`  created film id=${film.id}`);

    // 3) read back and assert every field round-tripped
    const { data: row, error: getErr } = await supabase
      .from('films')
      .select('id,poster_url,poster_promo_url,landscape_poster_url,landscape_promo_url,frames,active_frame_index,trailer_url,extras,hero_url')
      .eq('id', film.id)
      .single();
    if (getErr) throw new Error(`select failed: ${getErr.message}`);

    const checks = [
      ['poster_url', row.poster_url, imgA.url],
      ['poster_promo_url', row.poster_promo_url, imgA.url],
      ['landscape_poster_url', row.landscape_poster_url, imgB.url],
      ['landscape_promo_url', row.landscape_promo_url, imgB.url],
      ['frames[0]', row.frames?.[0], imgA.url],
      ['frames[1]', row.frames?.[1], imgB.url],
      ['active_frame_index', row.active_frame_index, 1],
      ['trailer_url', row.trailer_url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
      ['extras.length', row.extras?.length, 2],
      ['extras[0].url', row.extras?.[0]?.url, imgB.url],
      ['extras[1].kind', row.extras?.[1]?.kind, 'interview'],
      ['extras[1].thumbnail', row.extras?.[1]?.thumbnail, imgA.url],
    ];
    let failed = 0;
    for (const [label, got, want] of checks) {
      const pass = JSON.stringify(got) === JSON.stringify(want);
      stdout(`  ${pass ? '✓' : '✗'} ${label}: ${JSON.stringify(got)}`);
      if (!pass) failed++;
    }

    // 4) hero sync — the pattern updateFilmMedia uses: hero_url = frames[active_frame_index]
    const { error: syncErr } = await supabase
      .from('films')
      .update({ hero_url: row.frames[row.active_frame_index] })
      .eq('id', film.id);
    if (syncErr) throw new Error(`hero sync update failed: ${syncErr.message}`);
    const { data: synced } = await supabase.from('films').select('hero_url').eq('id', film.id).single();
    const syncPass = synced.hero_url === imgB.url;
    stdout(`  ${syncPass ? '✓' : '✗'} hero_url sync: ${synced.hero_url}`);
    if (!syncPass) failed++;

    // 5) fallback derivation mirroring mapRowToFilm for a frames-less row
    const { data: fallback, error: fbErr } = await supabase
      .from('films')
      .update({ frames: [], active_frame_index: 0, hero_url: imgA.url })
      .eq('id', film.id)
      .select('hero_url,frames,active_frame_index')
      .single();
    if (fbErr) throw new Error(fbErr.message);
    const fbFrames = fallback.frames.length ? fallback.frames : [fallback.hero_url];
    const fbActive = fbFrames.length > 0 ? Math.min(Math.max(fallback.active_frame_index ?? 0, 0), fbFrames.length - 1) : 0;
    const fbPass = fbFrames[fbActive] === imgA.url;
    stdout(`  ${fbPass ? '✓' : '✗'} no-frames fallback → hero used as single frame`);
    if (!fbPass) failed++;

    stdout(failed === 0 ? 'RESULT: roundtrip PASS' : `RESULT: roundtrip FAIL (${failed} checks)`);
    process.exitCode = failed === 0 ? 0 : 1;
  } catch (err) {
    stdout(`RESULT: roundtrip ERROR — ${err.message}`);
    process.exitCode = 1;
  } finally {
    // 6) cleanup test film + uploaded objects
    const { error: c1 } = await supabase.from('films').delete().eq('slug', slug);
    if (c1) stdout(`  ! cleanup film failed: ${c1.message}`);
    for (const { path } of uploaded) {
      const { error: c2 } = await supabase.storage.from('film-images').remove([path]);
      if (c2) stdout(`  ! cleanup object failed: ${c2.message}`);
    }
    stdout('  cleanup done');
  }
}

const stage = process.argv[2] || '';
if (stage === 'precheck') await schemaCheck('precheck', false);
else if (stage === 'postcheck') await schemaCheck('postcheck', true);
else if (stage === 'roundtrip') await roundtrip();
else {
  stdout('usage: node scripts/e2e-media.mjs <precheck|postcheck|roundtrip>');
  process.exit(1);
}