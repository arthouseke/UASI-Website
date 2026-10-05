// Temp repro: does an anon-key authenticated update of genres/mood/themes work?
// Mirrors exactly what the wizard does: browser client (anon key) + user session,
// update({genres,mood,themes}) on a film owned by that user.
import { createClient } from '@supabase/supabase-js';
import { createSupabase, requireEnv } from './lib/ingest-core.mjs';

const URL = requireEnv('NEXT_PUBLIC_SUPABASE_URL');
const ANON = requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const admin = createSupabase();

const email = `wizard-repro-${Date.now()}@arthouse.test`;
const password = 'ReproTest123!';

// 1. Admin-create a confirmed user.
const { data: created, error: cuErr } = await admin.auth.admin.createUser({
  email, password, email_confirm: true,
});
if (cuErr) { console.error('createUser ERR', cuErr.message); process.exit(1); }
const userId = created.user.id;

// 2. Insert a throwaway film owned by that user.
const { data: film, error: fiErr } = await admin.from('films').insert({
  title: 'Wizard Repro', slug: `wizard-repro-${Date.now()}`,
  year: '', synopsis: null, genres: [], mood: [], themes: [], festivals: [],
  availability: 'free', status: 'draft', visibility: 'private', creator_id: userId,
}).select('id').single();
if (fiErr) { console.error('insert ERR', fiErr.message); process.exit(1); }
console.log('created film', film.id, 'for', created.user.email);

// 3. Sign in through the anon client (the wizard's real path).
const anon = createClient(URL, ANON, { auth: { autoRefreshToken: false, persistSession: false } });
const { data: sess, error: signInErr } = await anon.auth.signInWithPassword({ email, password });
if (signInErr) { console.error('signIn ERR', signInErr.message); process.exit(1); }
console.log('signed in as', sess.user?.email);

// 4. Update the array columns exactly as persist() does.
const { error: upErr } = await anon.from('films').update({
  genres: ['Drama', 'Thriller'], mood: ['tense'], themes: ['identity'],
}).eq('id', film.id);
console.log('update error:', upErr ? upErr.message : '(none)');

// 5. Read back as the user.
const { data: back } = await anon.from('films').select('genres,mood,themes,festivals,title').eq('id', film.id).maybeSingle();
console.log('read-back as user:', JSON.stringify(back));

// 6. Tidy up.
await admin.from('films').delete().eq('id', film.id).select();
await admin.auth.admin.deleteUser(userId);
console.log('cleaned up');
