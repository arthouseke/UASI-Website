// _watch-release.mjs — show the 15 most recently-updated films with their
// release/premiere/streaming fields so smoke-test changes are easy to verify.
import pg from 'pg';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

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
let dbUrl = env.DATABASE_URL;
if (dbUrl.startsWith('postgres://')) dbUrl = dbUrl.replace('postgres://', 'postgresql://');
const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
await client.connect();
const { rows } = await client.query(
  `select id, title, status, visibility,
          to_char(release_at, 'YYYY-MM-DD HH24:MI TZ')  as release_at,
          to_char(premiere_date, 'YYYY-MM-DD HH24:MI TZ') as premiere_date,
          to_char(streaming_date, 'YYYY-MM-DD HH24:MI TZ') as streaming_date,
          distribution_model, published_at
   from films
   order by updated_at desc
   limit 15`
);
console.table(rows);
await client.end();