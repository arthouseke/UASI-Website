import postgres from 'postgres';
import { readFileSync } from 'fs';

const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com',
  port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
  max: 1, idle_timeout: 30,
});

const ALL_FILMS = JSON.parse(readFileSync('scripts/_films.json', 'utf8'));
console.log(`Loaded ${ALL_FILMS.length} films`);

function slugify(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

let count = 0;
for (const film of ALL_FILMS) {
  const slug = slugify(film.title);
  const lang = Array.isArray(film.language) ? film.language.join(', ') : (film.language || null);
  try {
    await sql.unsafe(`
      INSERT INTO films (
        title, slug, year, director, screenwriters, genres, language, origin_country,
        tagline, synopsis, runtime, cast_list, studio, movement, festivals, awards,
        mood, themes, craft, availability, rating, resolution, audio,
        poster_url, hero_url, arthouse, film_type, filmmaker_notes, bts,
        status, visibility, creator_id, metadata, original_title, published_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29,
        'published', 'public', null, '{}'::jsonb, $30, NOW()
      )
      ON CONFLICT (slug) DO UPDATE SET
        title = EXCLUDED.title, year = EXCLUDED.year, director = EXCLUDED.director,
        genres = EXCLUDED.genres, synopsis = EXCLUDED.synopsis, poster_url = EXCLUDED.poster_url,
        hero_url = EXCLUDED.hero_url, runtime = EXCLUDED.runtime, cast_list = EXCLUDED.cast_list,
        language = EXCLUDED.language, origin_country = EXCLUDED.origin_country,
        tagline = EXCLUDED.tagline, arthouse = EXCLUDED.arthouse, mood = EXCLUDED.mood,
        themes = EXCLUDED.themes, craft = EXCLUDED.craft, availability = EXCLUDED.availability,
        rating = EXCLUDED.rating, resolution = EXCLUDED.resolution, audio = EXCLUDED.audio,
        film_type = EXCLUDED.film_type, status = 'published', visibility = 'public'
    `, [
      film.title, slug, film.year, film.director || null, film.screenwriters || null,
      film.genres || [], lang, film.originCountry || null, film.tagline || null, film.synopsis || null,
      film.runtime || null, film.cast || [], film.studio || null, film.movement || null,
      film.festivals || [], film.awards || null, film.mood || [], film.themes || [],
      film.craft || [], film.availability || 'free', film.rating || null,
      film.resolution || null, film.audio || null,
      film.portrait || null, film.hero || null, film.arthouse || false,
      film.type || null, film.filmmakerNotes || null, film.bts || [],
      film.originalTitle || null,
    ]);
    count++;
    if (count % 20 === 0) process.stdout.write('.');
  } catch (err) {
    console.error(`\nError seeding "${film.title}": ${err.message.substring(0, 100)}`);
  }
}
console.log(`\nSeeded ${count}/${ALL_FILMS.length} films`);

// Collections
const COLLECTIONS = [
  { n:'French New Wave', s:'french-new-wave', d:'In the late 1950s and 60s, a generation of French filmmakers threw out the rulebook.',
    f:['Breathless','The 400 Blows','Cleo from 5 to 7','Jules & Jim','Last Year at Marienbad','Pierrot le Fou','Alphaville','Hiroshima mon amour','Vivre sa vie','Contempt','Band of Outsiders','The Umbrellas of Cherbourg','Shoot the Piano Player','Day for Night','Le Samourai'] },
  { n:'Italian Neorealism', s:'italian-neorealism', d:'In the rubble of WWII, Italian filmmakers turned their cameras to the streets.',
    f:['Bicycle Thieves','Rome, Open City','Umberto D.','Paisan','Shoeshine','Germany Year Zero','La Strada','The Earth Trembles','Bitter Rice','Journey to Italy'] },
  { n:'Japanese New Wave', s:'japanese-new-wave', d:'Breaking from traditions, a new generation of Japanese directors exploded onto the scene.',
    f:['Woman in the Dunes','The Insect Woman','In the Realm of the Senses','Death by Hanging','Branded to Kill','Tokyo Drifter','Onibaba','Pale Flower','Kwaidan','Youth of the Beast'] },
  { n:'Sci-Fi Visions', s:'sci-fi-visions', d:'Science fiction at its finest.',
    f:['Arrival','Blade Runner 2049','Interstellar','Dune','Stalker','Solaris','Ex Machina','Annihilation','Gattaca','Primer','Children of Men'] },
  { n:'Crime & Punishment', s:'crime-and-punishment', d:'From detectives obsessing over clues to criminals haunted by their actions.',
    f:['Se7en','Memories of Murder','Zodiac','The Machinist','The Killer','Chinatown','Heat','Oldboy','Infernal Affairs','A History of Violence'] },
  { n:'Modern Masterpieces', s:'modern-masterpieces', d:'Films that have redefined what cinema can do.',
    f:['Parasite','Everything Everywhere All at Once','The Lighthouse','Blade Runner 2049','Get Out','Mad Max Fury Road','Birdman','The Grand Budapest Hotel','Whiplash','Moonlight'] },
  { n:'Neon-Noir', s:'neon-noir', d:'Neon-lit underworlds.',
    f:['Blade Runner','Blade Runner 2049','Drive','Taxi Driver','Nightcrawler','Se7en','The Batman'] },
  { n:'One-Room Cinema', s:'one-room-cinema', d:'Masterworks that unfold within the space of a single room.',
    f:['12 Angry Men','The Shining','The Lighthouse','Panic Room','Reservoir Dogs','Room','Cube'] },
  { n:'Debut Masterpieces', s:'debut-masterpieces', d:'Feature debuts that announced iconic filmmakers.',
    f:['Citizen Kane','Reservoir Dogs','Following','Get Out','Lady Bird','The 400 Blows','Aftersun'] },
  { n:'Psychological Horror', s:'psychological-horror', d:'Horror that lives in the mind.',
    f:['The Shining','Black Swan','Se7en','Get Out',"Pan's Labyrinth",'The Lighthouse','Taxi Driver'] },
  { n:'Global Perspectives', s:'global-perspectives', d:'Cinema without borders.',
    f:['Parasite','City of God','Roma','La Haine','Amelie','The 400 Blows',"Pan's Labyrinth"] },
  { n:'Time-Bending Narratives', s:'time-bending-narratives', d:'Stories that twist time.',
    f:['Interstellar','Memento','Inception','Arrival','Pulp Fiction','Eternal Sunshine of the Spotless Mind','Dunkirk'] },
  { n:'The Auteurs', s:'the-auteurs', d:'Filmmakers with singular voices.',
    f:['The Godfather','Pulp Fiction','There Will Be Blood','Eternal Sunshine of the Spotless Mind','Blade Runner 2049','Aftersun','Parasite'] },
  { n:'British Cinema', s:'british-cinema', d:'British filmmaking has a distinct voice.',
    f:['The Departed','The Prestige','The Dark Knight','Inception','Dunkirk','Tenet','Oppenheimer','Trainspotting',"The King's Speech",'Slumdog Millionaire','Children of Men','A Clockwork Orange'] },
  { n:'Silent Era', s:'silent-era', d:'Pure visual storytelling.',
    f:['The Artist','Wall-E','The Lighthouse','There Will Be Blood','Mad Max Fury Road','Metropolis','Battleship Potemkin'] },
  { n:'Genre-Defying Cinema', s:'genre-defying-cinema', d:'Films that refuse to be categorized.',
    f:['Parasite','The Lighthouse','Eternal Sunshine of the Spotless Mind','The Prestige','Everything Everywhere All at Once','Birdman','Memento'] },
  { n:'The New Hollywood', s:'the-new-hollywood', d:"The rebellious 1970s renaissance.", f:["The Godfather","Taxi Driver","One Flew Over the Cuckoo's Nest",'Apocalypse Now','Dog Day Afternoon','Network','American Graffiti'] },
  { n:'Redemption Arc', s:'redemption-arc', d:'Characters seeking redemption.', f:['The Shawshank Redemption','The Dark Knight Rises','Goodfellas','The Departed','Aftersun','Gladiator','The Prestige'] },
  { n:'British Invasion', s:'british-invasion', d:'British filmmaking wave.', f:['The Departed','The Prestige','The Dark Knight','Inception','Dunkirk','Tenet','Oppenheimer'] },
  { n:'The Great Adaptations', s:'the-great-adaptations', d:'Adaptations that transcend their source.', f:['The Godfather','The Shining','No Country for Old Men','Blade Runner','The Prestige','Children of Men','Arrival'] },
  { n:'Dark Knight Saga', s:'dark-knight-saga', d:"Nolan's Batman trilogy.", f:['Batman Begins','The Dark Knight','The Dark Knight Rises'] },
];

for (const col of COLLECTIONS) {
  try {
    await sql.unsafe(`INSERT INTO collections (name, slug, description, is_featured) VALUES ($1, $2, $3, true) ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description`, [col.n, col.s, col.d]);
    let pos = 0;
    for (const title of col.f) {
      const rows = await sql.unsafe(`SELECT id FROM films WHERE title = $1 LIMIT 1`, [title]);
      if (rows.length > 0) {
        await sql.unsafe(`INSERT INTO film_collections (film_id, collection_id, position) VALUES ($1, (SELECT id FROM collections WHERE slug = $2), $3) ON CONFLICT (film_id, collection_id) DO UPDATE SET position = EXCLUDED.position`, [rows[0].id, col.s, pos]);
        pos++;
      }
    }
  } catch (err) {
    console.error(`Collection "${col.n}": ${err.message.substring(0, 100)}`);
  }
}
console.log(`Seeded ${COLLECTIONS.length} collections`);

await sql.end();
