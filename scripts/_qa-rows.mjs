import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
const env = {};
for (const raw of readFileSync(fileURLToPath(new URL('../.env.local', import.meta.url)), 'utf-8').split(/\r?\n/)) {
  const m = raw.match(/^([A-Z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
const s = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const { data } = await s.from('editorial_sections').select('id,key,title,eyebrow,meta,film_ids,enabled,sort_order,placement,created_at,updated_at').eq('placement','discover').order('sort_order');
console.log(JSON.stringify(data, null, 1));
