import { readFileSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const env = readFileSync('.env.local', 'utf-8');
function getSecret(name) {
  const m = env.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return m ? m[1].trim() : null;
}

const url = getSecret('NEXT_PUBLIC_SUPABASE_URL');
const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const base = 'https://gddphwfrknwgekdxdvkn.supabase.co/storage/v1/object/public/films/player-test/';
const clips = [
  { name: 'clip1-gradient.mp4', label: 'PLAYER TEST — Gradient Zone', year: '2026', synopsis: 'Phase 0 player-path proof: slow-moving gradient test clip. Synthetic content, delete after verification.' },
  { name: 'clip2-motion.mp4', label: 'PLAYER TEST — Motion Zone', year: '2026', synopsis: 'Phase 0 player-path proof: high-motion test pattern clip. Synthetic content, delete after verification.' },
  { name: 'clip3-dark.mp4', label: 'PLAYER TEST — Dark Zone', year: '2026', synopsis: 'Phase 0 player-path proof: low-light/dark gradient test clip. Synthetic content, delete after verification.' },
];

for (const c of clips) {
  const slug = `player-test-${c.name.replace('.mp4', '').replace(/\./g, '-')}`;
  const { data, error } = await supabase
    .from('films')
    .insert({
      title: c.label,
      slug,
      year: c.year,
      genres: ['Test'],
      synopsis: c.synopsis,
      language: 'English',
      origin_country: '—',
      arthouse: false,
      status: 'published',
      visibility: 'public',
      views: 0,
      earnings: 0,
      metadata: {},
      video_url: `${base}${c.name}`,
    })
    .select('id')
    .single();
  if (error) {
    console.log(`${c.name}: INSERT FAILED ${error.message}`);
  } else {
    console.log(`${c.label.split('—')[0].trim()} -> id=${data.id}  watch=/watch/${data.id}  film=/film/${data.id}`);
  }
}