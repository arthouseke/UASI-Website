import postgres from 'postgres';
import { ALL_FILMS } from '../src/lib/allFilms';
import type { Film } from '../src/lib/allFilms';

const sql = postgres({
  host: 'aws-0-eu-west-1.pooler.supabase.com',
  port: 6543, database: 'postgres',
  username: 'postgres.gddphwfrknwgekdxdvkn',
  password: process.env.DB_PASSWORD!,
  ssl: { rejectUnauthorized: false },
  max: 1, idle_timeout: 30,
});

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function seedFilms() {
  console.log(`Seeding ${ALL_FILMS.length} films...`);
  let count = 0;
  for (const film of ALL_FILMS) {
    const slug = slugify(film.title);
    try {
      await sql\`
        INSERT INTO films (
          title, slug, year, director, screenwriters, genres, language, origin_country,
          tagline, synopsis, runtime, cast_list, studio, movement, festivals, awards,
          mood, themes, craft, availability, rating, resolution, audio,
          poster_url, hero_url, arthouse, film_type, filmmaker_notes, bts,
          status, visibility, creator_id, metadata, original_title, published_at
        ) VALUES (
          \${film.title}, \${slug}, \${film.year}, \${film.director || null}, \${film.screenwriters || null},
          \${film.genres || []}, \${Array.isArray(film.language) ? film.language.join(', ') : film.language || null},
          \${film.originCountry || null}, \${film.tagline || null}, \${film.synopsis || null},
          \${film.runtime || null}, \${film.cast || []}, \${film.studio || null}, \${film.movement || null},
          \${film.festivals || []}, \${film.awards || null}, \${film.mood || []}, \${film.themes || []},
          \${film.craft || []}, \${film.availability || 'free'}, \${film.rating || null},
          \${film.resolution || null}, \${film.audio || null},
          \${film.portrait || null}, \${film.hero || null}, \${film.arthouse || false},
          \${film.type || null}, \${film.filmmakerNotes || null}, \${film.bts || []},
          'published', 'public', 'abe1cb96-cbd8-4c7b-8fb3-700fd1ac7657',
          '{}'::jsonb, \${film.originalTitle || null}, NOW()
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
      \`;
      count++;
      if (count % 20 === 0) process.stdout.write('.');
    } catch (err: any) {
      console.error(\`\nError seeding "\${film.title}": \${err.message.substring(0, 100)}\`);
    }
  }
  console.log(\`\nDone! ${count} films seeded.\`);
}

// Collections from browse, film detail, watchlist, dashboard pages
const COLLECTIONS_DATA: { name: string; slug: string; description: string; films: string[] }[] = [
  { name: 'French New Wave', slug: 'french-new-wave', description: 'In the late 1950s and 60s, a generation of French filmmakers threw out the rulebook.',
    films: ['Breathless', 'The 400 Blows', 'Cleo from 5 to 7', 'Jules & Jim', 'Last Year at Marienbad', 'Pierrot le Fou', 'Alphaville', 'Hiroshima mon amour', 'Vivre sa vie', 'Contempt', 'Band of Outsiders', 'The Umbrellas of Cherbourg', 'Shoot the Piano Player', 'Day for Night', 'Le Samouraï'] },
  { name: 'Italian Neorealism', slug: 'italian-neorealism', description: 'In the rubble of WWII, Italian filmmakers turned their cameras to the streets.',
    films: ['Bicycle Thieves', 'Rome, Open City', 'Umberto D.', 'Paisan', 'Shoeshine', 'Germany Year Zero', 'La Strada', 'The Earth Trembles', 'Bitter Rice', 'Journey to Italy'] },
  { name: 'Japanese New Wave', slug: 'japanese-new-wave', description: 'Breaking from traditions, a new generation of Japanese directors exploded onto the scene in the 1960s.',
    films: ['Woman in the Dunes', 'The Insect Woman', 'In the Realm of the Senses', 'Death by Hanging', 'Branded to Kill', 'Tokyo Drifter', 'Onibaba', 'Pale Flower', 'Kwaidan', 'Youth of the Beast'] },
  { name: 'Sci-Fi Visions', slug: 'sci-fi-visions', description: 'Science fiction at its finest — about what it means to be human when the world transforms.',
    films: ['Arrival', 'Blade Runner 2049', 'Interstellar', 'Dune', 'Stalker', 'Solaris', 'Ex Machina', 'Annihilation', 'Gattaca', 'Primer', 'Children of Men'] },
  { name: 'Crime & Punishment', slug: 'crime-and-punishment', description: 'From detectives obsessing over clues to criminals haunted by their actions.',
    films: ['Se7en', 'Memories of Murder', 'Zodiac', 'The Machinist', 'The Killer', 'Chinatown', 'Heat', 'Oldboy', 'Infernal Affairs', 'A History of Violence'] },
  { name: 'Modern Masterpieces', slug: 'modern-masterpieces', description: 'Films that have redefined what cinema can do in the 21st century.',
    films: ['Parasite', 'Everything Everywhere All at Once', 'The Lighthouse', 'Blade Runner 2049', 'Get Out', 'Mad Max Fury Road', 'Birdman', 'The Grand Budapest Hotel', 'Whiplash', 'Moonlight'] },
  { name: 'British Cinema', slug: 'british-cinema', description: 'British filmmaking has a distinct voice — sharp, witty, and unafraid.',
    films: ['The Departed', 'The Prestige', 'The Dark Knight', 'Inception', 'Dunkirk', 'Tenet', 'Oppenheimer', 'Trainspotting', "The King's Speech", 'Slumdog Millionaire', 'Children of Men', 'A Clockwork Orange'] },
  { name: 'Silent Era', slug: 'silent-era', description: 'Pure visual storytelling at its most powerful.',
    films: ['The Artist', 'Wall-E', 'The Lighthouse', 'There Will Be Blood', 'Mad Max Fury Road', 'Metropolis', 'Battleship Potemkin'] },
  { name: 'Neon-Noir', slug: 'neon-noir', description: 'Neon-lit underworlds — cyberpunk, noir, and the shadows between.',
    films: ['Blade Runner', 'Blade Runner 2049', 'Drive', 'Taxi Driver', 'Nightcrawler', 'Se7en', 'The Batman'] },
  { name: 'One-Room Cinema', slug: 'one-room-cinema', description: 'Masterworks that unfold within the space of a single room.',
    films: ['12 Angry Men', 'The Shining', 'The Lighthouse', 'Panic Room', 'Reservoir Dogs', 'Room', 'Cube'] },
  { name: 'Debut Masterpieces', slug: 'debut-masterpieces', description: 'Feature debuts that announced iconic filmmakers with staggering authority.',
    films: ['Citizen Kane', 'Reservoir Dogs', 'Following', 'Get Out', 'Lady Bird', 'The 400 Blows', 'Aftersun'] },
  { name: 'Psychological Horror', slug: 'psychological-horror', description: 'Horror that lives in the mind — dread, paranoia, and psychological collapse.',
    films: ['The Shining', 'Black Swan', 'Se7en', 'Get Out', "Pan's Labyrinth", 'The Lighthouse', 'Taxi Driver'] },
  { name: 'Global Perspectives', slug: 'global-perspectives', description: 'Essential cinema from beyond Hollywood — across continents and cultures.',
    films: ['Parasite', 'City of God', 'Roma', 'La Haine', 'Amélie', 'The 400 Blows', "Pan's Labyrinth"] },
  { name: 'Time-Bending Narratives', slug: 'time-bending-narratives', description: 'Stories that twist time into a narrative device.',
    films: ['Interstellar', 'Memento', 'Inception', 'Arrival', 'Pulp Fiction', 'Eternal Sunshine of the Spotless Mind', 'Dunkirk'] },
  { name: 'The Auteurs', slug: 'the-auteurs', description: 'Filmmakers with singular, unmistakable voices.',
    films: ['The Godfather', 'Pulp Fiction', 'There Will Be Blood', 'Eternal Sunshine of the Spotless Mind', 'Blade Runner 2049', 'Aftersun', 'Parasite'] },
  // Dashboard-specific collections
  { name: 'Genre-Defying Cinema', slug: 'genre-defying-cinema', description: 'Films that refuse to be categorized — defying genre at every turn.',
    films: ['Parasite', 'The Lighthouse', 'Eternal Sunshine of the Spotless Mind', 'The Prestige', 'Everything Everywhere All at Once', 'Birdman', 'Memento'] },
  { name: 'The New Hollywood', slug: 'the-new-hollywood', description: "The rebellious 1970s renaissance that redefined American cinema.",
    films: ["The Godfather", "Taxi Driver", "One Flew Over the Cuckoo's Nest", 'Apocalypse Now', 'Dog Day Afternoon', 'Network', 'American Graffiti'] },
  { name: 'Redemption Arc', slug: 'redemption-arc', description: 'Characters seeking, finding, or failing at redemption.',
    films: ['The Shawshank Redemption', 'The Dark Knight Rises', 'Goodfellas', 'The Departed', 'Aftersun', 'Gladiator', 'The Prestige'] },
  { name: 'British Invasion', slug: 'british-invasion', description: 'The extraordinary wave of British filmmaking talent.',
    films: ['The Departed', 'The Prestige', 'The Dark Knight', 'Inception', 'Dunkirk', 'Tenet', 'Oppenheimer'] },
  { name: 'The Great Adaptations', slug: 'the-great-adaptations', description: 'Literary and graphic novel adaptations that transcend their source material.',
    films: ['The Godfather', 'The Shining', 'No Country for Old Men', 'Blade Runner', 'The Prestige', 'Children of Men', 'Arrival'] },
  { name: 'Silent Cinema Lives', slug: 'silent-cinema-lives', description: 'Modern films that embrace the visual storytelling language of the silent era.',
    films: ['The Artist', 'Wall-E', 'The Lighthouse', 'There Will Be Blood', 'Mad Max Fury Road'] },
  { name: 'Dark Knight Saga', slug: 'dark-knight-saga', description: "Christopher Nolan's complete Batman trilogy.",
    films: ['Batman Begins', 'The Dark Knight', 'The Dark Knight Rises'] },
];

async function seedCollections() {
  console.log(`Seeding ${COLLECTIONS_DATA.length} collections...`);
  for (const col of COLLECTIONS_DATA) {
    try {
      await sql\`
        INSERT INTO collections (name, slug, description, is_featured)
        VALUES (\${col.name}, \${col.slug}, \${col.description}, true)
        ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description
      \`;
      // Get film IDs for titles
      for (const title of col.films) {
        const [film] = await sql\`SELECT id FROM films WHERE title = \${title} LIMIT 1\`;
        if (film) {
          await sql\`
            INSERT INTO film_collections (film_id, collection_id)
            VALUES (\${film.id}, (SELECT id FROM collections WHERE slug = \${col.slug}))
            ON CONFLICT (film_id, collection_id) DO NOTHING
          \`;
        }
      }
    } catch (err: any) {
      console.error(\`Error seeding collection "\${col.name}": \${err.message.substring(0, 100)}\`);
    }
  }
  console.log('Collections seeded!');
}

try {
  await seedFilms();
  await seedCollections();
} catch (err: any) {
  console.error('Fatal:', err.message);
}
await sql.end();
