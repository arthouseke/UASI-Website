// Throwaway QA fixture: one non-published film, so the Discover front-door
// picker can be exercised against a film the public page will not render.
// Usage: node scripts/_qa-drafts.mjs create | list | destroy
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const env = {};
for (const raw of readFileSync(fileURLToPath(new URL('../.env.local', import.meta.url)), 'utf-8').split(/\r?\n/)) {
  const m = raw.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const SLUG = 'qa-draft-front-door';
const cmd = process.argv[2] || 'list';

if (cmd === 'create') {
  const { data: existing } = await supabase.from('films').select('id,title,status').eq('slug', SLUG);
  if (existing?.length) {
    console.log(JSON.stringify({ reused: existing }, null, 1));
    process.exit(0);
  }
  const { data, error } = await supabase
    .from('films')
    .insert({
      title: 'QA Draft Pick',
      slug: SLUG,
      status: 'draft',
      year: 2026,
      synopsis: 'A draft film that must never appear on the public Discover page.',
    })
    .select('id,title,status')
    .single();
  console.log(JSON.stringify(error ? { error: error.message } : { created: data }, null, 1));
}

if (cmd === 'list') {
  const { data } = await supabase.from('films').select('id,title,slug,status,release_at').eq('slug', SLUG);
  console.log(JSON.stringify(data, null, 1));
}

if (cmd === 'destroy') {
  const { data, error } = await supabase.from('films').delete().eq('slug', SLUG).select('id');
  console.log(JSON.stringify(error ? { error: error.message } : { deleted: data }, null, 1));
}
