import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));

const SQL = [
  '00004_watchlist.sql',
  '00005_watch_history.sql',
  '00006_storage_films.sql',
  '00007_editorial.sql',
  '00008_landing_editorial.sql',
  '00009_articles_bucket.sql',
  '00010_collections_ranked_bucket.sql',
  '00011_collections_admin_sort.sql',
  '00012_hero_note_modes.sql',
  '00013_films_admin_rls.sql',
  '00014_subscriptions_rls.sql',
  '00015_editorial_sections.sql',
  '00016_arthouse_curator_notes.sql',
  '00017_profiles_admin_rls.sql',
];

const PGPASSWORD = encodeURIComponent('REDACTED');
const CONNECTION_STRING = `postgresql://postgres.gddphwfrknwgekdxdvkn:${PGPASSWORD}@aws-0-eu-west-1.pooler.supabase.com:6543/postgres`;

async function main() {
  const client = new pg.Client({ connectionString: CONNECTION_STRING, ssl: { rejectUnauthorized: false } });
  await client.connect();
  console.log('Connected to Supabase DB');

  for (const file of SQL) {
    const path = join(__dirname, '..', 'supabase', 'migrations', file);
    const sql = readFileSync(path, 'utf-8');
    console.log(`Running ${file}...`);
    try {
      await client.query(sql);
      console.log(`  ✓ ${file} applied`);
    } catch (err) {
      console.error(`  ✗ ${file} failed:`, err.message);
    }
  }

  await client.end();
  console.log('Done');
}

main().catch(err => { console.error(err); process.exit(1); });
