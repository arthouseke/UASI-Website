'use client';

import { useMemo, useState, useDeferredValue } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search, Star, Trash2, Upload as UploadIcon } from 'lucide-react';
import FilmWizard from '@/components/wizard/FilmWizard';
import { ConfirmModal } from '@/components/ui/Modal';
import { deleteFilm } from '@/lib/deleteFilm';
import { invalidateAdminFilms, type AdminFilmRow } from '@/lib/adminFilms';
import { token, font, alpha, control, radius } from '@/lib/tokens';

const PAGE_SIZE = 15;

type StatusFilter = 'all' | 'published' | 'draft' | 'submitted' | 'approved' | 'rejected';
type SortKey = 'recent' | 'updated' | 'title-az' | 'title-za' | 'year-new' | 'year-old' | 'status';

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'recent', label: 'Recently added' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'title-az', label: 'Title A–Z' },
  { value: 'title-za', label: 'Title Z–A' },
  { value: 'year-new', label: 'Year (newest)' },
  { value: 'year-old', label: 'Year (oldest)' },
  { value: 'status', label: 'Status' },
];

const STATUS_ORDER: Record<string, number> = { published: 0, approved: 1, submitted: 2, draft: 3, rejected: 4 };

function statusTone(status: string) {
  if (status === 'published' || status === 'approved') return token.apparatus;
  if (status === 'submitted') return token.text;
  return token.muted;
}

