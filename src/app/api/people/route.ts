import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';

// GET /api/people?q=name
// Search the people library for the Cast/Crew editors.
// Owners/admins only (matches enqueue/status auth patterns).
export async function GET(request: NextRequest) {
  const supabase = createServiceClient();

  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const q = String(request.nextUrl.searchParams.get('q') || '').trim();
  if (!q) {
    return NextResponse.json({ people: [] });
  }
  if (q.length < 2) {
    return NextResponse.json({ people: [] });
  }

  const { data, error } = await (supabase.from('people') as any)
    .select('id, name, photo_url, bio')
    .ilike('name', `%${q}%`)
    .order('name')
    .limit(12);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ people: data || [] });
}