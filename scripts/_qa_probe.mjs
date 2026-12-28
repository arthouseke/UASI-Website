import { readFileSync } from 'node:fs';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey: key, Authorization: `Bearer ${key}` };

async function get(path) {
  const r = await fetch(`${url}/rest/v1/${path}`, { headers });
  const t = await r.text();
  return { status: r.status, body: t.slice(0, 4000) };
}

console.log('has video', await get('films?select=id,title,status,visibility,video_url,movie_file_url,metadata&or=(video_url.not.is.null,movie_file_url.not.is.null)&limit=10'));
console.log('jobs', await get('transcode_jobs?select=id,film_id,status&order=id.desc&limit=10'));
