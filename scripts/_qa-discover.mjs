// Throwaway Discover QA fixture. Creates a confirmed viewer + a little watch
// history so the personal door renders, then prints the credentials.
// Delete with the paired cleanup block at the bottom (`--clean`).
import { createClient } from '@supabase/supabase-js';
import { getSecret } from './lib/ingest-core.mjs';

const url = getSecret('NEXT_PUBLIC_SUPABASE_URL');
const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
const service = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

const EMAIL = 'qa.discover@arthouse.local';
const PASSWORD = 'QA-discover-pass-123';

if (process.argv.includes('--clean')) {
  const { data: list } = await service.auth.admin.listUsers({ perPage: 200 });
  const user = list?.users?.find(u => u.email === EMAIL);
  if (user) {
    await service.from('watch_history').delete().eq('user_id', user.id);
    await service.from('watchlist').delete().eq('user_id', user.id);
    const { error } = await service.auth.admin.deleteUser(user.id);
    console.log(error ? `cleanup error: ${error.message}` : `removed ${EMAIL}`);
  } else {
    console.log('no fixture user');
  }
  process.exit(0);
}

let userId = null;
const { data: existing } = await service.auth.admin.listUsers({ perPage: 200 });
const found = existing?.users?.find(u => u.email === EMAIL);
if (found) {
  userId = found.id;
  console.log('reusing user', userId);
} else {
  const { data: created, error } = await service.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: 'Discover QA' },
  });
  if (error) {
    console.error('createUser failed:', error.message);
    process.exit(1);
  }
  userId = created.user.id;
  console.log('created user', userId);
}

// Three films with real progress, so recommendFromTaste has seeds to work with.
const { data: films } = await service
  .from('films')
  .select('id,title,status,visibility')
  .eq('status', 'published')
  .order('id', { ascending: false })
  .limit(3);
console.log('seed films:', films?.map(f => `${f.id} ${f.title}`).join(' | '));

for (const [i, f] of (films || []).entries()) {
  const { error } = await service.from('watch_history').upsert(
    {
      user_id: userId,
      film_id: f.id,
      progress: 40 + i * 25,
      position_seconds: 600 + i * 300,
      watched_at: new Date(Date.now() - i * 3600_000).toISOString(),
    },
    { onConflict: 'user_id,film_id' },
  );
  if (error) console.error('history error:', error.message);
}

console.log(`\n${EMAIL} / ${PASSWORD}`);
