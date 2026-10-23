'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { token as t, font as f, alpha, control, radius } from '@/lib/tokens';

interface Person {
  id: number;
  name: string;
  bio: string | null;
  photo_url: string | null;
  known_for_department: string | null;
}

const PAGE_SIZE = 50;
const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

const card: CSSProperties = {
  background: t.surface,
  border: `1px solid ${alpha(t.text, 0.07)}`,
  borderRadius: radius.md,
  padding: 14,
};
const input: CSSProperties = {
  width: '100%',
  padding: '9px 12px 9px 34px',
  background: control.fieldBg,
  border: `1px solid ${control.fieldBorder}`,
  color: t.text,
  fontSize: 12,
  fontFamily: f.body,
  borderRadius: radius.md,
  boxSizing: 'border-box',
};
const pagerBtn: CSSProperties = {
  minWidth: 30,
  minHeight: 30,
  background: 'transparent',
  border: `1px solid ${control.fieldBorder}`,
  color: t.muted,
  borderRadius: radius.md,
  fontSize: 12,
  cursor: 'pointer',
};

function initialParams() {
  if (typeof window === 'undefined') return { q: '', page: 1 };
  const params = new URLSearchParams(window.location.search);
  return {
    q: params.get('q') || '',
    page: Math.max(1, Number(params.get('page')) || 1),
  };
}

export default function PeopleView() {
  const [people, setPeople] = useState<Person[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [ready, setReady] = useState(false);
  const searchDeb = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const initial = initialParams();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate q/page from the URL after mount
    setSearchInput(initial.q);
    setQ(initial.q);
    setPage(initial.page);
    setReady(true);
  }, []);

  useEffect(() => {
    if (searchInput === q) return;
    if (searchDeb.current) clearTimeout(searchDeb.current);
    searchDeb.current = setTimeout(() => {
      setQ(searchInput);
      setPage(1);
    }, 250);
    return () => {
      if (searchDeb.current) clearTimeout(searchDeb.current);
    };
  }, [searchInput, q]);

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (page > 1) params.set('page', String(page));
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
    window.history.replaceState(null, '', next);
  }, [ready, q, page]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      const supabase = await supabasePromise;
      let query = supabase.from('people')
        .select('id, name, bio, photo_url, known_for_department', { count: 'exact' })
        .order('name')
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (q.trim()) query = query.ilike('name', `%${q.trim()}%`);
      const { data, count, error: fetchError } = await query;
      if (cancelled) return;
      if (fetchError) {
        setError(fetchError.message || 'Could not load people.');
        setPeople([]);
        setTotal(0);
      } else {
        setPeople((data || []) as Person[]);
        setTotal(count || 0);
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [ready, q, page, reloadKey]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, total);
  const listParams = new URLSearchParams();
  if (q.trim()) listParams.set('q', q.trim());
  if (page > 1) listParams.set('page', String(page));
  const returnTo = `/admin/people${listParams.toString() ? `?${listParams}` : ''}`;

  return (
    <div>
      <PageHeader
        eyebrow="Content"
        title="People"
        sub="Cast & crew profiles live here once, then flow to film credits and the Filmmaker Spotlight."
        actions={<Button href="/admin/people/new" size="sm"><Plus size={13} /> Add person</Button>}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: 420, minWidth: 220 }}>
          <Search size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: t.muted }} />
          <input
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder="Search people..."
            aria-label="Search people"
            style={input}
          />
        </div>
        <span style={{ fontFamily: f.mono, fontSize: 11, color: t.muted }}>
          {total} {total === 1 ? 'person' : 'people'}
        </span>
      </div>

      {error && (
        <div role="alert" style={{ marginBottom: 14, padding: '10px 14px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.5)}`, color: control.danger, fontSize: 12, borderRadius: radius.md }}>
          {error}{' '}
          <button onClick={() => setReloadKey(k => k + 1)} style={{ background: 'none', border: 'none', color: control.danger, textDecoration: 'underline', cursor: 'pointer', fontFamily: f.body, fontSize: 12, padding: 0 }}>Retry</button>
        </div>
      )}

      {loading ? (
        <div aria-busy="true" aria-label="Loading people" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[0, 1, 2, 3, 4, 5].map(i => <div key={i} style={{ height: 78, background: t.surface, borderRadius: radius.md, opacity: 1 - i * 0.12 }} />)}
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
            <span style={{ fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: t.muted, fontFamily: f.mono }}>
              {total === 0 ? '0 people' : `${start}-${end} of ${total}`}
            </span>
            {pageCount > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} style={{ ...pagerBtn, cursor: page <= 1 ? 'default' : 'pointer', opacity: page <= 1 ? 0.4 : 1 }} aria-label="Previous page">&lt;</button>
                <span style={{ fontSize: 10, fontFamily: f.mono, color: t.muted, padding: '0 6px' }}>{page} / {pageCount}</span>
                <button onClick={() => setPage(p => Math.min(pageCount, p + 1))} disabled={page >= pageCount} style={{ ...pagerBtn, cursor: page >= pageCount ? 'default' : 'pointer', opacity: page >= pageCount ? 0.4 : 1 }} aria-label="Next page">&gt;</button>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {people.map(person => (
              <Link
                key={person.id}
                href={`/admin/people/${person.id}?returnTo=${encodeURIComponent(returnTo)}`}
                style={{ ...card, display: 'grid', gridTemplateColumns: '40px minmax(0, 1fr) auto', alignItems: 'center', gap: 14, minHeight: 78, textDecoration: 'none' }}
              >
                {person.photo_url ? (
                  <img src={person.photo_url} alt="" style={{ width: 40, height: 60, borderRadius: radius.md, objectFit: 'cover', display: 'block' }} />
                ) : (
                  <span aria-hidden style={{ width: 40, height: 60, borderRadius: radius.md, background: alpha(t.muted, 0.18), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: t.muted }}>{person.name.slice(0, 2).toUpperCase()}</span>
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: t.text, fontFamily: f.body }}>{person.name}</span>
                    {person.known_for_department && <span style={{ fontFamily: f.mono, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: t.muted }}>{person.known_for_department}</span>}
                  </div>
                  <div style={{ fontSize: 12, color: t.muted, lineHeight: 1.5, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{person.bio || 'No bio yet'}</div>
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 10, fontFamily: f.body, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: t.muted, whiteSpace: 'nowrap' }}>
                  View <ArrowUpRight size={12} />
                </span>
              </Link>
            ))}
            {people.length === 0 && (
              <div style={{ fontSize: 12, color: t.muted, textAlign: 'center', padding: 40, border: `1px dashed ${alpha(t.muted, 0.25)}`, borderRadius: radius.md }}>
                {q.trim() ? 'No people match that search.' : 'No people yet. Add the first profile.'}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
