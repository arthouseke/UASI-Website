'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Clock, Mail, Plus, Send, Star, Trash2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/Selection';
import { ConfirmModal } from '@/components/ui/Modal';
import { estimateReadTime } from '@/lib/articleBody';
import { token, font, alpha, control, radius } from '@/lib/tokens';
import { FilmSearchInput, HeroImageUpload, type FilmLite } from './adminEditors';

const RichTextEditor = dynamic(() => import('@/components/ui/RichTextEditor').then(m => m.RichTextEditor), {
  ssr: false,
  loading: () => <div style={{ minHeight: 240, border: `1px solid ${control.fieldBorder}`, borderRadius: radius.md, background: alpha(token.text, 0.02) }} />,
});

const ARTICLE_TYPES = ['Essay', 'Review', 'Interview', 'Filmmaker Spotlight'];
const NEW_ARTICLE = { title: '', subtitle: '', type: 'Essay', author: 'Arthouse Editorial', body: [], hero_image: '', featured: false, issue: 1, read_time: '', related_film_id: null, published: false };
const NEW_ISSUE = { title: '', body: [], hero_image: '' };

const ARTICLE_COLUMNS = 'id,title,subtitle,type,author,body,hero_image,featured,issue,read_time,related_film_id,published,published_at,created_at,updated_at';

