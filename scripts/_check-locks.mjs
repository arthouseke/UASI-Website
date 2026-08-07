import postgres from 'postgres';
const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 10,
});

try {
  const locks = await sql`
    SELECT pid, state, query, wait_event, query_start
    FROM pg_stat_activity
    WHERE state IS NOT NULL AND state != 'idle' AND pid != pg_backend_pid()
  `;
  console.log('Active queries:', JSON.stringify(locks, null, 2));
} catch(e) {
  console.error('Error:', e.message);
}
await sql.end();
