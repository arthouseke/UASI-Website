// Throwaway super-admin for the Discover front-door QA.
// `--clean` removes the user, their audit rows and the front-door row.
import { createClient } from '@supabase/supabase-js';
import { getSecret } from './lib/ingest-core.mjs';

const url = getSecret('NEXT_PUBLIC_SUPABASE_URL');
const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
const service = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

const EMAIL = 'qa.discover.admin@arthouse.local';
const PASSWORD = 'QA-discover-admin-123';

const findUser = async () => {
  const { data } = await service.auth.admin.listUsers({ perPage: 200 });
  return data?.users?.find(u => u.email === EMAIL) || null;
};

if (process.argv.includes('--clean')) {
  const user = await findUser();
  if (user) {
    await service.from('audit_log').delete().eq('actor_id', user.id);
    await service.from('profiles').delete().eq('id', user.id);
    const { error } = await service.auth.admin.deleteUser(user.id);
    console.log(error ? `deleteUser: ${error.message}` : 'admin removed');
  }
  const { error: rowErr } = await service.from('editorial_sections').delete().eq('key', 'discover-featured');
  console.log(rowErr ? `front-door row: ${rowErr.message}` : 'front-door row removed');
  process.exit(0);
}

let user = await findUser();
if (!user) {
  const { data, error } = await service.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: 'Discover QA Admin' },
  });
  if (error) {
    console.error(error.message);
    process.exit(1);
  }
  user = data.user;
}
await service.from('profiles').upsert(
  { id: user.id, display_name: 'Discover QA Admin', role: 'admin', is_admin: true, super_admin: true },
  { onConflict: 'id' },
);

const { data: rows } = await service
  .from('editorial_sections')
  .select('key,placement,sort_order,meta')
  .eq('placement', 'discover')
  .order('sort_order');
console.log('discover rows:', JSON.stringify(rows));
console.log(`\n${EMAIL} / ${PASSWORD}`);
