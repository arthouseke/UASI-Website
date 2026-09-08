import postgres from 'postgres';

const TMDB_KEY = process.env.TMDB_API_KEY;
if (!TMDB_KEY) throw new Error('TMDB_API_KEY env var is required (set it in .env.local)');
const IMG_BASE = 'https://image.tmdb.org/t/p/w185';

const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com',
  port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
  max: 1, idle_timeout: 30,
});

const delay = ms => new Promise(r => setTimeout(r, ms));

const rows = await sql`SELECT id, name FROM people WHERE photo_url IS NULL ORDER BY id`;
console.log(`Found ${rows.length} people to enrich`);

let enriched = 0, skipped = 0;
for (const person of rows) {
  try {
    const url = `https://api.themoviedb.org/3/search/person?query=${encodeURIComponent(person.name)}&api_key=${TMDB_KEY}`;
    const res = await fetch(url);
    if (!res.ok) { console.warn(`  TMDB error ${res.status} for "${person.name}"`); skipped++; await delay(250); continue; }
    const data = await res.json();
    const match = data.results?.[0];
    if (!match) { skipped++; console.warn(`  No TMDB match for "${person.name}"`); await delay(250); continue; }

    const bio = match.biography || '';
    const photoUrl = match.profile_path ? `${IMG_BASE}${match.profile_path}` : null;

    await sql`
      UPDATE people SET bio = ${bio}, photo_url = ${photoUrl} WHERE id = ${person.id}
    `;
    enriched++;
    if (enriched % 50 === 0) console.log(`  ${enriched} enriched, ${skipped} skipped (${((enriched+skipped)/rows.length*100).toFixed(0)}%)`);
  } catch (e) {
    console.error(`  Error for "${person.name}": ${e.message}`);
    skipped++;
  }
  await delay(250);
}

console.log(`Done: ${enriched} enriched, ${skipped} skipped`);
process.exit(0);
