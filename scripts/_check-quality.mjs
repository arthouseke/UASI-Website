import postgres from 'postgres';
const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 5,
});

// Check films that errored
console.log('=== Batman Begins ===');
const bb = await sql`SELECT id FROM films WHERE title LIKE 'Batman Begins'`;
if (bb.length > 0) {
  const cr = await sql`SELECT COUNT(*)::int FROM film_crew WHERE film_id = ${bb[0].id}`;
  const ca = await sql`SELECT COUNT(*)::int FROM film_cast WHERE film_id = ${bb[0].id}`;
  console.log('Crew:', cr[0].count, 'Cast:', ca[0].count);
}

console.log('=== Cleo from 5 to 7 ===');
const cl = await sql`SELECT id FROM films WHERE title LIKE 'Cleo%'`;
if (cl.length > 0) {
  const cr = await sql`SELECT COUNT(*)::int FROM film_crew WHERE film_id = ${cl[0].id}`;
  const ca = await sql`SELECT COUNT(*)::int FROM film_cast WHERE film_id = ${cl[0].id}`;
  console.log('Crew:', cr[0].count, 'Cast:', ca[0].count);
}

// Check avg crew/cast per film
const stats = await sql`
  SELECT
    (SELECT AVG(c)::int FROM (SELECT COUNT(*) AS c FROM film_crew GROUP BY film_id) sq) AS avg_crew,
    (SELECT AVG(c)::int FROM (SELECT COUNT(*) AS c FROM film_cast GROUP BY film_id) sq) AS avg_cast,
    (SELECT MIN(c) FROM (SELECT COUNT(*) AS c FROM film_crew GROUP BY film_id) sq) AS min_crew,
    (SELECT MIN(c) FROM (SELECT COUNT(*) AS c FROM film_cast GROUP BY film_id) sq) AS min_cast,
    (SELECT MAX(c) FROM (SELECT COUNT(*) AS c FROM film_crew GROUP BY film_id) sq) AS max_crew,
    (SELECT MAX(c) FROM (SELECT COUNT(*) AS c FROM film_cast GROUP BY film_id) sq) AS max_cast
`;
console.log('\n=== Per-film stats ===');
console.log('Avg crew:', stats[0].avg_crew, 'Avg cast:', stats[0].avg_cast);
console.log('Min crew:', stats[0].min_crew, 'Min cast:', stats[0].min_cast);
console.log('Max crew:', stats[0].max_crew, 'Max cast:', stats[0].max_cast);

// Check character names coverage
const withChar = await sql`SELECT COUNT(*)::int AS c FROM film_cast WHERE character_name IS NOT NULL AND character_name != ''`;
const totalCast = await sql`SELECT COUNT(*)::int AS c FROM film_cast`;
console.log('\nCast with character names:', withChar[0].c, '/', totalCast[0].c);

// Check people with photos
const withPhoto = await sql`SELECT COUNT(*)::int AS c FROM people WHERE photo_url IS NOT NULL`;
const totalPeople = await sql`SELECT COUNT(*)::int AS c FROM people`;
console.log('People with photos:', withPhoto[0].c, '/', totalPeople[0].c);

await sql.end();
