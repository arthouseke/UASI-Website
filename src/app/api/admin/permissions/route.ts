import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { PERMISSION_KEYS } from '@/lib/adminPermissions';
import { requireAal2 } from '@/lib/adminMfa';

// Grant/revoke permissions + list the admin team. super_admin only. Reads identify
// the caller via the cookie session (anon client); writes use the service role so
// grants are audited and never an anon-key RLS write (permissions spec §6).

async function requireSuperAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null, admin: null };
  const { data: isSuper } = await supabase.rpc('is_super_admin');
  if (!isSuper) return { user: null, admin: null };
  return { user, admin: createServiceClient() };
}

export async function GET(request: Request) {
  const { user, admin } = await requireSuperAdmin();
  if (!user || !admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();

  const { data: perms } = await (admin.from('admin_permissions') as any).select('user_id, permission_key');
  const byUser = new Map<string, string[]>();
  for (const row of perms || []) {
    const list = byUser.get(row.user_id) || [];
    list.push(row.permission_key);
    byUser.set(row.user_id, list);
  }

  const { data: supers } = await (admin.from('profiles') as any)
    .select('id, display_name, super_admin')
    .eq('super_admin', true);

  let holders: any[] = [];
  const ids = [...byUser.keys()];
  if (ids.length) {
    const { data } = await (admin.from('profiles') as any)
      .select('id, display_name, super_admin')
      .in('id', ids);
    holders = data || [];
  }

  const merged = new Map<string, any>();
  for (const p of [...(supers || []), ...holders]) merged.set(p.id, p);

  const emailById = new Map<string, string>();
  let allUsers: any[] = [];
  try {
    const { data: usersData } = await admin.auth.admin.listUsers({ perPage: 1000 });
    allUsers = (usersData as any)?.users || [];
    for (const u of allUsers) emailById.set(u.id, u.email || '');
  } catch {
    // best-effort email enrichment only
  }

  const members = [...merged.values()].map((p) => ({
    id: p.id,
    display_name: p.display_name,
    email: emailById.get(p.id) || '',
    super_admin: p.super_admin === true,
    permissions: byUser.get(p.id) || [],
  }));

  // Add-member search: match auth users by email or metadata display name, excluding
  // anyone already on the team (super_admin or holding at least one permission).
  let results: any[] | undefined;
  if (q.length >= 2) {
    const teamIds = new Set(merged.keys());
    results = allUsers
      .filter((u) => {
        const email = (u.email || '').toLowerCase();
        const dn = ((u.user_metadata?.display_name as string) || '').toLowerCase();
        return email.includes(q) || dn.includes(q);
      })
      .filter((u) => !teamIds.has(u.id))
      .slice(0, 20)
      .map((u) => ({
        id: u.id,
        display_name: (u.user_metadata?.display_name as string) || '',
        email: u.email || '',
        super_admin: false,
      }));
  }

  return NextResponse.json({ members, keys: PERMISSION_KEYS, results });
}

export async function POST(request: Request) {
  const { user, admin } = await requireSuperAdmin();
  if (!user || !admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const mfaGate = await requireAal2(request, user.id);
  if (mfaGate) return mfaGate;

  const body = await request.json().catch(() => ({}));
  const action = body.action;
  const userId = body.userId;
  const permissionKey = body.permissionKey;

  if (typeof userId !== 'string' || !userId) {
    return NextResponse.json({ error: 'userId required' }, { status: 400 });
  }

  if (action === 'set_super_admin') {
    const value = body.value === true;
    await (admin.from('profiles') as any).update({ super_admin: value }).eq('id', userId);
    await (admin.from('audit_log') as any).insert({
      actor_id: user.id,
      action: value ? 'grant_super_admin' : 'revoke_super_admin',
      entity: 'profile',
      entity_id: userId,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === 'grant' || action === 'revoke') {
    if (typeof permissionKey !== 'string' || !PERMISSION_KEYS.includes(permissionKey)) {
      return NextResponse.json({ error: 'Invalid permission key' }, { status: 400 });
    }
    if (action === 'grant') {
      await (admin.from('admin_permissions') as any).upsert(
        { user_id: userId, permission_key: permissionKey, granted_by: user.id },
        { onConflict: 'user_id,permission_key' }
      );
    } else {
      await (admin.from('admin_permissions') as any)
        .delete()
        .eq('user_id', userId)
        .eq('permission_key', permissionKey);
    }
    await (admin.from('audit_log') as any).insert({
      actor_id: user.id,
      action,
      entity: 'admin_permission',
      entity_id: `${userId}:${permissionKey}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === 'invite_admin') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'A valid email is required' }, { status: 400 });
    }
    let targetId: string | null = null;
    let created = false;
    try {
      const { data: usersData } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const found = (usersData?.users || []).find((u: any) => (u.email || '').toLowerCase() === email);
      targetId = found?.id || null;
    } catch {}
    if (!targetId) {
      const { data: inv, error: invErr } = await admin.auth.admin.inviteUserByEmail(email, { data: { role: 'admin' } });
      if (invErr || !inv?.user) {
        return NextResponse.json({ error: invErr?.message || 'Invite failed' }, { status: 400 });
      }
      targetId = inv.user.id;
      created = true;
    }
    await (admin.from('profiles') as any).update({ super_admin: true }).eq('id', targetId);
    await (admin.from('audit_log') as any).insert({
      actor_id: user.id,
      action: created ? 'invite_admin' : 'grant_super_admin',
      entity: 'profile',
      entity_id: targetId,
    });
    return NextResponse.json({ ok: true, created });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
