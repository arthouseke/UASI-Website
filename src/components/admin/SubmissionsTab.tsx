'use client';

import { useEffect, useState } from 'react';
import { Check, Eye, X } from 'lucide-react';
import FilmWizard from '@/components/wizard/FilmWizard';
import { token, font, alpha, control, radius } from '@/lib/tokens';

interface SubmissionRow {
  id: number;
  film_id: number;
  submitter_id: string;
  reviewer_id: string | null;
  status: string;
  rejection_reason: string | null;
  rejection_notes: string | null;
  required_changes: string[];
  reviewed_at: string | null;
  created_at: string;
  films: { id: number; title: string; status: string; poster_url: string | null; video_url: string | null } | null;
  submitter: { display_name: string } | null;
}

export default function SubmissionsTab() {
  const [rows, setRows] = useState<SubmissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pending' | 'reviewed'>('pending');
  const [processing, setProcessing] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState<SubmissionRow | null>(null);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [rejectForm, setRejectForm] = useState({ reason: '', notes: '', requiredChanges: '' });
  const [errorMsg, setErrorMsg] = useState('');

  const load = async () => {
    try {
      const res = await fetch('/api/admin/submissions', { cache: 'no-store' });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErrorMsg(j.error || 'Could not load submissions.');
      if (Array.isArray(j.submissions)) setRows(j.submissions);
    } catch {
      setErrorMsg('Could not load submissions.');
    }
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/submissions', { cache: 'no-store' });
        if (cancelled) return;
        const j = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) setErrorMsg(j.error || 'Could not load submissions.');
        if (Array.isArray(j.submissions)) setRows(j.submissions);
      } catch {
        if (!cancelled) setErrorMsg('Could not load submissions.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const decide = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/admin/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.message || j.error || 'Could not save the review. Try again.');
  };

  const approve = async (id: number, filmId: number) => {
    setProcessing(id);
    setErrorMsg('');
    try {
      await decide({ action: 'approve', id, film_id: filmId });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not save the review. Try again.');
    }
    setProcessing(null);
    load();
  };

  const publish = async (id: number, filmId: number) => {
    setProcessing(id);
    setErrorMsg('');
    try {
      await decide({ action: 'publish', id, film_id: filmId });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not save the review. Try again.');
    }
    setProcessing(null);
    load();
  };

  const submitReject = async (id: number, filmId: number) => {
    setProcessing(id);
    setErrorMsg('');
    const changes = rejectForm.requiredChanges.split(',').map(s => s.trim()).filter(Boolean);
    try {
      await decide({
        action: 'reject',
        id,
        film_id: filmId,
        reason: rejectForm.reason || 'Changes required',
        notes: rejectForm.notes || '',
        required_changes: changes,
      });
      setRejecting(null);
      setRejectForm({ reason: '', notes: '', requiredChanges: '' });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not save the review. Try again.');
    }
    setProcessing(null);
    load();
  };

  if (reviewing) {
    return (
      <div>
        <button onClick={() => setReviewing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, padding: '4px 0', marginBottom: 20, minHeight: 24 }}>← Back to Submissions</button>
        <FilmWizard mode="admin" filmId={reviewing.film_id} onPublished={() => { setReviewing(null); load(); }} />
      </div>
    );
  }

  if (loading) return <div style={{ fontSize: 13, color: token.muted }}>Loading…</div>;

  const pending = rows.filter(r => r.status === 'pending');
  const reviewed = rows.filter(r => r.status !== 'pending');

  return (
    <div>
      <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Film submissions</h2>
      <p style={{ fontSize: 13, color: token.muted, marginBottom: 24 }}>
        {pending.length} pending submissions · {reviewed.length} reviewed
      </p>

      {errorMsg && (
        <div role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.4)}`, color: control.danger, fontSize: 12, borderRadius: radius.md }}>{errorMsg}</div>
      )}

      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: `1px solid ${alpha(token.text, 0.06)}` }}>
        {(['pending', 'reviewed'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ padding: '10px 20px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: font.body, fontSize: 11, fontWeight: tab === t ? 700 : 400, letterSpacing: '0.12em', textTransform: 'uppercase', color: tab === t ? token.text : token.muted, borderBottom: tab === t ? `2px solid ${token.accent}` : '2px solid transparent', marginBottom: -1 }}>
            {t === 'pending' ? `Pending (${pending.length})` : `Reviewed (${reviewed.length})`}
          </button>
        ))}
      </div>

      {tab === 'pending' ? (
        pending.length === 0 ? (
          <div style={{ border: `1px dashed ${control.fieldBorder}`, padding: '60px 40px', textAlign: 'center', borderRadius: radius.md }}>
            <div style={{ fontSize: 13, color: token.muted }}>Nothing is waiting for review.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pending.map(row => {
              const hasMedia = !!(row.films?.video_url);
              return (
                <div key={row.id} style={{ padding: '14px 16px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8, gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 36, height: 44, overflow: 'hidden', borderRadius: radius.md, flexShrink: 0, background: token.surface }}>
                        <img src={row.films?.poster_url || '/assets/images/portraits/placeholder.webp'} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{row.films?.title || `Film #${row.film_id}`}</div>
                        <div style={{ fontSize: 10, color: token.muted }}>{row.submitter?.display_name || 'Unknown creator'} · {new Date(row.created_at).toLocaleDateString()}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', fontFamily: font.mono, background: alpha(token.text, 0.06), color: hasMedia ? token.text : control.danger, borderRadius: radius.pill }}>{hasMedia ? 'Media ready' : 'No media'}</span>
                      <button onClick={() => setReviewing(row)} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 30, padding: '6px 14px', background: control.fieldBg, border: `1px solid ${alpha(token.text, 0.12)}`, cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: token.text, borderRadius: radius.md }}>
                        <Eye size={12} /> Review
                      </button>
                      <button onClick={() => approve(row.id, row.film_id)} disabled={processing === row.id} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 30, padding: '6px 14px', background: 'transparent', border: `1px solid ${alpha(token.apparatus, 0.6)}`, cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: token.text, borderRadius: radius.md }}>
                        <Check size={12} /> Approve
                      </button>
                      <button onClick={() => { setRejecting(rejecting === row.id ? null : row.id); setRejectForm({ reason: '', notes: '', requiredChanges: '' }); }} disabled={processing === row.id} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 30, padding: '6px 14px', background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: control.danger, borderRadius: radius.md }}>
                        <X size={12} /> Reject
                      </button>
                    </div>
                  </div>
                  {rejecting === row.id && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10, marginTop: 10, padding: 12, background: alpha(control.danger, 0.08), border: `1px solid ${alpha(control.danger, 0.4)}`, borderRadius: radius.md }}>
                      <input value={rejectForm.reason} onChange={e => setRejectForm({ ...rejectForm, reason: e.target.value })} placeholder="Rejection reason" style={{ padding: '8px 10px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 11, fontFamily: font.body, borderRadius: radius.md }} />
                      <textarea value={rejectForm.notes} onChange={e => setRejectForm({ ...rejectForm, notes: e.target.value })} placeholder="Notes to the creator" rows={3} style={{ padding: '8px 10px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 11, fontFamily: font.body, borderRadius: radius.md, resize: 'vertical' }} />
                      <input value={rejectForm.requiredChanges} onChange={e => setRejectForm({ ...rejectForm, requiredChanges: e.target.value })} placeholder="Required changes (comma-separated)" style={{ padding: '8px 10px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 11, fontFamily: font.body, borderRadius: radius.md }} />
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button onClick={() => setRejecting(null)} style={{ padding: '6px 14px', background: 'transparent', border: `1px solid ${alpha(token.text, 0.2)}`, cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: token.muted, borderRadius: radius.md }}>Cancel</button>
                        <button onClick={() => submitReject(row.id, row.film_id)} disabled={processing === row.id} style={{ padding: '6px 14px', background: token.accent, border: 'none', cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: token.bg, borderRadius: radius.md }}>Reject film</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div>
          {reviewed.length === 0 ? (
            <div style={{ border: `1px dashed ${control.fieldBorder}`, padding: '60px 40px', textAlign: 'center', borderRadius: radius.md }}>
              <div style={{ fontSize: 13, color: token.muted }}>Nothing has been reviewed yet.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {reviewed.map(row => (
                <div key={row.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
                  <span style={{ flex: 1, fontSize: 12 }}>{row.films?.title || `Film #${row.film_id}`}</span>
                  <span style={{ fontSize: 10, color: token.muted }}>{row.submitter?.display_name || 'Unknown'} · {row.reviewed_at ? new Date(row.reviewed_at).toLocaleDateString() : ''}</span>
                  <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', textTransform: 'uppercase', background: alpha(token.text, 0.06), color: token.text, borderRadius: radius.pill }}>{row.status}</span>
                  <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', fontFamily: font.mono, background: alpha(token.text, 0.06), color: token.muted, borderRadius: radius.pill }}>{row.films?.status || '—'}</span>
                  {row.status === 'approved' && row.films?.status === 'approved' && (
                    <button onClick={() => publish(row.id, row.film_id)} disabled={processing === row.id} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 30, padding: '6px 14px', background: token.accent, border: 'none', cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: token.bg, borderRadius: radius.md }}>
                      <Check size={12} /> Publish
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
