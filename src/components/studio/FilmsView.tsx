'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Film as FilmIcon, Pencil, Play, Search, Trash2, Upload } from 'lucide-react';
import { studioFetch, StudioFilm, fmtKsh, fmtPct, shortDate } from './studio';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { Seal } from '@/components/ui/Seal';
import { StatusPill } from '@/components/ui/StatusPill';
import { ConfirmModal } from '@/components/ui/Modal';
import { deleteFilm } from '@/lib/deleteFilm';
import { token, font, alpha, control, radius } from '@/lib/tokens';

const PAGE_SIZE = 15;

/**
 * Row layout lives in CSS so the first paint matches the server at every width
 * (DESIGN.md § 9). One markup, two arrangements: a stacked card on a phone and
 * a six-column table row from 768px up.
 */
const FILMS_CSS = `
  .ah-fv-row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-template-areas: "id id id" "st st st" "views comp month" "acts acts acts";
    align-items: start;
    padding: 14px;
    background: ${token.surface};
    border: 1px solid ${token.hairline};
    border-top: 0;
  }
  .ah-fv-row-first { border-top: 1px solid ${token.hairline}; border-radius: ${radius.md}px ${radius.md}px 0 0; }
  .ah-fv-id { grid-area: id; display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
  .ah-fv-poster { width: 56px; height: 78px; }
  .ah-fv-text { flex: 1; min-width: 0; }
  .ah-fv-name { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .ah-fv-title {
    background: none; border: 0; padding: 0; text-align: left; cursor: pointer;
    font-family: ${font.body}; font-size: 14px; font-weight: 600; color: ${token.text};
    min-height: 24px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .ah-fv-date { font-family: ${font.mono}; font-size: 9px; color: ${token.muted}; margin-top: 7px; }
  .ah-fv-note { font-size: 11px; color: ${token.muted}; line-height: 1.5; margin-top: 12px; }
  .ah-fv-status { grid-area: st; margin-top: 5px; }
  .ah-fv-stat { margin-top: 14px; padding: 12px 10px 0 0; border-top: 1px solid ${token.hairline}; }
  .ah-fv-views { grid-area: views; }
  .ah-fv-completion { grid-area: comp; }
  .ah-fv-month { grid-area: month; padding-right: 0; }
  .ah-fv-acts { grid-area: acts; display: flex; margin-top: 12px; }
  .ah-fv-skel {
    height: 190px; border: 1px solid ${token.hairline};
    border-radius: ${radius.md}px; background: ${alpha(token.text, 0.04)};
  }
  @media (min-width: 768px) {
    .ah-fv-row {
      grid-template-columns: minmax(0, 1.6fr) 130px 80px 96px 104px 168px;
      grid-template-areas: "id st views comp month acts";
      align-items: center; column-gap: 14px; padding: 10px 16px; min-height: 64px;
    }
    .ah-fv-id { align-items: center; gap: 10px; }
    .ah-fv-poster { width: 40px; height: 54px; }
    .ah-fv-date { margin-top: 3px; }
    .ah-fv-note { margin-top: 4px; line-height: 1.4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ah-fv-status { margin-top: 0; }
    .ah-fv-stat { margin-top: 0; padding: 0; border-top: 0; }
    .ah-fv-acts { margin-top: 0; justify-content: flex-end; }
    .ah-fv-skel { height: 64px; }
  }
`;

type StatusFilter = 'all' | 'draft' | 'submitted' | 'approved' | 'published' | 'rejected';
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

// Published first, then the states a creator can act on. Draft sits last
// because it is the quietest state, not the loudest.
const STATUS_ORDER: Record<string, number> = { published: 0, approved: 1, submitted: 2, rejected: 3, draft: 4 };

const isResumable = (film: StudioFilm) => film.status === 'draft' || film.status === 'rejected';

// The one sentence a creator needs about *this* film, in priority order: a
// standard problem outranks everything, then a rejection the reviewer left a
// note on, then whatever the lifecycle is doing.
function rowNote(film: StudioFilm): string {
  if (film.phase === 'needs_attention') {
    return film.needs_attention_reason || 'Flagged for a specific, fixable standard issue.';
  }
  if (film.status === 'rejected') {
    return film.review_note ? `Reviewer: ${film.review_note}` : 'Sent back for changes. Open it to resubmit.';
  }
  if (film.phase === 'processing') return 'Encoding. You can edit the details now.';
  if (film.status === 'draft') return 'Not submitted yet.';
  if (film.status === 'submitted') return 'With the review team.';
  if (film.status === 'approved') {
    return film.release_at
      ? `Approved. Goes live ${shortDate(film.release_at)}.`
      : 'Approved. Waiting for release.';
  }
  if (film.status === 'published' && !film.released && film.release_at) {
    return `Scheduled. Goes live ${shortDate(film.release_at)}.`;
  }
  return 'Live and earning.';
}

function CellLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: font.mono, fontSize: 8, letterSpacing: '0.1em', textTransform: 'uppercase', color: token.muted, marginBottom: 4 }}>{children}</div>;
}

const actionStyle: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
  minWidth: 28, minHeight: 28, padding: '0 8px',
  background: 'transparent', border: `1px solid ${control.fieldBorder}`,
  color: token.muted, cursor: 'pointer', borderRadius: radius.md,
  fontFamily: font.body, fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
};

function RowActions({ film, onOpen, onDelete }: { film: StudioFilm; onOpen: (id: number) => void; onDelete: (film: StudioFilm) => void }) {
  const resumable = isResumable(film);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
      {film.released && (
        <Link
          href={`/film/${film.slug || film.id}`}
          title={`View ${film.title}`}
          aria-label={`View ${film.title}`}
          style={{ ...actionStyle, textDecoration: 'none' }}
        >
          <ArrowUpRight size={13} aria-hidden />
        </Link>
      )}
      <button
        type="button"
        onClick={() => onOpen(film.id)}
        aria-label={`${resumable ? 'Resume' : 'Edit'} ${film.title}`}
        title={`${resumable ? 'Resume' : 'Edit'} ${film.title}`}
        style={{ ...actionStyle, borderColor: resumable ? alpha(token.apparatus, 0.7) : control.fieldBorder, color: token.text }}
      >
        {resumable ? <Play size={12} aria-hidden /> : <Pencil size={12} aria-hidden />}
        <span>{resumable ? 'Resume' : 'Edit'}</span>
      </button>
      <button
        type="button"
        onClick={() => onDelete(film)}
        title={`Delete ${film.title}`}
        aria-label={`Delete ${film.title}`}
        style={actionStyle}
      >
        <Trash2 size={13} aria-hidden />
      </button>
    </div>
  );
}

