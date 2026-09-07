import { createClient } from '@/lib/supabase/server';

export interface AdminAccess {
  user: { id: string } | null;
  superAdmin: boolean;
  permissions: string[];
}

// Server-side access read for the Admin surface: the account's super_admin flag
// plus its granted permission keys (own rows only, via the cookie-session client).
// "Can reach /admin at all" = superAdmin OR at least one permission.
export async function getAdminAccess(): Promise<AdminAccess> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null, superAdmin: false, permissions: [] };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile } = await (supabase.from('profiles') as any).select('super_admin').eq('id', user.id).single();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: perms } = await (supabase.from('admin_permissions') as any).select('permission_key').eq('user_id', user.id);

  return {
    user: { id: user.id },
    superAdmin: profile?.super_admin === true,
    permissions: (perms || []).map((p: any) => p.permission_key as string),
  };
}
