import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ watchlist: [] });
  }
  const { data } = await (supabase as any)
    .from('watchlist')
    .select('film_id, added_at')
    .eq('user_id', user.id)
    .order('added_at', { ascending: false });
  return NextResponse.json({ watchlist: data || [] });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { film_id } = await request.json();
  if (!film_id) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }
  const { error } = await (supabase as any)
    .from('watchlist')
    .insert({ user_id: user.id, film_id });
  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { film_id } = await request.json();
  if (!film_id) {
    return NextResponse.json({ error: 'film_id required' }, { status: 400 });
  }
  const { error } = await (supabase as any)
    .from('watchlist')
    .delete()
    .eq('user_id', user.id)
    .eq('film_id', film_id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
