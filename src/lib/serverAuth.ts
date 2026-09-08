// Server-side actor resolution for service-role route handlers that receive a
// Bearer token (they can't use the cookie-session `has_admin_permission` RPC,
// because auth.uid() is NULL under the service role). Reads the account's
// super_admin flag + granted permission keys directly.

export interface ServerActor {
  userId: string;
  superAdmin: boolean;
  permissions: string[];
}

export async function getServerActor(supabase: any, userId: string): Promise<ServerActor> {
  const [{ data: profile }, { data: perms }] = await Promise.all([
    (supabase.from('profiles') as any).select('super_admin').eq('id', userId).maybeSingle(),
    (supabase.from('admin_permissions') as any).select('permission_key').eq('user_id', userId),
  ]);
  return {
    userId,
    superAdmin: profile?.super_admin === true,
    permissions: (perms || []).map((p: any) => p.permission_key as string),
  };
}

export function actorCan(actor: ServerActor, key: string): boolean {
  return actor.superAdmin || actor.permissions.includes(key);
}
