import postgres from 'postgres';
const TMDB_KEY = 'REDACTED';

const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 5,
});

const film = (await sql`SELECT id, title, year FROM films WHERE title='Batman Begins'`)[0];
console.log('Film:', film.id, film.title);

const searchRes = await (await fetch(`https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(film.title)}&year=${film.year}&api_key=${TMDB_KEY}`)).json();
const movie = searchRes.results?.[0];
if (!movie) { console.log('No TMDB match'); process.exit(1); }

const credits = await (await fetch(`https://api.themoviedb.org/3/movie/${movie.id}/credits?api_key=${TMDB_KEY}`)).json();
console.log('TMDB crew:', credits.crew?.length, 'cast:', credits.cast?.length);

const existingCast = new Set((await sql`SELECT person_id FROM film_cast WHERE film_id = ${film.id}`).map(c => c.person_id));
const peopleMap = new Map((await sql`SELECT id, name FROM people`).map(p => [p.name.toLowerCase(), p.id]));

let added = 0;
for (const c of credits.cast || []) {
  if (existingCast.has(c.id)) continue;
  const key = c.name.toLowerCase();
  let pid = peopleMap.get(key);
  if (!pid) {
    const [row] = await sql`INSERT INTO people (name) VALUES (${c.name}) RETURNING id`;
    pid = row.id;
    peopleMap.set(key, pid);
  }
  if (!existingCast.has(pid)) {
    await sql`INSERT INTO film_cast (film_id, person_id, character_name, billing_order) VALUES (${film.id}, ${pid}, ${c.character || null}, ${c.order}) ON CONFLICT DO NOTHING`;
    added++;
    existingCast.add(pid);
  }
}
console.log('Added', added, 'cast members');
const cnt = await sql`SELECT COUNT(*)::int AS c FROM film_cast WHERE film_id = ${film.id}`;
console.log('Total cast:', cnt[0].c);
await sql.end();
