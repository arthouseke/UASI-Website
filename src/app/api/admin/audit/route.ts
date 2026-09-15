import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';

// Read-only audit log (permissions spec §7). super_admin only, service-role reads
// (audit_log has RLS enabled with no policies, so only the service role can read it).
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { data: isSuper } = await supabase.rpc('is_super_admin');
  if (!isSuper) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const admin = createServiceClient();
  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 200);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: rows } = await (admin.from('audit_log') as any)
    .select('id, actor_id, action, entity, entity_id, detail, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const actorIds = [...new Set((rows || []).map((r: any) => r.actor_id).filter(Boolean))];
  const names = new Map<string, string>();
  if (actorIds.length) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: profs } = await (admin.from('profiles') as any)
      .select('id, display_name')
      .in('id', actorIds);
    for (const p of (profs || [])) names.set(p.id, p.display_name);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const events = (rows || []).map((r: any) => ({
    ...r,
    detail: typeof r.detail === 'string' || typeof r.detail === 'number' ? String(r.detail) : null,
    actor: r.actor_id ? names.get(r.actor_id) || r.actor_id.slice(0, 8) : 'system',
  }));

  return NextResponse.json({ events });
}
