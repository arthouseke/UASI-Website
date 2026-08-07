import { writeFileSync } from 'fs';
import { ALL_FILMS } from '../src/lib/allFilms';
writeFileSync('scripts/_films.json', JSON.stringify(ALL_FILMS), 'utf8');
console.log(`Extracted ${ALL_FILMS.length} films`);