function Poster({ film }: { film: StudioFilm }) {
  return (
    <div className="ah-fv-poster" style={{ background: token.bg, border: `1px solid ${token.hairline}`, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, borderRadius: radius.md }}>
      {film.poster_url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={film.poster_url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <FilmIcon size={14} color={token.muted} aria-hidden />}
    </div>
  );
}

function FilmRow({ film, onOpen, onDelete, first }: { film: StudioFilm; onOpen: (id: number) => void; onDelete: (film: StudioFilm) => void; first?: boolean }) {
  const hidden = film.phase === 'needs_attention' || film.phase === 'processing' || film.status === 'draft';
  const stat = (hiddenValue: boolean) => ({
    fontFamily: font.mono, fontSize: 12, color: hiddenValue ? token.muted : token.text,
    fontVariantNumeric: 'tabular-nums' as const,
  });

  return (
    <div className={first ? 'ah-fv-row ah-fv-row-first' : 'ah-fv-row'}>
      <div className="ah-fv-id">
        <Poster film={film} />
        <div className="ah-fv-text">
          <div className="ah-fv-name">
            <button type="button" onClick={() => onOpen(film.id)} className="ah-fv-title">
              {film.title}
            </button>
            {film.standard_met && <Seal />}
          </div>
          <div className="ah-fv-date">
            {[film.year, shortDate(film.upload_date)].filter(Boolean).join(' · ')}
          </div>
          <div className="ah-fv-note">{rowNote(film)}</div>
        </div>
      </div>

      <div className="ah-fv-status"><StatusPill phase={film.phase} /></div>

      <div className="ah-fv-stat ah-fv-views">
        <CellLabel>Views</CellLabel>
        <div style={stat(hidden)}>{hidden ? '—' : film.qualifying_views}</div>
      </div>

      <div className="ah-fv-stat ah-fv-completion">
        <CellLabel>Completion</CellLabel>
        <div style={stat(hidden)}>{hidden ? '—' : fmtPct(film.avg_completion_pct)}</div>
      </div>

      <div className="ah-fv-stat ah-fv-month">
        <CellLabel>This month</CellLabel>
        <div style={stat(hidden)}>{hidden ? '—' : `KSh ${fmtKsh(film.earned_this_month)}`}</div>
      </div>

      <div className="ah-fv-acts">
        <RowActions film={film} onOpen={onOpen} onDelete={onDelete} />
      </div>
    </div>
  );
}

// Films (spec §4) — the creator's own catalogue, at the same parity as Admin's
// Films tab: search, sort, status counts, paging, and edit/view/delete per row.
// Everything here is scoped to `creator_id = caller` by the API, so an admin
// looking at Studio sees only their own films.
export default function FilmsView({ onUpload, onOpen }: { onUpload: () => void; onOpen: (id: number) => void }) {
  const [films, setFilms] = useState<StudioFilm[]>([]);
  const [q, setQ] = useState('');
  const deferredQ = useDeferredValue(q);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortKey>('recent');
  const [needsAttention, setNeedsAttention] = useState(false);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<StudioFilm | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // A promise chain inside the effect (rather than a helper that starts with a
  // setState) keeps this out of the set-state-in-effect rule and matches the
  // pattern the other Studio views already use.
  useEffect(() => {
    let alive = true;
    studioFetch<{ films: StudioFilm[] }>('/api/studio/films')
      .then((d) => { if (alive) { setFilms(d.films); setError(''); } })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Could not load films.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [reloadKey]);

  const counts = useMemo(() => {
    const c = { all: films.length, draft: 0, submitted: 0, approved: 0, published: 0, rejected: 0 };
    for (const f of films) {
      if (f.status in c) c[f.status as keyof typeof c] += 1;
    }
    return c;
  }, [films]);

  const filtered = useMemo(() => {
    const term = deferredQ.trim().toLowerCase();
    const rows = films.filter((f) => {
      if (status !== 'all' && f.status !== status) return false;
      if (needsAttention && !f.needs_attention_at) return false;
      if (!term) return true;
      return (
        f.title.toLowerCase().includes(term) ||
        (f.slug || '').toLowerCase().includes(term) ||
        String(f.id) === term
      );
    });

    const byTitle = (a: StudioFilm, b: StudioFilm) => a.title.localeCompare(b.title);
    const time = (value: string | null) => (value ? Date.parse(value) : 0);
    switch (sort) {
      case 'updated': return rows.sort((a, b) => time(b.updated_at) - time(a.updated_at));
      case 'title-az': return rows.sort(byTitle);
      case 'title-za': return rows.sort((a, b) => byTitle(b, a));
      case 'year-new': return rows.sort((a, b) => Number(b.year) - Number(a.year) || byTitle(a, b));
      case 'year-old': return rows.sort((a, b) => Number(a.year) - Number(b.year) || byTitle(a, b));
      case 'status': return rows.sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || byTitle(a, b));
      default: return rows.sort((a, b) => time(b.upload_date) - time(a.upload_date) || b.id - a.id);
    }
  }, [films, deferredQ, status, sort, needsAttention]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);

  const go = (next: number) => setPage(Math.max(0, Math.min(next, pageCount - 1)));

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError('');
    const { error: err } = await deleteFilm(pendingDelete.id);
    setDeleting(false);
    setPendingDelete(null);
    if (err) {
      setDeleteError(err);
      return;
    }
    setFilms((current) => current.filter((f) => f.id !== pendingDelete.id));
  };

  const chip = (key: StatusFilter, label: string, count: number) => (
    <button
      key={key}
      type="button"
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
    <div style={{ maxWidth: 1280 }}>
      <style>{FILMS_CSS}</style>
      <PageHeader
        eyebrow="Studio"
        title="Films"
        sub={
          films.length === 0
            ? 'Everything you upload, with what each film earned this month.'
            : `${films.length} ${films.length === 1 ? 'film' : 'films'}, with what each one earned this month.`
        }
        actions={<Button onClick={onUpload}><Upload size={14} /> Upload a film</Button>}
      />

      {/* Toolbar — search and sort, matching the Admin Films tab. */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 320 }}>
          <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: token.muted }} aria-hidden />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }}
            placeholder="Search title, slug or ID…"
            aria-label="Search your films"
            style={{
              width: '100%', minHeight: 36, padding: '9px 12px 9px 34px',
              background: control.fieldBg, border: `1px solid ${control.fieldBorder}`,
              color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md,
            }}
          />
        </div>
        <select
          value={sort}
          onChange={(e) => { setSort(e.target.value as SortKey); setPage(0); }}
          aria-label="Sort films"
          style={{
            minHeight: 36, padding: '9px 12px',
            background: control.fieldBg, border: `1px solid ${control.fieldBorder}`,
            color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md,
          }}
        >
          {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>

      {/* Status chips with counts — the creator's real lifecycle. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        {chip('all', 'All', counts.all)}
        {chip('draft', 'Draft', counts.draft)}
        {chip('submitted', 'Submitted', counts.submitted)}
        {chip('approved', 'Approved', counts.approved)}
        {chip('published', 'Published', counts.published)}
        {chip('rejected', 'Rejected', counts.rejected)}
        <span aria-hidden style={{ width: 1, height: 20, background: control.fieldBorder, margin: '0 4px' }} />
        <button
          type="button"
          onClick={() => { setNeedsAttention((v) => !v); setPage(0); }}
          aria-pressed={needsAttention}
          style={{
            minHeight: 28, padding: '5px 12px',
            background: needsAttention ? alpha(token.apparatus, 0.14) : 'transparent',
            border: `1px solid ${needsAttention ? alpha(token.apparatus, 0.6) : control.fieldBorder}`,
            color: needsAttention ? token.text : token.muted,
            fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600,
            fontFamily: font.body, cursor: 'pointer', borderRadius: radius.pill,
          }}
        >
          Needs attention
        </button>
      </div>

      {(error || deleteError) && (
        <div role="alert" style={{ marginBottom: 14, padding: '10px 14px', background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, color: control.danger, fontSize: 12, borderRadius: radius.md, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span>{error || deleteError}</span>
          <button
            type="button"
            onClick={() => { setDeleteError(''); if (error) { setLoading(true); setReloadKey((k) => k + 1); } }}
            style={{ ...actionStyle, color: token.text, minHeight: 28 }}
          >
            {error ? 'Retry' : 'Dismiss'}
          </button>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
        <span aria-live="polite" style={{ fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: token.muted, fontFamily: font.mono }}>
          {loading ? 'Loading…' : filtered.length === 0 ? '0 films' : `${start + 1}–${Math.min(start + PAGE_SIZE, filtered.length)} of ${filtered.length}`}
        </span>
        {pageCount > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button type="button" onClick={() => go(safePage - 1)} disabled={safePage === 0} aria-label="Previous page" style={{ ...actionStyle, minWidth: 28, color: safePage === 0 ? alpha(token.muted, 0.5) : token.muted, cursor: safePage === 0 ? 'default' : 'pointer' }}>‹</button>
            <span style={{ fontSize: 10, fontFamily: font.mono, color: token.muted, padding: '0 6px' }}>{safePage + 1} / {pageCount}</span>
            <button type="button" onClick={() => go(safePage + 1)} disabled={safePage >= pageCount - 1} aria-label="Next page" style={{ ...actionStyle, minWidth: 28, color: safePage >= pageCount - 1 ? alpha(token.muted, 0.5) : token.muted, cursor: safePage >= pageCount - 1 ? 'default' : 'pointer' }}>›</button>
          </div>
        )}
      </div>

      {loading && !error && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="ah-fv-skel" />
          ))}
        </div>
      )}

      {!loading && !error && films.length === 0 && (
        <div style={{ padding: '60px 24px', border: `1px dashed ${alpha(token.muted, 0.3)}`, borderRadius: radius.md, textAlign: 'center' }}>
          <FilmIcon size={22} color={token.muted} aria-hidden />
          <div style={{ fontSize: 13, color: token.text, marginTop: 12 }}>Upload your first film to start streaming.</div>
        </div>
      )}

      {!loading && !error && films.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {visible.map((f, index) => (
            <FilmRow key={f.id} film={f} onOpen={onOpen} onDelete={setPendingDelete} first={index === 0} />
          ))}
          {filtered.length === 0 && (
            <div style={{ fontSize: 13, color: token.muted, textAlign: 'center', padding: 48, border: `1px dashed ${control.fieldBorder}`, borderRadius: radius.md }}>
              No films match these filters.
            </div>
          )}
        </div>
      )}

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
