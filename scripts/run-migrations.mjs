import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { getSecret } from './lib/ingest-core.mjs';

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
  '00018_transcode_jobs.sql',
  '00019_media_fields.sql',
  '00020_ingest_stages_distribution.sql',
  '00021_films_source_url.sql',
  '00022_submissions_rls.sql',
  '00023_films_release.sql',
  '00024_premiere_window_timestamps.sql',
  '00025_films_is_debut.sql',
  '00026_pipeline_stages.sql',
  '00027_admin_notifications.sql',
  '00028_admin_notifications_type.sql',
  '00029_claim_resume_statuses.sql',
  '00030_surface_separation.sql',
  '00031_dash_url.sql',
  '00032_job_state_unified.sql',
  '00033_drop_craft.sql',
  '00034_studio_measurement.sql',
  '00035_studio_settings.sql',
  '00036_admin_permissions.sql',
  '00037_audit_log_triggers.sql',
  '00038_column_tampering_guards.sql',
  '00039_rate_limits.sql',
  '00040_editorial_sections_source.sql',
  '00041_people_permission.sql',
  '00042_creator_onboarding.sql',
  '00043_admin_pin.sql',
  '00044_editorial_placement.sql',
  '00045_admin_mfa.sql',
  '00046_stage4_charge.sql',
  '00047_people_profiles.sql',
  '00048_distribution_country_mode.sql',
  '00049_asset_rls_hardening.sql',
  '00050_watch_history_progress.sql',
  '00051_claim_stale_encoding.sql',
];

const CONNECTION_STRING = process.env.DATABASE_URL || getSecret('DATABASE_URL');
if (!CONNECTION_STRING) {
  console.error('Set DATABASE_URL in .env.local (Supabase Dashboard → Database → Connection string, Session pooler)');
  process.exit(1);
}

const CONNECT_RETRIES = 3;
const CONNECT_BACKOFF_MS = 2000;

async function connectWithRetry() {
  let lastErr;
  for (let attempt = 1; attempt <= CONNECT_RETRIES; attempt++) {
    const client = new pg.Client({ connectionString: CONNECTION_STRING, ssl: { rejectUnauthorized: false } });
    try {
      await client.connect();
      return client;
    } catch (err) {
      lastErr = err;
      if (attempt < CONNECT_RETRIES) {
        console.warn(`  connect attempt ${attempt}/${CONNECT_RETRIES} failed (${err.message}), retrying in ${CONNECT_BACKOFF_MS}ms...`);
        await new Promise(resolve => setTimeout(resolve, CONNECT_BACKOFF_MS));
      }
    }
  }
  throw lastErr;
}

async function main() {
  const client = await connectWithRetry();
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
