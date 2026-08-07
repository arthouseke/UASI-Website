import postgres from 'postgres';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sqlPath = resolve(__dirname, '..', 'supabase', 'migrations', '00002_film_metadata.sql');
const migration = readFileSync(sqlPath, 'utf8');

const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com',
  port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
  max: 1, idle_timeout: 10,
});

try {
  await sql.unsafe(migration);
  console.log('Migration 00002 applied successfully');
} catch (err) {
  console.error('Error:', err.message);
}
await sql.end();
