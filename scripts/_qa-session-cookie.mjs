// Prints an @supabase/ssr session cookie for a given email/password so the QA
// browser can adopt a throwaway account without the login form (the proxy
// bounces authenticated users away from /login).
import { createClient } from '@supabase/supabase-js';
import { getSecret } from './lib/ingest-core.mjs';

const url = getSecret('NEXT_PUBLIC_SUPABASE_URL');
const anonKey = getSecret('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const ref = new URL(url).hostname.split('.')[0];
const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

const [email, password] = process.argv.slice(2);
const { data, error } = await anon.auth.signInWithPassword({ email, password });
if (error) {
  console.error(error.message);
  process.exit(1);
}
const sess = {
  access_token: data.session.access_token,
  refresh_token: data.session.refresh_token,
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
  user: data.session.user,
};
const value = `base64-${Buffer.from(JSON.stringify(sess)).toString('base64url')}`;
console.log(JSON.stringify({ name: `sb-${ref}-auth-token`, value, length: value.length }));
