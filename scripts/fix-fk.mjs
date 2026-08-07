import postgres from 'postgres';
const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn', password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 10,
});
try {
  await sql.unsafe('ALTER TABLE films ALTER COLUMN creator_id DROP NOT NULL');
  console.log('creator_id is now nullable');
} catch(e) { console.log('Error:', e.message); }
await sql.end();
