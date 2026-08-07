import postgres from 'postgres';
const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 10,
});

try {
  // Try direct value
  console.log('Test 1: film_id = 288');
  const r1 = await sql`SELECT COUNT(*) AS c FROM film_crew WHERE film_id = 288`;
  console.log('Result 1:', r1[0].c);

  console.log('Test 2: film_id = 287');
  const r2 = await sql`SELECT COUNT(*) AS c FROM film_crew WHERE film_id = 287`;
  console.log('Result 2:', r2[0].c);

  console.log('Test 3: all rows count');
  const r3 = await sql`SELECT COUNT(*) AS c FROM film_crew`;
  console.log('Result 3:', r3[0].c);

  // Try parameterized
  const val = 288;
  console.log('Test 4: parameterized with', val);
  const r4 = await sql`SELECT COUNT(*) AS c FROM film_crew WHERE film_id = ${val}`;
  console.log('Result 4:', r4[0].c);
} catch(e) {
  console.error('Error:', e.message, e.stack);
}
await sql.end();
