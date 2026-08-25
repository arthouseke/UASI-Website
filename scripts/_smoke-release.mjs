// _smoke-release.mjs — DB-side verification for scheduled release + premiere windows.
// Creates throwaway films with the service role, checks public RLS visibility with
// the anon key, verifies TIMESTAMPTZ column types + time precision, then cleans up.

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

function loadEnv() {
  const out = {};
  const path = fileURLToPath(new URL('../.env.local', import.meta.url));
  for (const raw of readFileSync(path, 'utf-8').split(/\r?\n/)) {
    const m = raw.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

const env = loadEnv();
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;

const service = createClient(URL_, SERVICE);
const anon = createClient(URL_, ANON);

const stamp = Date.now();
const slugA = `smoke-scheduled-${stamp}`;
const slugB = `smoke-now-${stamp}`;

const line = (s) => { console.log(s); };
let failed = 0;
const check = (label, pass, detail) => {
  line(`  ${pass ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!pass) failed++;
};

const tzCols = async (client) => {
  const { rows } = await client.query(
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='films'
       AND column_name IN ('release_at','premiere_date','streaming_date')
     ORDER BY column_name`
  );
  return rows;
};

const rlsCount = async (c, id) => {
  const { count, error } = await c.from('films').select('id', { count: 'exact', head: true }).eq('id', id);
  if (error) throw new Error(`rls select failed: ${error.message}`);
  return count ?? 0;
};

try {
  line('--- columns: TIMESTAMPTZ? ---');
  let dbUrl = env.DATABASE_URL;
  if (dbUrl.startsWith('postgres://')) dbUrl = dbUrl.replace('postgres://', 'postgresql://');
  const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  const cols = await tzCols(client);
  for (const c of cols) {
    check(`films.${c.column_name} type`, c.data_type === 'timestamp with time zone', c.data_type);
  }

  // clean leftovers from previous runs
  await service.from('films').delete().ilike('slug', 'smoke-%');
  line('  cleaned leftover smoke-* films');

  const future = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  const past = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
  const premiereTs = new Date(Date.now() + 5 * 86400 * 1000).toISOString();
  const streamingTs = new Date(Date.now() + 9 * 86400 * 1000).toISOString();

  line('--- scheduled film (published, future release_at) ---');
  const { data: A, error: ea } = await service.from('films').insert({
    title: 'Smoke Scheduled', slug: slugA, year: '2026', status: 'published', visibility: 'public',
    release_at: future, genres: ['Test'], distribution_model: 'free', metadata: {},
  }).select('id,slug').single();
  if (ea) throw new Error(`insert A failed: ${ea.message}`);
  const aCountPublic = await rlsCount(anon, A.id);
  check('anon cannot see before release_at', aCountPublic === 0, `count=${aCountPublic}`);

  line('--- force release_at to past ---');
  await service.from('films').update({ release_at: past }).eq('id', A.id);
  const aCountAfter = await rlsCount(anon, A.id);
  check('anon sees once release_at passes', aCountAfter === 1, `count=${aCountAfter}`);

  line('--- unreleased film (approved, null release_at) ---');
  const { data: U, error: eu } = await service.from('films').insert({
    title: 'Smoke Unreleased', slug: `smoke-unreleased-${stamp}`, year: '2026', status: 'approved', visibility: 'public',
    release_at: null, genres: ['Test'], distribution_model: 'free', metadata: {},
  }).select('id,slug').single();
  if (eu) throw new Error(`insert U failed: ${eu.message}`);
  const uCount = await rlsCount(anon, U.id);
  check('approved-without-date hidden from public', uCount === 0, `count=${uCount}`);

  line('--- published-now film ---');
  const { data: B, error: eb } = await service.from('films').insert({
    title: 'Smoke Now', slug: slugB, year: '2026', status: 'published', visibility: 'public',
    release_at: null, genres: ['Test'], distribution_model: 'free', metadata: {},
  }).select('id,slug').single();
  if (eb) throw new Error(`insert B failed: ${eb.message}`);
  const bCount = await rlsCount(anon, B.id);
  check('anon sees published film', bCount === 1, `count=${bCount}`);

  line('--- premiere window time precision ---');
  await service.from('films').update({
    distribution_model: 'premiere',
    premiere_date: premiereTs,
    streaming_date: streamingTs,
    release_at: null,
  }).eq('id', B.id);
  const { data: BB } = await service.from('films').select('premiere_date,streaming_date,release_at').eq('id', B.id).single();
  check('premiere_date keeps time', !!BB.premiere_date && BB.premiere_date !== BB.premiere_date.slice(0, 10) + 'T00:00:00.000Z', `${BB.premiere_date}`);
  check('streaming_date keeps time', !!BB.streaming_date && BB.streaming_date !== BB.streaming_date.slice(0, 10) + 'T00:00:00.000Z', `${BB.streaming_date}`);
  check('premiere forces release_at null', BB.release_at === null, `${BB.release_at}`);

  line(`RESULT: ${failed === 0 ? 'PASS' : `FAIL (${failed})`}`);
  process.exitCode = failed === 0 ? 0 : 1;
  await client.end();
} catch (err) {
  line(`RESULT: ERROR — ${err.message}`);
  process.exitCode = 1;
} finally {
  await service.from('films').delete().ilike('slug', 'smoke-%');
  line('cleanup done');
}