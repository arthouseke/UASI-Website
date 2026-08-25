import { createClient } from '@supabase/supabase-js';
import { getSecret } from './lib/ingest-core.mjs';

const url = getSecret('NEXT_PUBLIC_SUPABASE_URL');
const anonKey = getSecret('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
const ref = new URL(url).hostname.split('.')[0];

const service = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

const EMAIL = `e2e-watch-${Date.now()}@arthouse.test`;
const PASSWORD = 'E2E-test-pass-123';

// 1. create a confirmed test user via the admin API
const { data: created, error: ce } = await service.auth.admin.createUser({
  email: EMAIL,
  password: PASSWORD,
  email_confirm: true,
});
if (ce) { console.error('createUser failed:', ce.message); process.exit(1); }
const userId = created.user.id;
console.log('created test user', userId, EMAIL);

// 2. sign in with the anon client to obtain a real session
const { data: signIn, error: se } = await anon.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
if (se) { console.error('signIn failed:', se.message); process.exit(1); }
console.log('signed in ok');

// 3. build the SSR session cookie the same way @supabase/ssr does
const sess = {
  access_token: signIn.session.access_token,
  refresh_token: signIn.session.refresh_token,
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
  user: signIn.session.user,
};
const cookieValue = `base64-${Buffer.from(JSON.stringify(sess)).toString('base64url')}`;
const cookieName = `sb-${ref}-auth-token`;

for (const path of ['/watch/593', '/dashboard', '/browse']) {
  const r = await fetch('http://localhost:3000' + path, {
    headers: { cookie: `${cookieName}=${cookieValue}` },
    redirect: 'manual',
  });
  const t = await r.text();
  const hasPlayer = /VideoPlayer|shaka|hls|video/i.test(t);
  console.log(`${path} => ${r.status} len=${t.length} playerMarkup=${hasPlayer}${r.status >= 300 && r.status < 400 ? ` -> ${r.headers.get('location')}` : ''}`);
}

// cleanup: delete the test user
await service.auth.admin.deleteUser(userId);
console.log('deleted test user', userId);