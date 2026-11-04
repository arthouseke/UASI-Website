// Throwaway QA teardown: put the Discover editorial rows back the way they were
// before this pass (New Arrivals label, gold on The Continent, no front door).
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const env = {};
for (const raw of readFileSync(fileURLToPath(new URL('../.env.local', import.meta.url)), 'utf-8').split(/\r?\n/)) {
  const m = raw.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

const featured = await supabase.from('editorial_sections').delete().eq('key', 'discover-featured').select('id');
const arrivals = await supabase
  .from('editorial_sections')
  .update({
    title: 'New Arrivals',
    eyebrow: 'New Arrivals',
    meta: { note: 'Recently added to the library.', system: true },
  })
  .eq('key', 'discover-new-arrivals')
  .select('id,title,meta');
const continent = await supabase
  .from('editorial_sections')
  .update({
    meta: {
      note: 'Films from Kenya and across Africa — the reason this platform exists.',
      system: true,
      accent: 'gold',
    },
  })
  .eq('key', 'discover-continent')
  .select('id,title,meta');

console.log(JSON.stringify({ deletedFrontDoor: featured.data, arrivals: arrivals.data, continent: continent.data }, null, 1));
