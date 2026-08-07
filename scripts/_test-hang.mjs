import postgres from 'postgres';
const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 10,
});

try {
  const films = await sql`SELECT id, title FROM films ORDER BY id LIMIT 5`;
  console.log('Films:', films);

  const people = await sql`SELECT COUNT(*) AS c FROM people`;
  console.log('People count:', people[0].c);

  // Test a simple query
  const result = await sql`SELECT 1 AS test`;
  console.log('Simple query:', result);

  // Test film_crew query
  const cr = await sql`SELECT person_id, role FROM film_crew WHERE film_id = 1`;
  console.log('Film 1 crew:', cr.length);

  const cr2 = await sql`SELECT person_id, role FROM film_crew WHERE film_id = 2`;
  console.log('Film 2 crew:', cr2.length);

  console.log('All good');
} catch(e) {
  console.error('Error:', e.message);
}
await sql.end();
