import postgres from 'postgres';
const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 5,
});

try {
  console.log('Query 1...');
  const r1 = await sql`SELECT COUNT(*)::int AS c FROM films`;
  console.log('Films:', r1[0].c);

  console.log('Query 2...');
  const r2 = await sql`SELECT COUNT(DISTINCT film_id)::int AS c FROM film_crew`;
  console.log('Film crew films:', r2[0].c);

  console.log('Query 3...');
  const r3 = await sql`SELECT COUNT(DISTINCT film_id)::int AS c FROM film_cast`;
  console.log('Film cast films:', r3[0].c);

  console.log('Query 4...');
  const r4 = await sql`SELECT COUNT(*)::int AS c FROM people`;
  console.log('People:', r4[0].c);

  console.log('Query 5...');
  const r5 = await sql`SELECT COUNT(*)::int AS c FROM film_crew`;
  console.log('Crew entries:', r5[0].c);

  console.log('Query 6...');
  const r6 = await sql`SELECT COUNT(*)::int AS c FROM film_cast`;
  console.log('Cast entries:', r6[0].c);
} catch(e) {
  console.error('Error:', e.message);
}
await sql.end();