export default function FilmsTab({ films, onUpload, onChanged }: { films: AdminFilmRow[]; onUpload?: () => void; onChanged: () => void }) {
  const [editing, setEditing] = useState<number | null>(null);
  const [q, setQ] = useState('');
  const deferredQ = useDeferredValue(q);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortKey>('recent');
  const [needsAttention, setNeedsAttention] = useState(false);
  const [originals, setOriginals] = useState(false);
  const [page, setPage] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<AdminFilmRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const counts = useMemo(() => {
    const c = { all: films.length, published: 0, draft: 0, submitted: 0, approved: 0, rejected: 0 };
    for (const f of films) {
      if (f.status in c) c[f.status as keyof typeof c] += 1;
    }
    return c;
  }, [films]);

  const filtered = useMemo(() => {
    const term = deferredQ.trim().toLowerCase();
    const rows = films.filter((f) => {
      if (status !== 'all' && f.status !== status) return false;
      if (needsAttention && !f.needsAttentionAt) return false;
      if (originals && !f.arthouse) return false;
      if (!term) return true;
      return (
        f.title.toLowerCase().includes(term) ||
        f.director.toLowerCase().includes(term) ||
        String(f.id) === term ||
        (f.slug || '').toLowerCase().includes(term)
      );
    });

    const byTitle = (a: AdminFilmRow, b: AdminFilmRow) => a.title.localeCompare(b.title);
    const time = (value: string | null) => (value ? Date.parse(value) : 0);
    switch (sort) {
      case 'updated': return rows.sort((a, b) => time(b.updatedAt) - time(a.updatedAt));
      case 'title-az': return rows.sort(byTitle);
      case 'title-za': return rows.sort((a, b) => byTitle(b, a));
      case 'year-new': return rows.sort((a, b) => Number(b.year) - Number(a.year) || byTitle(a, b));
      case 'year-old': return rows.sort((a, b) => Number(a.year) - Number(b.year) || byTitle(a, b));
      case 'status': return rows.sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || byTitle(a, b));
      default: return rows.sort((a, b) => b.id - a.id);
    }
  }, [films, deferredQ, status, sort, needsAttention, originals]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);

  const go = (next: number) => setPage(Math.max(0, Math.min(next, pageCount - 1)));

  const askDelete = (film: AdminFilmRow) => setPendingDelete(film);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setErrorMsg('');
    const { error } = await deleteFilm(pendingDelete.id);
    setDeleting(false);
    if (error) {
      setErrorMsg(error);
      setPendingDelete(null);
      return;
    }
    setPendingDelete(null);
    invalidateAdminFilms();
    onChanged();
  };

  if (editing !== null) {
    return (
      <div>
        <button onClick={() => { setEditing(null); invalidateAdminFilms(); onChanged(); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, padding: '4px 0', marginBottom: 20, minHeight: 24 }}>
          ← Back to Films
        </button>
        <FilmWizard mode="admin" filmId={editing} onPublished={() => { setEditing(null); invalidateAdminFilms(); onChanged(); }} />
      </div>
    );
  }

  const chip = (key: StatusFilter, label: string, count: number) => (
    <button
      key={key}
      onClick={() => { setStatus(key); setPage(0); }}
      aria-pressed={status === key}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 28, padding: '5px 12px',
        background: status === key ? alpha(token.apparatus, 0.14) : 'transparent',
        border: `1px solid ${status === key ? alpha(token.apparatus, 0.6) : control.fieldBorder}`,
        color: status === key ? token.text : token.muted,
        fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600,
        fontFamily: font.body, cursor: 'pointer', borderRadius: radius.pill,
      }}
    >
      {label}
      <span style={{ fontFamily: font.mono, fontSize: 10, color: status === key ? token.text : alpha(token.muted, 0.9) }}>{count}</span>
    </button>
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 18, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Films</h2>
          <p style={{ fontSize: 13, color: token.muted, margin: 0 }}>Browse and edit every film in the catalogue. {films.length} titles.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {onUpload && (
            <button onClick={onUpload} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 20px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md, flexShrink: 0 }}>
              <UploadIcon size={14} /> Upload film
            </button>
          )}
          <div style={{ position: 'relative', width: 260 }}>
            <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: token.muted }} />
            <input value={q} onChange={e => { setQ(e.target.value); setPage(0); }} placeholder="Search title, director, ID…" aria-label="Search films" style={{ width: '100%', padding: '9px 12px 9px 34px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }} />
          </div>
          <select value={sort} onChange={e => { setSort(e.target.value as SortKey); setPage(0); }} aria-label="Sort films" style={{ padding: '9px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md, minHeight: 36 }}>
            {SORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        {chip('all', 'All', counts.all)}
        {chip('published', 'Published', counts.published)}
        {chip('draft', 'Draft', counts.draft)}
        {chip('submitted', 'Submitted', counts.submitted)}
        {chip('approved', 'Approved', counts.approved)}
        {chip('rejected', 'Rejected', counts.rejected)}
        <span style={{ width: 1, height: 20, background: control.fieldBorder, margin: '0 4px' }} />
        <button onClick={() => { setNeedsAttention(v => !v); setPage(0); }} aria-pressed={needsAttention} style={{ minHeight: 28, padding: '5px 12px', background: needsAttention ? alpha(token.apparatus, 0.14) : 'transparent', border: `1px solid ${needsAttention ? alpha(token.apparatus, 0.6) : control.fieldBorder}`, color: needsAttention ? token.text : token.muted, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600, fontFamily: font.body, cursor: 'pointer', borderRadius: radius.pill }}>
          Needs attention
        </button>
        <button onClick={() => { setOriginals(v => !v); setPage(0); }} aria-pressed={originals} style={{ minHeight: 28, padding: '5px 12px', background: originals ? alpha(token.accent, 0.14) : 'transparent', border: `1px solid ${originals ? alpha(token.accent, 0.6) : control.fieldBorder}`, color: originals ? token.text : token.muted, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600, fontFamily: font.body, cursor: 'pointer', borderRadius: radius.pill }}>
          Arthouse originals
        </button>
      </div>

      {errorMsg && (
        <div role="alert" style={{ marginBottom: 14, padding: '10px 14px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.5)}`, color: control.danger, fontSize: 12, borderRadius: radius.md }}>
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
        <span style={{ fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: token.muted, fontFamily: font.mono }}>
          {filtered.length === 0 ? '0 films' : `${start + 1}–${Math.min(start + PAGE_SIZE, filtered.length)} of ${filtered.length}`}
        </span>
        {pageCount > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button onClick={() => go(safePage - 1)} disabled={safePage === 0} style={{ minWidth: 28, minHeight: 28, background: 'transparent', border: `1px solid ${control.fieldBorder}`, color: token.muted, cursor: safePage === 0 ? 'default' : 'pointer', borderRadius: radius.md, fontSize: 12 }}>‹</button>
            <span style={{ fontSize: 10, fontFamily: font.mono, color: token.muted, padding: '0 6px' }}>{safePage + 1} / {pageCount}</span>
            <button onClick={() => go(safePage + 1)} disabled={safePage >= pageCount - 1} style={{ minWidth: 28, minHeight: 28, background: 'transparent', border: `1px solid ${control.fieldBorder}`, color: token.muted, cursor: safePage >= pageCount - 1 ? 'default' : 'pointer', borderRadius: radius.md, fontSize: 12 }}>›</button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {visible.map(film => (
          <div
            key={film.id}
            onClick={() => setEditing(film.id)}
            onMouseEnter={e => { e.currentTarget.style.borderColor = alpha(token.text, 0.16); }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = alpha(token.text, 0.06); }}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 12px', minHeight: 44, background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md, cursor: 'pointer' }}
          >
            <div style={{ width: 30, height: 44, overflow: 'hidden', borderRadius: radius.md, flexShrink: 0, background: token.surface }}>
              {film.portrait && <img src={film.portrait} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <button
                onClick={e => { e.stopPropagation(); setEditing(film.id); }}
                style={{ display: 'block', background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', fontFamily: font.body, fontSize: 13, fontWeight: 600, color: token.text, minHeight: 24, lineHeight: '24px', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {film.title}
              </button>
              <div style={{ fontSize: 10, color: token.muted, fontFamily: font.body, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {[film.year, film.director, film.genres[0]].filter(Boolean).join(' · ')}
              </div>
            </div>
            {film.needsAttentionAt && (
              <span title={film.needsAttentionReason || 'Flagged for attention'} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.text, fontFamily: font.mono }}>
                <span aria-hidden style={{ width: 6, height: 6, borderRadius: '50%', background: token.accent }} /> Flagged
              </span>
            )}
            {film.arthouse && <Star size={12} color={token.accent} aria-label="Arthouse original" />}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 9, padding: '2px 8px', background: alpha(token.text, 0.05), color: token.text, border: `1px solid ${alpha(token.text, 0.08)}`, borderRadius: radius.pill, fontFamily: font.mono, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              <span aria-hidden style={{ width: 5, height: 5, borderRadius: '50%', background: statusTone(film.status) }} />
              {film.status}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Link href={`/film/${film.slug || film.id}`} onClick={e => e.stopPropagation()} title={`View ${film.title}`} aria-label={`View ${film.title}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, color: token.muted, borderRadius: radius.md }}>
                <ArrowUpRight size={14} />
              </Link>
              <button onClick={e => { e.stopPropagation(); askDelete(film); }} title={`Delete ${film.title}`} aria-label={`Delete ${film.title}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, background: 'transparent', border: 'none', color: token.muted, cursor: 'pointer', borderRadius: radius.md }}>
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
        {visible.length === 0 && (
          <div style={{ fontSize: 13, color: token.muted, textAlign: 'center', padding: 48, border: `1px dashed ${control.fieldBorder}`, borderRadius: radius.md }}>
            No films match these filters.
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete film"
        message={pendingDelete ? `Delete “${pendingDelete.title}”? This removes the film and its media. It cannot be undone.` : ''}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