export default function FirstDraftTab({ films }: { films: FilmLite[] }) {
  const [articles, setArticles] = useState<Record<string, any>[]>([]);
  const [editing, setEditing] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [subscribers, setSubscribers] = useState<Record<string, any>[]>([]);
  const [issues, setIssues] = useState<Record<string, any>[]>([]);
  const [editingIssue, setEditingIssue] = useState<Record<string, any> | null>(null);
  const [issueSaving, setIssueSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [section, setSection] = useState<'articles' | 'newsletter'>('articles');
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const load = async () => {
    const supabase = await supabasePromise;
    const { data } = await (supabase.from('articles') as any).select(ARTICLE_COLUMNS).order('created_at', { ascending: false });
    if (data) setArticles(data);
    const { data: subs } = await (supabase.from('newsletter_subscribers') as any)
      .select('id,email,subscribed_at').order('subscribed_at', { ascending: false });
    if (subs) setSubscribers(subs);
    const { data: iss } = await (supabase.from('newsletter_issues') as any)
      .select('id,title,sent_at,created_at').order('created_at', { ascending: false });
    if (iss) setIssues(iss);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    setErrorMsg('');
    const supabase = await supabasePromise;
    const now = new Date().toISOString();
    const body = {
      title: editing.title, subtitle: editing.subtitle, type: editing.type, author: editing.author,
      body: editing.body, hero_image: editing.hero_image, featured: editing.featured,
      issue: editing.issue, read_time: estimateReadTime(editing.body || []), related_film_id: editing.related_film_id || null,
      published: editing.published, updated_at: now,
      ...(editing.published && !editing.published_at ? { published_at: now } : {}),
    };
    let error: { message: string } | null = null;
    if (editing.id) {
      ({ error } = await (supabase.from('articles') as any).update(body).eq('id', editing.id));
    } else {
      const res = await (supabase.from('articles') as any).insert(body).select('id').single();
      error = res.error;
      if (res.data) editing.id = res.data.id;
    }
    setSaving(false);
    if (error) { setErrorMsg(error.message); return; }
    setEditing(null);
    load();
  };

  const deleteArticle = async (id: number) => {
    const supabase = await supabasePromise;
    const { error } = await (supabase.from('articles') as any).delete().eq('id', id);
    if (error) { setErrorMsg(error.message); return; }
    load();
  };

  const saveIssue = async () => {
    if (!editingIssue || !editingIssue.title.trim()) return;
    setIssueSaving(true);
    const supabase = await supabasePromise;
    const body = { title: editingIssue.title, body: editingIssue.body || [], hero_image: editingIssue.hero_image || null };
    if (editingIssue.id) {
      await (supabase.from('newsletter_issues') as any).update(body).eq('id', editingIssue.id);
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      await (supabase.from('newsletter_issues') as any).insert({ ...body, created_by: user?.id });
    }
    setIssueSaving(false);
    setEditingIssue(null);
    load();
  };

  if (editing) {
    return (
      <div>
        <style>{`
          .ah-fd-edit { display: grid; grid-template-columns: 1fr; gap: 24px; }
          .ah-fd-two { display: grid; grid-template-columns: 1fr; gap: 24px; }
          @media (min-width: 768px) {
            .ah-fd-edit { grid-template-columns: 2fr 1fr; }
            .ah-fd-two { grid-template-columns: 1fr 1fr; }
          }
        `}</style>
        <button onClick={() => setEditing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, padding: '4px 0', marginBottom: 20, minHeight: 24 }}>← Back to The First Draft</button>
        <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 20 }}>{editing.id ? 'Edit article' : 'New article'}</h2>

        <div className="ah-fd-edit">
          <div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Title</label>
              <input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} style={{ width: '100%', padding: '10px 14px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 16, fontWeight: 700, fontFamily: font.display, borderRadius: radius.md }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Subtitle</label>
              <input value={editing.subtitle || ''} onChange={e => setEditing({ ...editing, subtitle: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 13, fontFamily: font.body, borderRadius: radius.md }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', display: 'block' }}>Body</label>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: token.text, fontFamily: font.mono }}><Clock size={10} /> {estimateReadTime(editing.body || [])} · live</span>
              </div>
              <RichTextEditor key={editing.id || 'new'} value={editing.body || []} onChange={(paras: unknown[]) => setEditing({ ...editing, body: paras })} placeholder="Write the article body here…" />
            </div>
          </div>
          <div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Type</label>
              <select value={editing.type} onChange={e => setEditing({ ...editing, type: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }}>
                {ARTICLE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Author</label>
              <input value={editing.author || ''} onChange={e => setEditing({ ...editing, author: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Issue #</label>
              <input type="number" value={editing.issue || 1} onChange={e => setEditing({ ...editing, issue: parseInt(e.target.value) || 1 })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Hero image</label>
              <HeroImageUpload value={editing.hero_image || ''} onChange={url => setEditing({ ...editing, hero_image: url })} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Related film</label>
              <FilmSearchInput films={films} value={editing.related_film_id} onChange={id => setEditing({ ...editing, related_film_id: id })} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: token.muted, marginBottom: 12 }}>
              <Checkbox checked={editing.featured || false} onChange={v => setEditing({ ...editing, featured: v })} /> Featured article
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: token.muted, marginBottom: 20 }}>
              <Checkbox checked={editing.published || false} onChange={v => setEditing({ ...editing, published: v })} /> Published
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={save} disabled={!editing.title.trim() || saving} style={{ flex: 1, padding: '10px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
                {saving ? 'Saving…' : 'Save article'}
              </button>
              <button onClick={() => setEditing(null)} style={{ padding: '10px 18px', background: 'transparent', border: `1px solid ${alpha(token.text, 0.15)}`, cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, borderRadius: radius.md }}>Cancel</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (editingIssue) {
    return (
      <div>
        <button onClick={() => setEditingIssue(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, padding: '4px 0', marginBottom: 20, minHeight: 24 }}>← Back to The First Draft</button>
        <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 20 }}>{editingIssue.id ? 'Edit issue' : 'New issue'}</h2>
        <div style={{ maxWidth: 600 }}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Title</label>
            <input value={editingIssue.title} onChange={e => setEditingIssue({ ...editingIssue, title: e.target.value })} style={{ width: '100%', padding: '10px 14px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 16, fontWeight: 700, fontFamily: font.display, borderRadius: radius.md }} />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Body</label>
            <RichTextEditor key={`issue-${editingIssue.id || 'new'}`} value={editingIssue.body || []} onChange={(paras: unknown[]) => setEditingIssue({ ...editingIssue, body: paras })} placeholder="Write the issue body here…" />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Hero image</label>
            <HeroImageUpload value={editingIssue.hero_image || ''} onChange={url => setEditingIssue({ ...editingIssue, hero_image: url })} />
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button onClick={saveIssue} disabled={!editingIssue.title.trim() || issueSaving} style={{ padding: '10px 24px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
              {issueSaving ? 'Saving…' : 'Save issue'}
            </button>
            <button onClick={() => setEditingIssue(null)} style={{ padding: '10px 24px', background: 'transparent', border: `1px solid ${alpha(token.text, 0.15)}`, cursor: 'pointer', color: token.muted, fontSize: 11, fontFamily: font.body, borderRadius: radius.md }}>Cancel</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <style>{`
        .ah-fd-two { display: grid; grid-template-columns: 1fr; gap: 24px; }
        @media (min-width: 768px) {
          .ah-fd-two { grid-template-columns: 1fr 1fr; }
        }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 4 }}>The First Draft</h2>
          <p style={{ fontSize: 13, color: token.muted, margin: 0 }}>{articles.length} articles · {issues.length} issues · {subscribers.length} subscribers</p>
        </div>
        <button onClick={() => setEditing({ ...NEW_ARTICLE })}
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
          <Plus size={14} /> New article
        </button>
      </div>

      {errorMsg && (
        <div role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.4)}`, color: control.danger, fontSize: 12, borderRadius: radius.md }}>{errorMsg}</div>
      )}

      <div style={{ display: 'flex', gap: 0, borderBottom: `1px solid ${control.fieldBorder}`, marginBottom: 24 }}>
        <button onClick={() => setSection('articles')} style={{ padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: font.body, fontSize: 11, fontWeight: section === 'articles' ? 700 : 400, letterSpacing: '0.1em', textTransform: 'uppercase', color: section === 'articles' ? token.text : token.muted, borderBottom: section === 'articles' ? `2px solid ${token.accent}` : '2px solid transparent' }}>Articles</button>
        <button onClick={() => setSection('newsletter')} style={{ padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: font.body, fontSize: 11, fontWeight: section === 'newsletter' ? 700 : 400, letterSpacing: '0.1em', textTransform: 'uppercase', color: section === 'newsletter' ? token.text : token.muted, borderBottom: section === 'newsletter' ? `2px solid ${token.accent}` : '2px solid transparent' }}>Newsletter</button>
      </div>

      {loading ? (
        <div style={{ fontSize: 13, color: token.muted }}>Loading…</div>
      ) : section === 'articles' ? (
        articles.length === 0 ? (
          <div style={{ border: `1px dashed ${control.fieldBorder}`, padding: '60px 40px', textAlign: 'center', borderRadius: radius.md }}>
            <div style={{ fontSize: 13, color: token.muted, marginBottom: 12 }}>No articles yet</div>
            <button onClick={() => setEditing({ ...NEW_ARTICLE })}
              style={{ padding: '8px 18px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
              Write your first article
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {articles.map(article => (
              <div key={article.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md, cursor: 'pointer' }}
                onClick={() => setEditing(article)}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{article.title}</div>
                  <div style={{ fontSize: 10, color: token.muted }}>{article.type} · Issue {article.issue} · {article.author}</div>
                </div>
                <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', fontFamily: font.mono, background: article.published ? alpha(token.apparatus, 0.15) : alpha(token.text, 0.08), color: article.published ? token.text : token.muted, borderRadius: radius.md }}>{article.published ? 'Published' : 'Draft'}</span>
                {article.featured && <Star size={13} color={token.accent} />}
                <button onClick={e => { e.stopPropagation(); setConfirmDeleteId(article.id); }} title={`Delete ${article.title}`} aria-label={`Delete ${article.title}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, background: 'none', border: 'none', cursor: 'pointer', color: token.muted }}><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="ah-fd-two">
          <div>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Subscribers</div>
            {subscribers.length === 0 ? (
              <div style={{ border: `1px dashed ${control.fieldBorder}`, padding: '40px', textAlign: 'center', borderRadius: radius.md }}>
                <div style={{ fontSize: 12, color: token.muted }}>No subscribers yet</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {subscribers.map(sub => (
                  <div key={sub.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
                    <Mail size={12} color={token.muted} />
                    <span style={{ fontSize: 12, flex: 1 }}>{sub.email}</span>
                    <span style={{ fontSize: 9, color: token.muted }}>{new Date(sub.subscribed_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', fontWeight: 600 }}>Issues</div>
              <button onClick={() => setEditingIssue({ ...NEW_ISSUE })} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: token.text, fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: font.body, padding: '4px 0', minHeight: 24 }}>
                <Plus size={12} /> New issue
              </button>
            </div>
            {issues.length === 0 ? (
              <div style={{ border: `1px dashed ${control.fieldBorder}`, padding: '40px', textAlign: 'center', borderRadius: radius.md }}>
                <div style={{ fontSize: 12, color: token.muted, marginBottom: 8 }}>No issues yet</div>
                <button onClick={() => setEditingIssue({ ...NEW_ISSUE })} style={{ padding: '6px 14px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
                  Create your first issue
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {issues.map(issue => (
                  <div key={issue.id} onClick={() => setEditingIssue(issue)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md, cursor: 'pointer' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{issue.title}</div>
                      <div style={{ fontSize: 10, color: token.muted }}>{new Date(issue.created_at).toLocaleDateString()} · {issue.sent_at ? 'Sent' : 'Draft'}</div>
                    </div>
                    {issue.sent_at ? <Send size={12} color={token.apparatus} aria-label="Sent" /> : <span style={{ fontSize: 9, padding: '2px 6px', background: alpha(token.text, 0.08), color: token.muted, borderRadius: radius.md }}>Draft</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <ConfirmModal
        open={confirmDeleteId !== null}
        title="Delete article"
        message="This removes the article from The First Draft permanently. It cannot be undone."
        confirmLabel="Delete"
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={async () => { const id = confirmDeleteId; setConfirmDeleteId(null); if (id != null) await deleteArticle(id); }}
      />
    </div>
  );
}
