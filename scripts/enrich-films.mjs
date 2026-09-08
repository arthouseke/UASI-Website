import postgres from 'postgres';

const TMDB_KEY = process.env.TMDB_API_KEY;
if (!TMDB_KEY) throw new Error('TMDB_API_KEY env var is required (set it in .env.local)');

const delay = ms => new Promise(r => setTimeout(r, ms));
const TIMEOUT_MS = 15000;

const JOB_MAP = {
  'Director': 'Director', 'Co-Director': 'Director',
  'Screenplay': 'Screenwriter', 'Writer': 'Screenwriter', 'Story': 'Screenwriter',
  'Director of Photography': 'Cinematography', 'Director of Photography (DOP)': 'Cinematography',
  'Original Music Composer': 'Music', 'Music': 'Music',
  'Editor': 'Editing', 'Film Editor': 'Editing',
  'Production Design': 'Production Design',
  'Art Direction': 'Art Direction',
  'Costume Design': 'Costume Design',
  'Makeup Artist': 'Makeup',
  'Visual Effects': 'Visual Effects',
  'Sound Designer': 'Sound Design',
  'Executive Producer': 'Production', 'Producer': 'Production',
};

function mapJobToRole(job, department) {
  return JOB_MAP[job] || job || department || 'Crew';
}

const knownDepartments = new Set(['Directing', 'Writing', 'Camera', 'Sound', 'Editing', 'Art', 'Costume & Make-Up', 'Production', 'Visual Effects', 'Lighting', 'Crew']);

const allPeople = await postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 5,
})`SELECT id, name FROM people`;

const peopleByName = new Map(allPeople.map(p => [p.name.toLowerCase(), p.id]));

const films = await postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 5,
})`SELECT id, title, year FROM films ORDER BY id`;

console.log(`Found ${films.length} films, ${allPeople.length} people in DB`);

let enriched = 0, skipped = 0, peopleCreated = 0;

for (const film of films) {
  process.stdout.write(`[${enriched + 1}/${films.length}] "${film.title}"... `);
  try {
    // Fresh connection per film to avoid any pooling issues
    const sql = postgres({
      host: 'aws-0-eu-west-1.pooler.supabase.com', port: 6543, database: 'postgres',
      username: 'postgres.gddphwfrknwgekdxdvkn',
      password: process.env.DB_PASSWORD,
      ssl: { rejectUnauthorized: false }, max: 1, idle_timeout: 3,
    });

    const searchUrl = `https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(film.title)}&year=${film.year}&api_key=${TMDB_KEY}`;
    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!searchRes.ok) { console.log(`TMDB search error ${searchRes.status}`); skipped++; await sql.end(); continue; }
    const searchData = await searchRes.json();
    const movie = searchData.results?.[0];
    if (!movie) { console.log(`no TMDB match`); skipped++; await sql.end(); continue; }

    const creditsUrl = `https://api.themoviedb.org/3/movie/${movie.id}/credits?api_key=${TMDB_KEY}`;
    const creditsRes = await fetch(creditsUrl, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!creditsRes.ok) { console.log(`TMDB credits error ${creditsRes.status}`); skipped++; await sql.end(); continue; }
    const credits = await creditsRes.json();

    const existingCrewSet = new Set((await sql`SELECT person_id, role FROM film_crew WHERE film_id = ${film.id}`).map(c => `${c.person_id}:${c.role}`));
    const existingCastSet = new Set((await sql`SELECT person_id FROM film_cast WHERE film_id = ${film.id}`).map(c => c.person_id));

    let crewAdded = 0, castAdded = 0;

    for (const c of credits.crew || []) {
      if (!knownDepartments.has(c.known_for_department)) continue;
      const key = c.name.toLowerCase();
      let pid = peopleByName.get(key);
      if (!pid) {
        try {
          const [row] = await sql`INSERT INTO people (name) VALUES (${c.name}) RETURNING id`;
          pid = row.id;
        } catch {
          const [row] = await sql`SELECT id FROM people WHERE LOWER(name) = ${key} LIMIT 1`;
          if (!row) continue;
          pid = row.id;
        }
        peopleByName.set(key, pid);
        peopleCreated++;
      }
      const role = mapJobToRole(c.job, c.known_for_department);
      if (!existingCrewSet.has(`${pid}:${role}`)) {
        await sql`INSERT INTO film_crew (film_id, person_id, role) VALUES (${film.id}, ${pid}, ${role})`;
        crewAdded++;
      }
    }

    for (const c of credits.cast || []) {
      const key = c.name.toLowerCase();
      let pid = peopleByName.get(key);
      if (!pid) {
        try {
          const [row] = await sql`INSERT INTO people (name) VALUES (${c.name}) RETURNING id`;
          pid = row.id;
        } catch {
          const [row] = await sql`SELECT id FROM people WHERE LOWER(name) = ${key} LIMIT 1`;
          if (!row) continue;
          pid = row.id;
        }
        peopleByName.set(key, pid);
        peopleCreated++;
      }
      if (!existingCastSet.has(pid)) {
        await sql`INSERT INTO film_cast (film_id, person_id, character_name, billing_order) VALUES (${film.id}, ${pid}, ${c.character || null}, ${c.order})`;
        castAdded++;
      }
    }

    enriched++;
    if (crewAdded > 0 || castAdded > 0) {
      console.log(`+${crewAdded} crew, +${castAdded} cast (${peopleCreated} new people)`);
    } else {
      console.log(`no new entries`);
    }
    await sql.end();
  } catch (e) {
    console.log(`ERROR: ${e.message}`);
    skipped++;
  }
  await delay(250);
}

console.log(`\nDone: ${enriched} enriched, ${skipped} skipped (${peopleCreated} new people created)`);
process.exit(0);
