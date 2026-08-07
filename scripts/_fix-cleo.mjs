import postgres from 'postgres';
const TMDB_KEY = 'REDACTED';

const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 5,
});

const film = (await sql`SELECT id, title, year FROM films WHERE title='Cleo from 5 to 7'`)[0];
console.log('Film:', film.id, film.title);

const searchRes = await (await fetch(`https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(film.title)}&year=${film.year}&api_key=${TMDB_KEY}`)).json();
const movie = searchRes.results?.[0];
if (!movie) { console.log('No TMDB match'); process.exit(1); }

const credits = await (await fetch(`https://api.themoviedb.org/3/movie/${movie.id}/credits?api_key=${TMDB_KEY}`)).json();
console.log('TMDB crew:', credits.crew?.length, 'cast:', credits.cast?.length);

// Check existing
const [ec, eca] = await Promise.all([
  sql`SELECT person_id, role FROM film_crew WHERE film_id = ${film.id}`,
  sql`SELECT person_id FROM film_cast WHERE film_id = ${film.id}`,
]);
console.log('Existing crew:', ec.length, 'cast:', eca.length);

const existingCrewSet = new Set(ec.map(c => `${c.person_id}:${c.role}`));
const existingCastSet = new Set(eca.map(c => c.person_id));
const peopleMap = new Map((await sql`SELECT id, name FROM people`).map(p => [p.name.toLowerCase(), p.id]));

const JOB_MAP = {
  'Director': 'Director', 'Co-Director': 'Director',
  'Screenplay': 'Screenwriter', 'Writer': 'Screenwriter', 'Story': 'Screenwriter',
  'Director of Photography': 'Cinematography',
  'Original Music Composer': 'Music', 'Music': 'Music',
  'Editor': 'Editing', 'Film Editor': 'Editing',
  'Production Design': 'Production Design',
  'Art Direction': 'Art Direction',
  'Costume Design': 'Costume Design',
};
const knownDepts = new Set(['Directing', 'Writing', 'Camera', 'Sound', 'Editing', 'Art', 'Costume & Make-Up', 'Production']);

function mapJob(job, dept) { return JOB_MAP[job] || job || dept || 'Crew'; }

let crewAdd = 0, castAdd = 0;
for (const c of credits.crew || []) {
  if (!knownDepts.has(c.known_for_department)) continue;
  const key = c.name.toLowerCase();
  let pid = peopleMap.get(key);
  if (!pid) { const [r] = await sql`INSERT INTO people (name) VALUES (${c.name}) RETURNING id`; pid = r.id; peopleMap.set(key, pid); }
  const role = mapJob(c.job, c.known_for_department);
  if (!existingCrewSet.has(`${pid}:${role}`)) {
    await sql`INSERT INTO film_crew (film_id, person_id, role) VALUES (${film.id}, ${pid}, ${role}) ON CONFLICT DO NOTHING`;
    crewAdd++;
  }
}
for (const c of credits.cast || []) {
  const key = c.name.toLowerCase();
  let pid = peopleMap.get(key);
  if (!pid) { const [r] = await sql`INSERT INTO people (name) VALUES (${c.name}) RETURNING id`; pid = r.id; peopleMap.set(key, pid); }
  if (!existingCastSet.has(pid)) {
    await sql`INSERT INTO film_cast (film_id, person_id, character_name, billing_order) VALUES (${film.id}, ${pid}, ${c.character || null}, ${c.order}) ON CONFLICT DO NOTHING`;
    castAdd++;
  }
}
console.log('Added:', crewAdd, 'crew,', castAdd, 'cast');
await sql.end();
