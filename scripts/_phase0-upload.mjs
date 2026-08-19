import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { createClient } from '@supabase/supabase-js';

const env = readFileSync('.env.local', 'utf-8');
function getSecret(name) {
  const m = env.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return m ? m[1].trim() : null;
}

const url = getSecret('NEXT_PUBLIC_SUPABASE_URL');
const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
if (!url || !serviceKey) throw new Error('missing env');

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const dir = 'C:/Users/djnes/AppData/Local/Temp/opencode/clips';
const files = readdirSync(dir).filter((f) => f.endsWith('.mp4')).sort();

for (const f of files) {
  const buf = readFileSync(join(dir, f));
  const path = `player-test/${f}`;
  const { error } = await supabase.storage
    .from('films')
    .upload(path, buf, { contentType: 'video/mp4', upsert: true, cacheControl: '3600' });
  if (error) {
    console.log(`${f}: UPLOAD FAILED ${error.message}`);
    continue;
  }
  const { data } = supabase.storage.from('films').getPublicUrl(path);
  // Range check: should stream via 206 Partial Content
  const res = await fetch(data.publicUrl, { headers: { Range: 'bytes=0-1023' } });
  console.log(
    `${f}: ${buf.length} bytes -> ${res.status} ${res.headers.get('content-type')} accept-ranges=${res.headers.get('accept-ranges')}`
  );
  console.log(`   url=${data.publicUrl}`);
}