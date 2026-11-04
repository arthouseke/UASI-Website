// _qa-discover.mjs — throwaway super-admin for the Discover editor QA pass.
//   node scripts/_qa-discover.mjs create
//   node scripts/_qa-discover.mjs destroy
// Creates/removes one auth user and flips the profile flags. Nothing else.

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

function loadEnv() {
  const out = {};
  const path = fileURLToPath(new URL('../.env.local', import.meta.url));
  for (const raw of readFileSync(path, 'utf-8').split(/\r?\n/)) {
    const m = raw.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

const env = loadEnv();
const service = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const EMAIL = 'qa.discover27@arthouse.local';
const PASSWORD = 'QaDiscover27!pass';

const mode = process.argv[2] || 'create';

async function findUser() {
  let page = 1;
  for (;;) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find(u => (u.email || '').toLowerCase() === EMAIL);
    if (hit) return hit;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

if (mode === 'create') {
  let user = await findUser();
  if (!user) {
    const { data, error } = await service.auth.admin.createUser({
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { display_name: 'QA Discover' },
    });
    if (error) throw error;
    user = data.user;
  }
  const { error: profileError } = await service
    .from('profiles')
    .update({ display_name: 'QA Discover', super_admin: true, is_admin: true, role: 'admin' })
    .eq('id', user.id);
  if (profileError) throw profileError;
  console.log(JSON.stringify({ email: EMAIL, password: PASSWORD, id: user.id }, null, 2));
} else if (mode === 'destroy') {
  const user = await findUser();
  if (!user) {
    console.log('no user');
  } else {
    await service.from('admin_permissions').delete().eq('user_id', user.id);
    await service.from('audit_log').delete().eq('actor_id', user.id);
    const { error } = await service.auth.admin.deleteUser(user.id);
    if (error) throw error;
    console.log('deleted', user.id);
  }
} else {
  console.log('usage: node scripts/_qa-discover.mjs create|destroy');
}
