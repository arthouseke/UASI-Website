'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, X, Plus, Trash2, Film, Layout, FileText, Users, Mail, Star, Settings, LogOut, Search, GripVertical, Save, Send, Eye, Upload as UploadIcon, Play, Bold, Italic, Underline, Strikethrough, List as ListIcon, ListOrdered, Quote, Link2, Heading2, Heading3, Image as ImageIcon, Clock, Menu, ChevronUp, ChevronDown, ArrowUpRight, Inbox, ShieldCheck } from 'lucide-react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import UnderlineExtension from '@tiptap/extension-underline';
import LinkExtension from '@tiptap/extension-link';
import { getAllFilms, getAdminFilms, clearCache } from '@/lib/films';
import type { SortMode } from '@/lib/films';
import type { Film as FilmType } from '@/lib/allFilms';
import FilmWizard from '@/components/wizard/FilmWizard';
import { deleteFilm } from '@/lib/deleteFilm';
import { Switch, Checkbox } from '@/components/ui/Selection';
import PeoplePicker from '@/components/wizard/PeoplePicker';

type AdminTab = 'hero' | 'collections' | 'homepage' | 'films' | 'creators' | 'submissions' | 'originals' | 'first-draft';

interface HeroSlide {
  id?: number;
  slide_index: number;
  label: string;
  film_id: number | null;
  curator_note: string | null;
  subtitle: string | null;
  tags: string[];
  companion_film_ids: number[];
  active: boolean;
  note_mode: 'curator' | 'tagline' | 'essay';
  note_author: string | null;
  essay_article_id: number | null;
}

interface CollectionItem {
  id: number;
  name: string;
  slug: string;
  description: string;
  cover_url: string | null;
  is_featured: boolean;
  sort_mode: SortMode;
  film_count?: number;
  film_ids?: number[];
}

const SORT_MODES: { value: SortMode; label: string }[] = [
  { value: 'ranked', label: 'Ranked (#1 first)' },
  { value: 'custom', label: 'Custom (drag to order)' },
  { value: 'a-z', label: 'A–Z' },
  { value: 'year_new', label: 'Year · Newest first' },
  { value: 'year_old', label: 'Year · Oldest first' },
];

const SORT_BADGE: Record<SortMode, string> = {
  ranked: 'Ranked',
  custom: 'Curated',
  'a-z': 'A–Z',
  year_new: 'By Year',
  year_old: 'By Year',
};

interface FilmCollectionEntry {
  film_id: number;
  collection_id: number;
  position: number;
}

interface AdminNotification {
  id: number;
  message: string;
  film_id: number | null;
  creator_id: string | null;
  is_read: boolean;
  created_at: string;
  type?: string; // 'manual_review' = actionable (approve downgrade vs wait), 'auto_downgrade' | 'info' = informational
}

const TABS: { key: AdminTab; label: string; icon: React.ReactNode; permission: string }[] = [
  { key: 'hero', label: 'Hero & Landing', icon: <Star size={14} />, permission: 'content.hero_landing' },
  { key: 'collections', label: 'Collections', icon: <Layout size={14} />, permission: 'content.collections' },
  { key: 'homepage', label: 'Homepage Sections', icon: <Settings size={14} />, permission: 'content.homepage_sections' },
  { key: 'first-draft', label: 'The First Draft', icon: <FileText size={14} />, permission: 'content.first_draft' },
  { key: 'films', label: 'Films', icon: <Film size={14} />, permission: 'content.films' },
  { key: 'creators', label: 'Creators', icon: <Users size={14} />, permission: 'people.creators' },
  { key: 'submissions', label: 'Submissions', icon: <Inbox size={14} />, permission: 'trust.submissions' },
  { key: 'originals', label: 'Upload Film', icon: <Film size={14} />, permission: 'content.films' },
];

const TAB_CATEGORIES: Record<AdminTab, string> = {
  hero: 'Content', collections: 'Content', homepage: 'Content', 'first-draft': 'Content',
  films: 'Content', originals: 'Content', creators: 'People', submissions: 'Trust & Standards',
};

const CATEGORY_ORDER = ['Content', 'Trust & Standards', 'People'];

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return isMobile;
}

export default function AdminPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>('hero');
  const [authorized, setAuthorized] = useState(false);
  const [superAdmin, setSuperAdmin] = useState(false);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [films, setFilms] = useState<FilmType[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    (async () => {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/auth'); return; }
      const { data: profile } = await (supabase.from('profiles') as any).select('super_admin').eq('id', user.id).single();
      const { data: perms } = await (supabase.from('admin_permissions') as any).select('permission_key').eq('user_id', user.id);
      const isSuper = profile?.super_admin === true;
      const keys: string[] = (perms || []).map((p: any) => p.permission_key as string);
      if (!isSuper && keys.length === 0) { router.push('/dashboard'); return; }
      setSuperAdmin(isSuper);
      setPermissions(keys);
      setAuthorized(true);
      const allFilms = await getAllFilms();
      setFilms(allFilms);
    })();
  }, [router]);

  // If the current tab isn't one the account may see, fall back to the first granted.
  useEffect(() => {
    if (!authorized) return;
    const visible = TABS.filter(t => superAdmin || permissions.includes(t.permission)).map(t => t.key);
    setActiveTab(prev => (visible.includes(prev) ? prev : (visible[0] ?? 'hero')));
  }, [authorized, superAdmin, permissions]);

  if (!authorized) {
    return <div style={{ minHeight: '100vh', background: '#050505', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.7s linear infinite' }} />
    </div>;
  }

  const signOut = async () => {
    const { createClient } = await import('@/lib/supabase/client');
    await createClient().auth.signOut();
    router.push('/');
  };

  const tabBtnStyle = (key: AdminTab): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '12px 20px',
    background: activeTab === key ? 'rgba(45,95,232,0.12)' : 'transparent', border: 'none', cursor: 'pointer',
    fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 13, fontWeight: activeTab === key ? 600 : 400,
    color: activeTab === key ? '#EDE6D6' : 'rgba(237,230,214,0.4)', textAlign: 'left',
    borderLeft: activeTab === key ? '2px solid #2D5FE8' : '2px solid transparent',
  });

  const visibleTabs = TABS.filter(t => superAdmin || permissions.includes(t.permission));

  const navItems = (
    <>
      {CATEGORY_ORDER.map(cat => {
        const items = visibleTabs.filter(t => TAB_CATEGORIES[t.key] === cat);
        if (items.length === 0) return null;
        return (
          <div key={cat}>
            <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>{cat}</div>
            {items.map(tab => (
              <button key={tab.key} onClick={() => { setActiveTab(tab.key); setMenuOpen(false); }} style={tabBtnStyle(tab.key)}>
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>
        );
      })}
      {superAdmin && (
        <div>
          <div style={{ padding: '14px 20px 6px', fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Access</div>
          <Link href="/admin/team" onClick={() => setMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '12px 20px', background: 'transparent', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 13, fontWeight: 400, color: 'rgba(237,230,214,0.4)', textAlign: 'left', borderLeft: '2px solid transparent', textDecoration: 'none', boxSizing: 'border-box' }}>
            <ShieldCheck size={14} /> Team & Access
          </Link>
        </div>
      )}
    </>
  );

  const content = (
    <>
      <AdminNotifications />
      {activeTab === 'hero' && <HeroTab films={films} />}
      {activeTab === 'collections' && <CollectionsTab films={films} />}
      {activeTab === 'homepage' && <HomepageTab films={films} />}
      {activeTab === 'first-draft' && <FirstDraftTab />}
      {activeTab === 'films' && <FilmsTab />}
      {activeTab === 'creators' && <CreatorsTab />}
      {activeTab === 'submissions' && <SubmissionsTab />}
      {activeTab === 'originals' && <UploadFilmTab films={films} />}
    </>
  );

  if (isMobile) {
    return (
      <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif" }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60, padding: '0 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#050505', position: 'sticky', top: 0, zIndex: 40 }}>
          <Link href="/dashboard"><img src="/assets/icons/WORDMARK.png" alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain' }} /></Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button onClick={signOut} title="Sign out" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.5)' }}>
              <LogOut size={17} />
            </button>
            <button onClick={() => setMenuOpen(!menuOpen)} title="Menu" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: '#EDE6D6' }}>
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div style={{ background: '#050505', borderBottom: '1px solid rgba(255,255,255,0.06)', animation: 'nav-slide-in 0.28s cubic-bezier(0.4, 0, 0.2, 1) forwards' }}>
            {navItems}
            <div style={{ padding: '10px 20px', borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Editorial CMS</div>
          </div>
        )}
        <div style={{ padding: '16px' }}>{content}</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", display: 'flex' }}>
      {/* Sidebar */}
      <div style={{ width: 220, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', background: '#050505' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <Link href="/dashboard"><img src="/assets/icons/WORDMARK.png" alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain' }} /></Link>
          <div style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, marginTop: 4 }}>Editorial CMS</div>
        </div>
        <div style={{ flex: 1, padding: '8px 0' }}>{navItems}</div>
        <div style={{ padding: '12px 20px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <button onClick={signOut} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.3)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0 }}>
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex: 1, overflow: 'auto', padding: '32px' }}>{content}</div>
    </div>
  );
}

function PlaceholderTab({ title, desc }: { title: string; desc: string }) {
  return (
    <div>
      <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 6 }}>{title}</h2>
      <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', marginBottom: 24 }}>{desc}</p>
      <div style={{ border: '1px dashed rgba(155,160,172,0.3)', padding: '60px 40px', textAlign: 'center', borderRadius: 2 }}>
        <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.2)' }}>Coming soon</div>
      </div>
    </div>
  );
}

function AdminNotifications() {
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();
    const { data } = await (supabase.from('admin_notifications') as any)
      .select('id, message, film_id, creator_id, is_read, created_at, type')
      .eq('is_read', false)
      .order('created_at', { ascending: false })
      .limit(6);
    setNotifications(data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const dismiss = async (id: number) => {
    setNotifications(current => current.filter(n => n.id !== id));
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();
    const { error } = await (supabase.from('admin_notifications') as any)
      .update({ is_read: true })
      .eq('id', id);
    if (error) {
      load();
      alert(error.message);
    }
  };

  const approveDowngrade = async (notification: AdminNotification) => {
    if (!notification.film_id) return;
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch('/api/media/approve-downgrade', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ film_id: notification.film_id }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.error || 'Approval failed');
        load();
        return;
      }
      // The route marks this film's manual_review notifications as read — drop them from view.
      setNotifications(current => current.filter(n => n.id !== notification.id));
      alert('Downgrade approved — the transcode will continue automatically.');
    } catch (err: any) {
      alert(err?.message || 'Approval failed');
      load();
    }
  };

  if (loading || notifications.length === 0) return null;

  return (
    <section style={{ marginBottom: 24, border: '1px solid rgba(45,95,232,0.34)', background: 'rgba(45,95,232,0.08)', borderRadius: 2, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid rgba(45,95,232,0.24)' }}>
        <Inbox size={14} color="#2D5FE8" />
        <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, letterSpacing: '0.14em', color: '#EDE6D6', textTransform: 'uppercase' }}>Admin Notifications</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {notifications.map(notification => (
          <div key={notification.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderTop: '1px solid rgba(237,230,214,0.06)', borderLeft: notification.type === 'manual_review' ? '2px solid #F2A93B' : '2px solid transparent' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, lineHeight: 1.45, color: '#EDE6D6' }}>{notification.message}</div>
              <div style={{ marginTop: 4, fontFamily: "'IBM Plex Mono', monospace", fontSize: 9, color: '#9BA0AC' }}>{new Date(notification.created_at).toLocaleString()}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
              {notification.type === 'manual_review' && notification.film_id && (
                <button onClick={() => approveDowngrade(notification)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', background: '#F2A93B', border: 'none', cursor: 'pointer', color: '#050505', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: 2 }}>
                  <Check size={12} /> Approve downgrade
                </button>
              )}
              <button onClick={() => dismiss(notification.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', background: 'transparent', border: '1px solid rgba(155,160,172,0.38)', color: '#9BA0AC', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', borderRadius: 2 }}>
                <X size={12} /> {notification.type === 'manual_review' ? 'Wait for storage' : 'Dismiss'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// ─── First Draft Tab (Articles + Newsletter) ─────────────────────────────────

function estimateReadTime(body: any[]): string {
  const text = (body || []).join(' ').replace(/<[^>]+>/g, ' ');
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 220));
  return `${mins} min read`;
}

function blocksToHtml(blocks: string[]): string {
  const list = blocks && blocks.length ? blocks : [''];
  return list.map(b => {
    const t = (b || '').trim();
    if (!t) return '<p></p>';
    return t.startsWith('<') ? t : `<p>${t}</p>`;
  }).join('');
}

function htmlToBlocks(html: string): string[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  const blocks: string[] = [];
  if (!root) return blocks;
  root.childNodes.forEach(node => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      el.querySelectorAll(':scope > li').forEach(li => {
        const h = li.outerHTML.trim();
        if (h && li.textContent.trim()) blocks.push(h);
      });
    } else {
      const h = el.outerHTML.trim();
      if (h && el.textContent.trim()) blocks.push(h);
    }
  });
  return blocks;
}

function RichTextEditor({ value, onChange, placeholder }: { value: string[]; onChange: (paras: string[]) => void; placeholder?: string }) {
  const [, setTick] = useState(0);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      UnderlineExtension,
      LinkExtension.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }),
    ],
    content: blocksToHtml(value),
    onUpdate: ({ editor }) => onChange(htmlToBlocks(editor.getHTML())),
    onSelectionUpdate: () => setTick(t => t + 1),
    onTransaction: () => setTick(t => t + 1),
    editorProps: { attributes: { class: 'arthouse-prose' } },
  });

  if (!editor) return <div style={{ minHeight: 200, background: 'rgba(255,255,255,0.02)' }} />;

  const run = (fn: () => void) => { fn(); setTick(t => t + 1); };

  const addLink = () => {
    if (editor.isActive('link')) { editor.chain().focus().unsetLink().run(); return; }
    const url = prompt('Enter link URL', 'https://');
    if (url) editor.chain().focus().setLink({ href: url }).run();
  };

  const btn = (icon: React.ReactNode, onClick: () => void, title: string, active = false) => (
    <button key={title} type="button" onMouseDown={e => e.preventDefault()} onClick={onClick} title={title}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, background: active ? 'rgba(45,95,232,0.55)' : 'transparent', border: 'none', cursor: 'pointer', color: active ? '#EDE6D6' : '#9BA0AC', borderRadius: 2 }}>
      {icon}
    </button>
  );

  return (
    <div style={{ border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, overflow: 'hidden', position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '6px 8px', background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid rgba(255,255,255,0.06)', flexWrap: 'wrap' }}>
        {btn(<Bold size={13} />, () => run(() => editor.chain().focus().toggleBold().run()), 'Bold', editor.isActive('bold'))}
        {btn(<Italic size={13} />, () => run(() => editor.chain().focus().toggleItalic().run()), 'Italic', editor.isActive('italic'))}
        {btn(<Underline size={13} />, () => run(() => editor.chain().focus().toggleUnderline().run()), 'Underline', editor.isActive('underline'))}
        {btn(<Strikethrough size={13} />, () => run(() => editor.chain().focus().toggleStrike().run()), 'Strikethrough', editor.isActive('strike'))}
        <span style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
        {btn(<Heading2 size={13} />, () => run(() => editor.chain().focus().toggleHeading({ level: 2 }).run()), 'Heading', editor.isActive('heading', { level: 2 }))}
        {btn(<Heading3 size={13} />, () => run(() => editor.chain().focus().toggleHeading({ level: 3 }).run()), 'Sub-heading', editor.isActive('heading', { level: 3 }))}
        {btn(<Quote size={13} />, () => run(() => editor.chain().focus().toggleBlockquote().run()), 'Quote', editor.isActive('blockquote'))}
        {btn(<ListIcon size={13} />, () => run(() => editor.chain().focus().toggleBulletList().run()), 'Bullet list', editor.isActive('bulletList'))}
        {btn(<ListOrdered size={13} />, () => run(() => editor.chain().focus().toggleOrderedList().run()), 'Numbered list', editor.isActive('orderedList'))}
        <span style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
        {btn(<Link2 size={13} />, addLink, 'Insert link', editor.isActive('link'))}
        {btn(<X size={13} />, () => run(() => editor.chain().focus().unsetAllMarks().run()), 'Clear formatting')}
      </div>
      <div style={{ position: 'relative' }}>
        <EditorContent editor={editor} />
        {editor.isEmpty && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', padding: '12px 14px', color: 'rgba(237,230,214,0.25)', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif", lineHeight: 1.7 }}>
            {placeholder}
          </div>
        )}
      </div>
      <style>{`
        .arthouse-prose { min-height: 200px; max-height: 480px; overflow: auto; padding: 12px 14px; background: rgba(255,255,255,0.02); color: #9BA0AC; font-size: 13px; font-family: 'Hanken Grotesk', sans-serif; outline: none; line-height: 1.7; }
        .arthouse-prose:focus { outline: none; }
        .arthouse-prose p { margin: 0 0 10px; }
        .arthouse-prose h2 { font-family: 'Syne', sans-serif; font-size: 17px; color: #EDE6D6; margin: 18px 0 8px; letter-spacing: -0.01em; }
        .arthouse-prose h3 { font-family: 'Syne', sans-serif; font-size: 15px; color: #EDE6D6; margin: 16px 0 6px; }
        .arthouse-prose blockquote { border-left: 2px solid #E8362F; margin: 12px 0; padding: 4px 0 4px 14px; color: rgba(237,230,214,0.7); font-style: italic; }
        .arthouse-prose ul, .arthouse-prose ol { margin: 0 0 10px; padding-left: 20px; }
        .arthouse-prose li { margin: 0 0 4px; }
        .arthouse-prose a { color: #EDE6D6; text-decoration: underline; }
      `}</style>
    </div>
  );
}

function HeroImageUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError('Image exceeds 10MB limit'); return; }
    setUploading(true);
    setError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const ext = file.name.split('.').pop();
      const filePath = `${user?.id || 'anon'}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('articles').upload(filePath, file);
      if (upErr) throw upErr;
      const { data: { publicUrl } } = supabase.storage.from('articles').getPublicUrl(filePath);
      onChange(publicUrl);
    } catch (err: any) {
      setError(err?.message || 'Upload failed');
    }
    setUploading(false);
  };

  return (
    <div>
      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
      {value ? (
        <div style={{ position: 'relative', borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(155,160,172,0.3)' }}>
          <img src={value} alt="" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', display: 'block' }} />
          <div style={{ position: 'absolute', bottom: 8, right: 8, display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: 'rgba(17,17,17,0.85)', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', color: '#EDE6D6', fontSize: 10, fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
              <UploadIcon size={11} /> Replace
            </button>
            <button type="button" onClick={() => onChange('')} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: 'rgba(224,85,85,0.85)', border: 'none', cursor: 'pointer', color: '#EDE6D6', fontSize: 10, fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
              <Trash2 size={11} /> Remove
            </button>
          </div>
        </div>
      ) : (
        <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${error ? 'rgba(224,85,85,0.5)' : 'rgba(155,160,172,0.3)'}`, padding: '28px 20px', textAlign: 'center', cursor: 'pointer', borderRadius: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: error ? '#f0a5a5' : 'rgba(237,230,214,0.5)', marginBottom: 4 }}>
            <ImageIcon size={14} /> {uploading ? 'Uploading...' : 'Upload hero image'}
          </div>
          <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.2)' }}>Click to browse · JPG, PNG, WebP · Max 10MB</div>
        </div>
      )}
    </div>
  );
}

function CollectionCoverUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError('Image exceeds 10MB limit'); return; }
    setUploading(true);
    setError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const ext = file.name.split('.').pop();
      const filePath = `${user?.id || 'anon'}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('collections').upload(filePath, file);
      if (upErr) throw upErr;
      const { data: { publicUrl } } = supabase.storage.from('collections').getPublicUrl(filePath);
      onChange(publicUrl);
    } catch (err: any) {
      setError(err?.message || 'Upload failed');
    }
    setUploading(false);
  };

  return (
    <div>
      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
      {value ? (
        <div style={{ position: 'relative', borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(155,160,172,0.3)', aspectRatio: '2 / 3', maxWidth: 200, background: '#050505' }}>
          <img src={value} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          <div style={{ position: 'absolute', bottom: 8, right: 8, display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: 'rgba(17,17,17,0.85)', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', color: '#EDE6D6', fontSize: 10, fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
              <UploadIcon size={11} /> Replace
            </button>
            <button type="button" onClick={() => onChange('')} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: 'rgba(224,85,85,0.85)', border: 'none', cursor: 'pointer', color: '#EDE6D6', fontSize: 10, fontWeight: 600, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
              <Trash2 size={11} /> Remove
            </button>
          </div>
        </div>
      ) : (
        <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${error ? 'rgba(224,85,85,0.5)' : 'rgba(155,160,172,0.3)'}`, padding: '28px 20px', textAlign: 'center', cursor: 'pointer', borderRadius: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: error ? '#f0a5a5' : 'rgba(237,230,214,0.5)', marginBottom: 4 }}>
            <ImageIcon size={14} /> {uploading ? 'Uploading...' : 'Upload collection cover'}
          </div>
          <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.2)' }}>Click to browse · JPG, PNG, WebP · Max 10MB</div>
        </div>
      )}
    </div>
  );
}

export function FirstDraftTab() {
  const [articles, setArticles] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [films, setFilms] = useState<FilmType[]>([]);
  const [subscribers, setSubscribers] = useState<any[]>([]);
  const [issues, setIssues] = useState<any[]>([]);
  const [editingIssue, setEditingIssue] = useState<any | null>(null);
  const [issueSaving, setIssueSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const isMobile = useIsMobile();
  const [section, setSection] = useState<'articles' | 'newsletter'>('articles');
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const load = async () => {
    const supabase = await supabasePromise;
    const { data } = await (supabase.from('articles') as any).select('*').order('created_at', { ascending: false });
    if (data) setArticles(data);
    const { data: subs } = await (supabase.from('newsletter_subscribers') as any)
      .select('*').order('subscribed_at', { ascending: false });
    if (subs) setSubscribers(subs);
    const { data: iss } = await (supabase.from('newsletter_issues') as any)
      .select('*').order('created_at', { ascending: false });
    if (iss) setIssues(iss);
    const all = await getAllFilms();
    setFilms(all);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    setErrorMsg('');
    const supabase = await supabasePromise;
    const body = {
      title: editing.title, subtitle: editing.subtitle, type: editing.type, author: editing.author,
      body: editing.body, hero_image: editing.hero_image, featured: editing.featured,
      issue: editing.issue, read_time: estimateReadTime(editing.body || []), related_film_id: editing.related_film_id || null,
      published: editing.published,
    };
    let error: any = null;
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

  const ARTICLE_TYPES = ['Essay', 'Review', 'Interview', 'Filmmaker Spotlight'];
  const NEW_ARTICLE = { title: '', subtitle: '', type: 'Essay', author: 'Arthouse Editorial', body: [], hero_image: '', featured: false, issue: 1, read_time: '', related_film_id: null, published: false };
  const NEW_ISSUE = { title: '', body: [], hero_image: '' };

  if (editing) {
    return (
      <div>
        <button onClick={() => setEditing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0, marginBottom: 20 }}>← Back to The First Draft</button>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 20 }}>{editing.id ? 'Edit Article' : 'New Article'}</h2>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr', gap: 24 }}>
          <div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Title</label>
              <input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} style={{ width: '100%', padding: '10px 14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 16, fontWeight: 700, fontFamily: "'Syne', sans-serif",  borderRadius: 2 }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Subtitle</label>
              <input value={editing.subtitle || ''} onChange={e => setEditing({ ...editing, subtitle: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', display: 'block' }}>Body</label>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#E8362F', fontFamily: "'Hanken Grotesk', sans-serif" }}><Clock size={10} /> {estimateReadTime(editing.body || [])} · live</span>
              </div>
              <RichTextEditor key={editing.id || 'new'} value={editing.body || []} onChange={paras => setEditing({ ...editing, body: paras })} placeholder="Write the article body here..." />
            </div>
          </div>
          <div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Type</label>
              <select value={editing.type} onChange={e => setEditing({ ...editing, type: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }}>
                {ARTICLE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Author</label>
              <input value={editing.author || ''} onChange={e => setEditing({ ...editing, author: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Issue #</label>
              <input type="number" value={editing.issue || 1} onChange={e => setEditing({ ...editing, issue: parseInt(e.target.value) || 1 })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Hero Image</label>
              <HeroImageUpload value={editing.hero_image || ''} onChange={url => setEditing({ ...editing, hero_image: url })} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Related Film</label>
              <FilmSearchInput films={films} value={editing.related_film_id} onChange={id => setEditing({ ...editing, related_film_id: id })} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(237,230,214,0.5)', marginBottom: 12 }}>
              <Checkbox checked={editing.featured || false} onChange={v => setEditing({ ...editing, featured: v })} /> Featured article
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(237,230,214,0.5)', marginBottom: 20 }}>
              <Checkbox checked={editing.published || false} onChange={v => setEditing({ ...editing, published: v })} /> Published
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={save} disabled={!editing.title.trim() || saving} style={{ flex: 1, padding: '10px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
                {saving ? 'Saving...' : 'Save Article'}
              </button>
              <button onClick={() => setEditing(null)} style={{ padding: '10px 18px', background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', color: 'rgba(237,230,214,0.5)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>Cancel</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (editingIssue) {
    return (
      <div>
        <button onClick={() => setEditingIssue(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0, marginBottom: 20 }}>← Back to The First Draft</button>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 20 }}>{editingIssue.id ? 'Edit Issue' : 'New Issue'}</h2>
        <div style={{ maxWidth: 600 }}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Title</label>
            <input value={editingIssue.title} onChange={e => setEditingIssue({ ...editingIssue, title: e.target.value })} style={{ width: '100%', padding: '10px 14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 16, fontWeight: 700, fontFamily: "'Syne', sans-serif",  borderRadius: 2 }} />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Body</label>
            <RichTextEditor key={`issue-${editingIssue.id || 'new'}`} value={editingIssue.body || []} onChange={paras => setEditingIssue({ ...editingIssue, body: paras })} placeholder="Write the issue body here..." />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Hero Image</label>
            <HeroImageUpload value={editingIssue.hero_image || ''} onChange={url => setEditingIssue({ ...editingIssue, hero_image: url })} />
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button onClick={saveIssue} disabled={!editingIssue.title.trim() || issueSaving} style={{ padding: '10px 24px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
              {issueSaving ? 'Saving...' : 'Save Issue'}
            </button>
            <button onClick={() => setEditingIssue(null)} style={{ padding: '10px 24px', background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', color: 'rgba(237,230,214,0.5)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>Cancel</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>The First Draft</h2>
          <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', margin: 0 }}>{articles.length} articles · {issues.length} issues · {subscribers.length} subscribers</p>
        </div>
        <button onClick={() => setEditing(NEW_ARTICLE)}
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
          <Plus size={14} /> New Article
        </button>
      </div>

      {errorMsg && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(224,85,85,0.12)', border: '1px solid rgba(224,85,85,0.4)', color: '#f0a5a5', fontSize: 12, borderRadius: 2 }}>{errorMsg}</div>
      )}

      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid rgba(155,160,172,0.3)', marginBottom: 24 }}>
        <button onClick={() => setSection('articles')} style={{ padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, fontWeight: section === 'articles' ? 700 : 400, letterSpacing: '0.1em', textTransform: 'uppercase', color: section === 'articles' ? '#EDE6D6' : 'rgba(237,230,214,0.4)', borderBottom: section === 'articles' ? '2px solid #E8362F' : '2px solid transparent' }}>Articles</button>
        <button onClick={() => setSection('newsletter')} style={{ padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, fontWeight: section === 'newsletter' ? 700 : 400, letterSpacing: '0.1em', textTransform: 'uppercase', color: section === 'newsletter' ? '#EDE6D6' : 'rgba(237,230,214,0.4)', borderBottom: section === 'newsletter' ? '2px solid #E8362F' : '2px solid transparent' }}>Newsletter</button>
      </div>

      {loading ? (
        <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading...</div>
      ) : section === 'articles' ? (
        articles.length === 0 ? (
          <div style={{ border: '1px dashed rgba(155,160,172,0.3)', padding: '60px 40px', textAlign: 'center', borderRadius: 2 }}>
            <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.2)', marginBottom: 12 }}>No articles yet</div>
            <button onClick={() => setEditing(NEW_ARTICLE)}
              style={{ padding: '8px 18px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
              Write your first article
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {articles.map(article => (
              <div key={article.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, cursor: 'pointer' }}
                onClick={() => setEditing(article)}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{article.title}</div>
                  <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{article.type} · Issue {article.issue} · {article.author}</div>
                </div>
                <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', fontFamily: "'IBM Plex Mono', monospace", background: article.published ? 'rgba(45,95,232,0.15)' : 'rgba(237,230,214,0.08)', color: article.published ? '#2D5FE8' : 'rgba(237,230,214,0.4)', borderRadius: 2 }}>{article.published ? 'Published' : 'Draft'}</span>
                {article.featured && <Star size={13} color="#E8362F" />}
                <span onClick={e => { e.stopPropagation(); if (confirm('Delete this article?')) deleteArticle(article.id); }} style={{ cursor: 'pointer', color: 'rgba(155,160,172,0.5)' }}><Trash2 size={13} /></span>
              </div>
            ))}
          </div>
        )
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 24 }}>
          <div>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Subscribers</div>
            {subscribers.length === 0 ? (
              <div style={{ border: '1px dashed rgba(155,160,172,0.3)', padding: '40px', textAlign: 'center', borderRadius: 2 }}>
                <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.2)' }}>No subscribers yet</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {subscribers.map(sub => (
                  <div key={sub.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                    <Mail size={12} color="rgba(155,160,172,0.45)" />
                    <span style={{ fontSize: 12, flex: 1 }}>{sub.email}</span>
                    <span style={{ fontSize: 9, color: 'rgba(237,230,214,0.3)' }}>{new Date(sub.subscribed_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', fontWeight: 600 }}>Issues</div>
              <button onClick={() => setEditingIssue(NEW_ISSUE)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: '#E8362F', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", padding: 0 }}>
                <Plus size={12} /> New Issue
              </button>
            </div>
            {issues.length === 0 ? (
              <div style={{ border: '1px dashed rgba(155,160,172,0.3)', padding: '40px', textAlign: 'center', borderRadius: 2 }}>
                <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.2)', marginBottom: 8 }}>No issues yet</div>
                <button onClick={() => setEditingIssue(NEW_ISSUE)} style={{ padding: '6px 14px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
                  Create your first issue
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {issues.map(issue => (
                  <div key={issue.id} onClick={() => setEditingIssue(issue)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, cursor: 'pointer' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{issue.title}</div>
                      <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{new Date(issue.created_at).toLocaleDateString()} · {issue.sent_at ? 'Sent' : 'Draft'}</div>
                    </div>
                    {issue.sent_at ? <Send size={12} color="#E8362F" /> : <span style={{ fontSize: 9, padding: '2px 6px', background: 'rgba(237,230,214,0.08)', color: 'rgba(237,230,214,0.4)', borderRadius: 2 }}>Draft</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Films Tab ────────────────────────────────────────────────────────────────

export function FilmsTab({ onUpload }: { onUpload?: () => void } = {}) {
  const [films, setFilms] = useState<FilmType[]>([]);
  const [editing, setEditing] = useState<FilmType | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  const load = async () => {
    const all = await getAdminFilms();
    setFilms(all);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (e: React.MouseEvent, id: number, title: string) => {
    e.stopPropagation();
    if (!confirm(`Delete film "${title}"? This cannot be undone.`)) return;
    const { error } = await deleteFilm(id);
    if (error) {
      alert(error);
    } else {
      load();
    }
  };

  const filtered = films.filter(f =>
    f.title.toLowerCase().includes(q.toLowerCase()) ||
    f.director?.toLowerCase().includes(q.toLowerCase())
  );

  if (editing) {
    return (
      <div>
        <button onClick={() => setEditing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0, marginBottom: 20 }}>← Back to Films</button>
        <FilmWizard mode="admin" filmId={editing.id} onPublished={() => { setEditing(null); load(); }} />
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Films</h2>
          <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', margin: 0 }}>Browse and edit all films in the database — click any film to open the editing wizard</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {onUpload && (
            <button onClick={onUpload} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 20px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2, flexShrink: 0 }}>
              <UploadIcon size={14} /> Upload film
            </button>
          )}
          <div style={{ position: 'relative', width: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9BA0AC' }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search films..." style={{ width: '100%', padding: '9px 12px 9px 34px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {filtered.map(film => (
            <div key={film.id} onClick={() => setEditing(film)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, cursor: 'pointer' }}>
              <div style={{ width: 36, height: 36, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                <img src={film.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{film.title}</div>
                <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{film.year} · {film.director} · {film.genres?.[0] || ''}</div>
              </div>
              {film.arthouse && <Star size={12} color="#E8362F" />}
              <span style={{ fontSize: 9, padding: '2px 8px', background: 'rgba(255,255,255,0.06)', color: 'rgba(237,230,214,0.4)', borderRadius: 2 }}>{film.status || 'draft'}</span>
              <button onClick={e => handleDelete(e, film.id, film.title)} title={`Delete ${film.title}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, background: 'transparent', border: '1px solid rgba(232,54,47,0.34)', color: '#E8362F', cursor: 'pointer', borderRadius: 2 }}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          {filtered.length === 0 && <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.2)', textAlign: 'center', padding: 40 }}>No films match your search</div>}
        </div>
      )}
    </div>
  );
}

// ─── Creators Tab ─────────────────────────────────────────────────────────────

export function CreatorsTab() {
  const [applications, setApplications] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<number | null>(null);
  const [tab, setTab] = useState<'pending' | 'approved'>('pending');
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const load = async () => {
    const supabase = await supabasePromise;
    const { data: apps } = await (supabase.from('creator_applications') as any)
      .select('*').order('created_at', { ascending: false });
    if (apps) setApplications(apps);
    const { data: profs } = await (supabase.from('profiles') as any)
      .select('id, display_name, email, is_creator, created_at')
      .eq('is_creator', true)
      .order('created_at', { ascending: false });
    if (profs) setProfiles(profs);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleDecision = async (id: number, decision: 'approved' | 'rejected') => {
    setProcessing(id);
    const res = await fetch('/api/admin/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: id, decision }),
    });
    if (!res.ok) {
      try {
        const err = await res.json();
        console.error('application decision failed:', err?.error || res.status);
      } catch { /* noop */ }
    }
    setProcessing(null);
    load();
  };

  if (loading) return <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading...</div>;

  const pending = applications.filter(a => a.status === 'pending');
  const reviewed = applications.filter(a => a.status !== 'pending');

  return (
    <div>
      <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Creator Management</h2>
      <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', marginBottom: 24 }}>
        {pending.length} pending applications · {profiles.length} active creators
      </p>

      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {['pending', 'approved'].map(t => (
          <button key={t} onClick={() => setTab(t as any)}
            style={{ padding: '10px 20px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, fontWeight: tab === t ? 700 : 400, letterSpacing: '0.12em', textTransform: 'uppercase', color: tab === t ? '#EDE6D6' : 'rgba(237,230,214,0.35)', borderBottom: tab === t ? '2px solid #E8362F' : '2px solid transparent', marginBottom: -1 }}>
            {t === 'pending' ? `Pending (${pending.length})` : `Reviewed (${reviewed.length})`}
          </button>
        ))}
      </div>

      {tab === 'pending' ? (
        pending.length === 0 ? (
          <div style={{ border: '1px dashed rgba(155,160,172,0.3)', padding: '60px 40px', textAlign: 'center', borderRadius: 2 }}>
            <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.2)' }}>No pending applications</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pending.map(app => (
              <div key={app.id} style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{app.name || 'Unknown'}</div>
                    <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{app.email} · {new Date(app.created_at).toLocaleDateString()}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => handleDecision(app.id, 'approved')} disabled={processing === app.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'rgba(155,160,172,0.15)', border: '1px solid rgba(155,160,172,0.3)', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#E8362F', borderRadius: 2 }}>
                      <Check size={12} /> Approve
                    </button>
                    <button onClick={() => handleDecision(app.id, 'rejected')} disabled={processing === app.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#e05555', borderRadius: 2 }}>
                      <X size={12} /> Reject
                    </button>
                  </div>
                </div>
                {app.bio && <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)', lineHeight: 1.5, marginBottom: 6 }}>{app.bio}</div>}
                {app.portfolio && <div style={{ fontSize: 10, color: '#E8362F' }}>Portfolio: {app.portfolio}</div>}
              </div>
            ))}
          </div>
        )
      ) : (
        <div>
          {reviewed.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', marginBottom: 8, fontWeight: 600 }}>Reviewed Applications</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {reviewed.slice(0, 20).map(app => (
                  <div key={app.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                    <span style={{ flex: 1, fontSize: 12 }}>{app.name || 'Unknown'}</span>
                    <span style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{app.email}</span>
                    <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', background: app.status === 'approved' ? 'rgba(45,95,232,0.15)' : 'rgba(155,160,172,0.08)', color: app.status === 'approved' ? '#E8362F' : '#e05555', borderRadius: 2 }}>{app.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', marginBottom: 8, fontWeight: 600 }}>Active Creators ({profiles.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {profiles.map(p => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                  <span style={{ flex: 1, fontSize: 12 }}>{p.display_name || 'Unknown'}</span>
                  <span style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{p.email}</span>
                  <span style={{ padding: '2px 8px', fontSize: 9, background: 'rgba(155,160,172,0.15)', color: '#9BA0AC', borderRadius: 2 }}>Creator</span>
                </div>
              ))}
              {profiles.length === 0 && <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.2)', textAlign: 'center', padding: 20 }}>No creators yet</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Submissions Tab ──────────────────────────────────────────────────────────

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

export function SubmissionsTab() {
  const [rows, setRows] = useState<SubmissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pending' | 'reviewed'>('pending');
  const [processing, setProcessing] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState<SubmissionRow | null>(null);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [rejectForm, setRejectForm] = useState({ reason: '', notes: '', requiredChanges: '' });
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const load = async () => {
    const supabase = await supabasePromise;
    const { data } = await (supabase.from('submissions') as any)
      .select('*, films(id,title,status,poster_url,video_url), submitter:profiles!submissions_submitter_id_fkey(display_name)')
      .order('created_at', { ascending: false });
    if (data) setRows(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const approve = async (id: number, filmId: number) => {
    setProcessing(id);
    const supabase = await supabasePromise;
    const { data: { user } } = await supabase.auth.getUser();
    await (supabase.from('films') as any).update({ status: 'approved' }).eq('id', filmId);
    await (supabase.from('submissions') as any)
      .update({ status: 'approved', reviewer_id: user?.id, reviewed_at: new Date().toISOString() })
      .eq('id', id);
    setProcessing(null);
    load();
  };

  const publish = async (id: number, filmId: number) => {
    setProcessing(id);
    const supabase = await supabasePromise;
    await (supabase.from('films') as any)
      .update({ status: 'published', published_at: new Date().toISOString() })
      .eq('id', filmId);
    await (supabase.from('submissions') as any)
      .update({ reviewed_at: new Date().toISOString() })
      .eq('id', id);
    setProcessing(null);
    load();
  };

  const submitReject = async (id: number, filmId: number) => {
    setProcessing(id);
    const supabase = await supabasePromise;
    const { data: { user } } = await supabase.auth.getUser();
    const changes = rejectForm.requiredChanges.split(',').map(s => s.trim()).filter(Boolean);
    await (supabase.from('films') as any).update({ status: 'rejected' }).eq('id', filmId);
    await (supabase.from('submissions') as any)
      .update({
        status: 'rejected',
        reviewer_id: user?.id,
        reviewed_at: new Date().toISOString(),
        rejection_reason: rejectForm.reason || 'Changes required',
        rejection_notes: rejectForm.notes || '',
        required_changes: changes,
      })
      .eq('id', id);
    setRejecting(null);
    setRejectForm({ reason: '', notes: '', requiredChanges: '' });
    setProcessing(null);
    load();
  };

  if (reviewing) {
    return (
      <div>
        <button onClick={() => setReviewing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0, marginBottom: 20 }}>← Back to Submissions</button>
        <FilmWizard mode="admin" filmId={reviewing.film_id} onPublished={() => { setReviewing(null); load(); }} />
      </div>
    );
  }

  if (loading) return <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading...</div>;

  const pending = rows.filter(r => r.status === 'pending');
  const reviewed = rows.filter(r => r.status !== 'pending');

  return (
    <div>
      <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Film Submissions</h2>
      <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', marginBottom: 24 }}>
        {pending.length} pending submissions · {reviewed.length} reviewed
      </p>

      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {['pending', 'reviewed'].map(t => (
          <button key={t} onClick={() => setTab(t as any)}
            style={{ padding: '10px 20px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, fontWeight: tab === t ? 700 : 400, letterSpacing: '0.12em', textTransform: 'uppercase', color: tab === t ? '#EDE6D6' : 'rgba(237,230,214,0.35)', borderBottom: tab === t ? '2px solid #E8362F' : '2px solid transparent', marginBottom: -1 }}>
            {t === 'pending' ? `Pending (${pending.length})` : `Reviewed (${reviewed.length})`}
          </button>
        ))}
      </div>

      {tab === 'pending' ? (
        pending.length === 0 ? (
          <div style={{ border: '1px dashed rgba(155,160,172,0.3)', padding: '60px 40px', textAlign: 'center', borderRadius: 2 }}>
            <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.2)' }}>No pending submissions</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pending.map(row => {
              const hasMedia = !!(row.films?.video_url);
              return (
                <div key={row.id} style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 36, height: 36, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                        <img src={row.films?.poster_url || '/assets/images/portraits/placeholder.webp'} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{row.films?.title || `Film #${row.film_id}`}</div>
                        <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{row.submitter?.display_name || 'Unknown creator'} · {new Date(row.created_at).toLocaleDateString()}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', background: hasMedia ? 'rgba(45,95,232,0.15)' : 'rgba(155,160,172,0.08)', color: hasMedia ? '#E8362F' : '#e05555', borderRadius: 2 }}>{hasMedia ? 'Media ready' : 'No media'}</span>
                      <button onClick={() => setReviewing(row)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(255,255,255,0.12)', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#EDE6D6', borderRadius: 2 }}>
                        <Eye size={12} /> Review
                      </button>
                      <button onClick={() => approve(row.id, row.film_id)} disabled={processing === row.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'rgba(155,160,172,0.15)', border: '1px solid rgba(155,160,172,0.3)', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#E8362F', borderRadius: 2 }}>
                        <Check size={12} /> Approve
                      </button>
                      <button onClick={() => { setRejecting(rejecting === row.id ? null : row.id); setRejectForm({ reason: '', notes: '', requiredChanges: '' }); }} disabled={processing === row.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#e05555', borderRadius: 2 }}>
                        <X size={12} /> Reject
                      </button>
                    </div>
                  </div>
                  {rejecting === row.id && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10, padding: 12, background: 'rgba(224,85,85,0.04)', border: '1px solid rgba(224,85,85,0.15)', borderRadius: 2 }}>
                      <input value={rejectForm.reason} onChange={e => setRejectForm({ ...rejectForm, reason: e.target.value })} placeholder="Rejection reason" style={{ gridColumn: '1 / -1', padding: '8px 10px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
                      <textarea value={rejectForm.notes} onChange={e => setRejectForm({ ...rejectForm, notes: e.target.value })} placeholder="Notes to the creator" rows={3} style={{ gridColumn: '1 / -1', padding: '8px 10px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2, resize: 'vertical' }} />
                      <input value={rejectForm.requiredChanges} onChange={e => setRejectForm({ ...rejectForm, requiredChanges: e.target.value })} placeholder="Required changes (comma-separated)" style={{ gridColumn: '1 / -1', padding: '8px 10px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button onClick={() => setRejecting(null)} style={{ padding: '6px 14px', background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: 'rgba(237,230,214,0.6)', borderRadius: 2 }}>Cancel</button>
                        <button onClick={() => submitReject(row.id, row.film_id)} disabled={processing === row.id} style={{ padding: '6px 14px', background: '#E8362F', border: 'none', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#050505', borderRadius: 2 }}>Reject Film</button>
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
            <div style={{ border: '1px dashed rgba(155,160,172,0.3)', padding: '60px 40px', textAlign: 'center', borderRadius: 2 }}>
              <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.2)' }}>No reviewed submissions yet</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {reviewed.map(row => (
                <div key={row.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                  <span style={{ flex: 1, fontSize: 12 }}>{row.films?.title || `Film #${row.film_id}`}</span>
                  <span style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{row.submitter?.display_name || 'Unknown'} · {row.reviewed_at ? new Date(row.reviewed_at).toLocaleDateString() : ''}</span>
                  <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', textTransform: 'uppercase', background: row.status === 'approved' ? 'rgba(45,95,232,0.15)' : 'rgba(155,160,172,0.08)', color: row.status === 'approved' ? '#E8362F' : '#e05555', borderRadius: 2 }}>{row.status}</span>
                  <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', background: 'rgba(255,255,255,0.06)', color: 'rgba(237,230,214,0.4)', borderRadius: 2 }}>{row.films?.status || '—'}</span>
                  {row.status === 'approved' && row.films?.status === 'approved' && (
                    <button onClick={() => publish(row.id, row.film_id)} disabled={processing === row.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: '#E8362F', border: 'none', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#050505', borderRadius: 2 }}>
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

// ─── Upload Film Tab ──────────────────────────────────────────────────────────

export function UploadFilmTab({ films }: { films: FilmType[] }) {
  const [resetKey, setResetKey] = useState(0);
  const isMobile = useIsMobile();
  const originals = films.filter(f => f.arthouse);

  return (
    <div>
      <FilmWizard key={resetKey} mode="admin" onPublished={() => setTimeout(() => setResetKey(k => k + 1), 500)} />
      {originals.length > 0 && (
        <div style={{ marginTop: 40 }}>
          <div style={{ fontSize: 11, letterSpacing: '0.14em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>Previously Published</div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
            {originals.map(film => (
              <div key={film.id} style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, padding: '16px' }}>
                <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                  <div style={{ width: 48, height: 64, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                    <img src={film.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>{film.title}</div>
                    <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.4)' }}>{film.year} · {film.director}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Film Search Input ────────────────────────────────────────────────────────

function FilmSearchInput({ films, value, onChange, placeholder }: { films: FilmType[]; value: number | null; onChange: (id: number | null) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const selected = films.find(f => f.id === value);
  const filtered = films.filter(f => f.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <div style={{ position: 'relative' }}>
      <div onClick={() => setOpen(!open)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', cursor: 'pointer', borderRadius: 2, fontSize: 13, color: selected ? '#EDE6D6' : 'rgba(237,230,214,0.3)' }}>
        {selected ? <><Film size={13} color="#E8362F" /> {selected.title} <span style={{ color: '#9BA0AC', fontSize: 11 }}>({selected.year})</span></> : <span>{placeholder || 'Select film...'}</span>}
      </div>
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50, marginTop: 4, background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2, maxHeight: 280, overflow: 'auto' }}>
          <div style={{ padding: '8px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search..." style={{ width: '100%', padding: '6px 10px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
          </div>
          {filtered.map(f => (
            <div key={f.id} onClick={() => { onChange(f.id); setOpen(false); setQ(''); }} style={{ padding: '8px 12px', cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8, background: f.id === value ? 'rgba(45,95,232,0.12)' : 'transparent', color: f.id === value ? '#EDE6D6' : 'rgba(237,230,214,0.7)' }}>
              <Film size={12} color="#E8362F" /> {f.title} <span style={{ color: '#9BA0AC', fontSize: 10 }}>{f.year}</span>
            </div>
          ))}
          {filtered.length === 0 && <div style={{ padding: '12px', fontSize: 11, color: 'rgba(237,230,214,0.3)', textAlign: 'center' }}>No films found</div>}
        </div>
      )}
    </div>
  );
}

// ─── Homepage Sections Tab (editorial_sections) ───────────────────────────────

interface SectionDraft {
  id: number | null;
  key: string;
  title: string;
  eyebrow: string;
  source: 'curated' | 'algorithm';
  section_type: 'row' | 'themes' | 'director';
  meta: any;
  film_ids: number[];
  enabled: boolean;
  sort_order: number;
}

const sectionInput: React.CSSProperties = { width: '100%', maxWidth: 480, padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2, boxSizing: 'border-box' };
const sectionTextarea: React.CSSProperties = { ...sectionInput, resize: 'vertical', lineHeight: 1.5, maxWidth: 480 };
const miniInput: React.CSSProperties = { flex: 1, padding: '7px 10px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 };

function FilmPicker({ label, ids, onIds, films }: { label: string; ids: number[]; onIds: (ids: number[]) => void; films: FilmType[] }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 8 }}>{label}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {ids.map(id => {
          const f = films.find(x => x.id === id);
          return (
            <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(155,160,172,0.15)', border: '1px solid rgba(155,160,172,0.35)', padding: '4px 8px', fontSize: 11, color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
              {f?.title || `Film #${id}`}
              <button onClick={() => onIds(ids.filter(x => x !== id))} title="Remove" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', padding: 0, display: 'inline-flex' }}><X size={11} /></button>
            </span>
          );
        })}
        {ids.length === 0 && <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.25)', fontFamily: "'Hanken Grotesk', sans-serif" }}>No films yet</span>}
      </div>
      <div style={{ maxWidth: 320 }}>
        <FilmSearchInput films={films} value={null} onChange={(id) => { if (id && !ids.includes(id)) onIds([...ids, id]); }} placeholder="+ Add film" />
      </div>
    </div>
  );
}

function ThemesEditor({ section, onChange, films }: { section: SectionDraft; onChange: (s: SectionDraft) => void; films: FilmType[] }) {
  const themes: any[] = section.meta.themes || [];
  const setThemes = (t: any[]) => onChange({ ...section, meta: { ...section.meta, themes: t } });
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', fontFamily: "'Hanken Grotesk', sans-serif" }}>Themes (tabs)</span>
        <button onClick={() => setThemes([...themes, { title: '', description: '', film_ids: [] }])} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: '1px dashed rgba(255,255,255,0.2)', color: 'rgba(237,230,214,0.6)', padding: '5px 10px', fontSize: 11, cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}><Plus size={11} /> Add theme</button>
      </div>
      {themes.map((t: any, i: number) => (
        <div key={i} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, padding: 12, marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <input value={t.title || ''} onChange={e => setThemes(themes.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} placeholder="Theme title" style={miniInput} />
            <button onClick={() => setThemes(themes.filter((_, j) => j !== i))} title="Remove theme" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', display: 'inline-flex' }}><Trash2 size={13} /></button>
          </div>
          <textarea value={t.description || ''} onChange={e => setThemes(themes.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} placeholder="Theme description" rows={2} style={{ ...sectionTextarea, maxWidth: '100%' }} />
          <div style={{ marginTop: 8 }}>
            <FilmPicker label="Films" ids={t.film_ids || []} onIds={ids => setThemes(themes.map((x, j) => j === i ? { ...x, film_ids: ids } : x))} films={films} />
          </div>
        </div>
      ))}
      {themes.length === 0 && <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)', fontFamily: "'Hanken Grotesk', sans-serif" }}>No themes yet — add one to show the "Because You Connected" section.</div>}
    </div>
  );
}

export function HomepageTab({ films }: { films: FilmType[] }) {
  const [sections, setSections] = useState<SectionDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [saved, setSaved] = useState(false);
  const isMobile = useIsMobile();
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const patch = (key: string, upd: (s: SectionDraft) => SectionDraft) =>
    setSections(prev => prev.map(s => s.key === key ? upd(s) : s));

  useEffect(() => {
    (async () => {
      const supabase = await supabasePromise;
      const { data } = await (supabase.from('editorial_sections') as any).select('*').order('sort_order');
      if (data && data.length > 0) {
        setSections(data.map((r: any) => ({
          id: r.id,
          key: r.key,
          title: r.title,
          eyebrow: r.eyebrow || '',
          source: r.source === 'algorithm' ? 'algorithm' : 'curated',
          section_type: (r.section_type === 'themes' || r.section_type === 'director' ? r.section_type : 'row'),
          meta: r.meta || {},
          film_ids: r.film_ids || [],
          enabled: r.enabled,
          sort_order: r.sort_order,
        })));
      }
      setLoading(false);
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    setErrorMsg('');
    const supabase = await supabasePromise;
    try {
      for (const s of sections) {
        const payload = { key: s.key, title: s.title, eyebrow: s.eyebrow, source: s.source, section_type: s.section_type, meta: s.meta, film_ids: s.film_ids, enabled: s.enabled, sort_order: s.sort_order };
        if (s.id) {
          const { error } = await (supabase.from('editorial_sections') as any).update(payload).eq('id', s.id);
          if (error) throw error;
        } else {
          const { error } = await (supabase.from('editorial_sections') as any).insert(payload);
          if (error) throw error;
        }
      }
      clearCache();
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err: any) {
      console.error('Failed to save sections:', err);
      setErrorMsg(err?.message || 'Failed to save changes.');
      setSaving(false);
    }
  };

  const addRow = () => {
    const nextOrder = sections.reduce((m, s) => Math.max(m, s.sort_order || 0), 0) + 1;
    setSections(prev => [...prev, {
      id: null,
      key: `row-${Date.now().toString(36)}`,
      title: '',
      eyebrow: '',
      source: 'curated',
      section_type: 'row',
      meta: {},
      film_ids: [],
      enabled: true,
      sort_order: nextOrder,
    }]);
  };

  const removeSection = async (key: string) => {
    const target = sections.find(s => s.key === key);
    if (!target) return;
    setSections(prev => prev.filter(s => s.key !== key));
    if (target.id) {
      try {
        const supabase = await supabasePromise;
        await (supabase.from('editorial_sections') as any).delete().eq('id', target.id);
        clearCache();
      } catch (err: any) {
        console.error('Failed to delete section:', err);
        setErrorMsg(err?.message || 'Failed to delete section.');
      }
    }
  };

  return (
    <div style={{ padding: isMobile ? '4px' : '24px 32px 40px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 18, fontFamily: "'Syne', sans-serif", fontWeight: 800, color: '#EDE6D6' }}>Homepage Sections</div>
          <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.4)', fontFamily: "'Hanken Grotesk', sans-serif", marginTop: 2 }}>Editorial rails rendered on /dashboard, ordered by sort order</div>
        </div>
        <button onClick={addRow} disabled={saving || loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px dashed rgba(237,230,214,0.3)', color: '#EDE6D6', padding: '9px 18px', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, fontWeight: 700, cursor: 'pointer', borderRadius: 2, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          <Plus size={13} /> Add Row
        </button>
        <button onClick={save} disabled={saving || loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#E8362F', color: '#050505', border: 'none', padding: '9px 18px', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, fontWeight: 700, cursor: 'pointer', borderRadius: 2, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          <Save size={13} /> {saving ? 'Saving…' : saved ? 'Saved' : 'Save All'}
        </button>
      </div>
      {errorMsg && <div style={{ padding: '10px 14px', background: 'rgba(155,160,172,0.15)', border: '1px solid rgba(232,54,47,0.4)', color: '#ff8a9a', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 16 }}>{errorMsg}</div>}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.7s linear infinite' }} />
        </div>
      ) : (
        sections.map(s => (
          <div key={s.key} style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 2, padding: 18, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#E8362F', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 6 }}>{s.section_type === 'director' ? 'Filmmaker Spotlight' : s.section_type} · {s.source === 'algorithm' ? 'ALGORITHM' : 'CURATED'}</div>
                <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Eyebrow (red label)</label>
                <input value={s.eyebrow || ''} onChange={e => patch(s.key, x => ({ ...x, eyebrow: e.target.value }))} style={{ ...sectionInput, marginBottom: 10 }} placeholder="e.g. From the Vault" />
                <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Title</label>
                <input value={s.title} onChange={e => patch(s.key, x => ({ ...x, title: e.target.value }))} style={sectionInput} placeholder="Section title" />
                {s.source === 'algorithm' && (
                  <div style={{ marginTop: 8, fontSize: 11, lineHeight: 1.5, color: '#F2A93B', fontFamily: "'Hanken Grotesk', sans-serif" }}>
                    Algorithm rows must be visibly labeled in the eyebrow — never presented as a curator's pick.
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                {s.section_type !== 'director' && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button onClick={() => patch(s.key, x => ({ ...x, source: 'curated' }))} style={{ padding: '5px 10px', background: s.source === 'curated' ? '#E8362F' : 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2, cursor: 'pointer', color: s.source === 'curated' ? '#050505' : 'rgba(237,230,214,0.6)', fontSize: 11, fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>Curated</button>
                    <button onClick={() => patch(s.key, x => ({ ...x, source: 'algorithm' }))} style={{ padding: '5px 10px', background: s.source === 'algorithm' ? '#E8362F' : 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2, cursor: 'pointer', color: s.source === 'algorithm' ? '#050505' : 'rgba(237,230,214,0.6)', fontSize: 11, fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>Algorithm</button>
                  </div>
                )}
                <span style={{ fontSize: 11, color: s.enabled ? '#E8362F' : 'rgba(237,230,214,0.3)', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif" }}>{s.enabled ? 'LIVE' : 'HIDDEN'}</span>
                <Switch on={s.enabled} onChange={() => patch(s.key, x => ({ ...x, enabled: !x.enabled }))} />
                {s.section_type !== 'director' && (
                  <button onClick={() => removeSection(s.key)} title="Delete row" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, background: 'transparent', border: '1px solid rgba(155,160,172,0.25)', borderRadius: 2, cursor: 'pointer', color: 'rgba(237,230,214,0.4)' }}><Trash2 size={13} /></button>
                )}
              </div>
            </div>

            {s.section_type === 'row' && (
              <FilmPicker label="Films in rail" ids={s.film_ids} onIds={ids => patch(s.key, x => ({ ...x, film_ids: ids }))} films={films} />
            )}

            {s.section_type === 'themes' && (
              <ThemesEditor section={s} onChange={upd => patch(s.key, () => upd)} films={films} />
            )}

            {s.section_type === 'director' && (
              <>
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 6 }}>Filmmaker (search the People library)</div>
                  <PeoplePicker
                    value={s.meta.name || ''}
                    onChange={(name) => patch(s.key, x => ({ ...x, meta: { ...x.meta, name } }))}
                    onPick={(p) => patch(s.key, x => ({ ...x, meta: { ...x.meta, person_id: p ? p.id : null, name: p ? p.name : x.meta.name } }))}
                    placeholder="Search a filmmaker…"
                  />
                  <div style={{ fontSize: 10, lineHeight: 1.5, color: 'rgba(237,230,214,0.35)', fontFamily: "'Hanken Grotesk', sans-serif", marginTop: 6 }}>
                    Bio and photo are managed in the People editor — <Link href="/admin/people" style={{ color: '#2D5FE8', textDecoration: 'none' }}>edit the person's profile here</Link>.
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12, marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 6 }}>Role(s)</div>
                    <input value={s.meta.role || ''} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, role: e.target.value } }))} style={sectionInput} placeholder="e.g. Director, Writer" />
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 6 }}>Location</div>
                    <input value={s.meta.location || ''} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, location: e.target.value } }))} style={sectionInput} placeholder="e.g. London · Los Angeles" />
                  </div>
                </div>
                <FilmPicker label="Featured films" ids={s.film_ids} onIds={ids => patch(s.key, x => ({ ...x, film_ids: ids }))} films={films} />
              </>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// ─── Hero Tab (Dashboard Slides + Landing) ─────────────────────────────────────

export function HeroTab({ films }: { films: FilmType[] }) {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [articles, setArticles] = useState<any[]>([]);
  const [featuredFilmId, setFeaturedFilmId] = useState<number | null>(null);
  const [tagline, setTagline] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);
  const isMobile = useIsMobile();
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  useEffect(() => {
    (async () => {
      const supabase = await supabasePromise;
      const { data } = await (supabase.from('hero_config') as any).select('*').order('slide_index');
      if (data && data.length > 0) {
        setSlides(data.map((s: any) => ({
          ...s,
          tags: s.tags || [],
          companion_film_ids: s.companion_film_ids || [],
          note_mode: (['curator', 'tagline', 'essay'] as const).includes(s.note_mode) ? s.note_mode : 'curator',
          note_author: s.note_author || 'Arthouse Editorial',
          essay_article_id: s.essay_article_id || null,
        })));
      } else {
        setSlides([
          { slide_index: 0, label: "This Week's Selection", film_id: null, curator_note: null, subtitle: null, tags: [], companion_film_ids: [], active: true, note_mode: 'curator', note_author: 'Arthouse Editorial', essay_article_id: null },
          { slide_index: 1, label: 'Featured Film', film_id: null, curator_note: null, subtitle: null, tags: [], companion_film_ids: [], active: true, note_mode: 'curator', note_author: 'Arthouse Editorial', essay_article_id: null },
          { slide_index: 2, label: 'Chosen for You', film_id: null, curator_note: null, subtitle: null, tags: [], companion_film_ids: [], active: true, note_mode: 'curator', note_author: 'Arthouse Editorial', essay_article_id: null },
        ]);
      }
      const { data: art } = await (supabase.from('articles') as any).select('id, title, type').eq('published', true).order('title');
      if (art) setArticles(art);
      const { data: landing } = await (supabase.from('landing_config') as any).select('*').eq('id', 1).single();
      if (landing) {
        setFeaturedFilmId(landing.featured_film_id);
        setTagline(landing.tagline || '');
      }
      setLoading(false);
    })();
  }, []);

  const updateSlide = (idx: number, patch: Partial<HeroSlide>) => {
    setSlides(prev => prev.map((s, i) => i === idx ? { ...s, ...patch } : s));
    setDirty(true);
    setSaveError(null);
  };

  const addSlide = () => {
    const idx = slides.length;
    setSlides(prev => [...prev, { slide_index: idx, label: `Slide ${idx + 1}`, film_id: null, curator_note: null, subtitle: null, tags: [], companion_film_ids: [], active: true, note_mode: 'curator', note_author: 'Arthouse Editorial', essay_article_id: null }]);
    setPreviewIdx(idx);
    setDirty(true);
    setSaveError(null);
  };

  const removeSlide = async (idx: number) => {
    const target = slides[idx];
    if (target?.id) {
      try {
        const supabase = await supabasePromise;
        await (supabase.from('hero_config') as any).delete().eq('id', target.id);
      } catch (err: any) {
        console.error('Failed to delete slide:', err);
      }
    }
    setSlides(prev => prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, slide_index: i })));
    setPreviewIdx(prev => Math.max(0, Math.min(prev, slides.length - 2)));
    setDirty(true);
    setSaveError(null);
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    setSlides(prev => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next.map((s, i) => ({ ...s, slide_index: i }));
    });
    setPreviewIdx(target);
    setDirty(true);
    setSaveError(null);
  };

  const saveAll = async () => {
    setSaving(true);
    setSaveError(null);
    const supabase = await supabasePromise;
    try {
      for (const slide of slides) {
        if (slide.id) {
          const { error } = await (supabase.from('hero_config') as any).update(slide).eq('id', slide.id);
          if (error) throw error;
        } else {
          const { data, error } = await (supabase.from('hero_config') as any).insert(slide).select('id').single();
          if (error) throw error;
          if (data) slide.id = data.id;
        }
      }
      const { error: landErr } = await (supabase.from('landing_config') as any).upsert({ id: 1, featured_film_id: featuredFilmId, tagline });
      if (landErr) throw landErr;
      clearCache();
      setDirty(false);
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err: any) {
      console.error('Save failed:', err);
      setSaveError(err?.message || 'Failed to save changes. Please try again.');
      setSaving(false);
    }
  };

  if (loading) return <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading...</div>;

  const previewSlide = slides[previewIdx] || slides[0];
  const previewFilm = films.find(f => f.id === previewSlide?.film_id);
  const previewCompanions = (previewSlide?.companion_film_ids || [])
    .map(id => films.find(f => f.id === id)).filter(Boolean) as FilmType[];
  const landingFilm = films.find(f => f.id === featuredFilmId);

  const renderSlideEditor = (slide: HeroSlide, idx: number) => {
    const selectedFilm = films.find(f => f.id === slide.film_id);
    const companionFilms = slide.companion_film_ids.map(id => films.find(f => f.id === id)).filter(Boolean) as FilmType[];
    return (
      <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'rgba(155,160,172,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#E8362F' }}>{idx + 1}</span>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Slide {idx + 1}</span>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'rgba(237,230,214,0.5)' }}>
            <Checkbox checked={slide.active} onChange={v => updateSlide(idx, { active: v })} /> Active
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Label</label>
            <input value={slide.label} onChange={e => updateSlide(idx, { label: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Subtitle (optional)</label>
            <input value={slide.subtitle || ''} onChange={e => updateSlide(idx, { subtitle: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Featured Film</label>
          <div onClick={e => e.stopPropagation()}>
            <FilmSearchInput films={films} value={slide.film_id} onChange={id => updateSlide(idx, { film_id: id })} />
          </div>
          {selectedFilm && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, padding: '8px 12px', background: 'rgba(155,160,172,0.06)', borderRadius: 2 }}>
              <div style={{ width: 36, height: 36, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                <img src={selectedFilm.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>{selectedFilm.title}</div>
                <div style={{ fontSize: 10, color: '#9BA0AC' }}>{selectedFilm.year} · {selectedFilm.genres?.[0] || ''}</div>
              </div>
            </div>
          )}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Note type</label>
          <select value={slide.note_mode} onChange={e => updateSlide(idx, { note_mode: e.target.value as HeroSlide['note_mode'] })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }}>
            <option value="curator">Curator&rsquo;s note</option>
            <option value="essay">Essay excerpt</option>
            <option value="tagline">Tagline</option>
          </select>
        </div>

        {slide.note_mode === 'tagline' ? (
          <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(155,160,172,0.06)', borderRadius: 2, fontSize: 12, color: 'rgba(237,230,214,0.5)', lineHeight: 1.5 }}>
            {selectedFilm?.tagline ? <>Uses the film&rsquo;s tagline: <span style={{ fontStyle: 'italic', color: 'rgba(237,230,214,0.75)' }}>&ldquo;{selectedFilm.tagline}&rdquo;</span></> : 'Tagline mode shows the selected film\u2019s own tagline. Pick a film to preview it.'}
          </div>
        ) : (
          <>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>
                {slide.note_mode === 'essay' ? 'Essay excerpt' : 'Curator note'}
              </label>
              <textarea rows={3} value={slide.curator_note || ''} onChange={e => updateSlide(idx, { curator_note: e.target.value })} placeholder={slide.note_mode === 'essay' ? 'Paste the essay excerpt here...' : "Write a curator note for this week's selection..."} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2, resize: 'vertical' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
              <div>
                <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Byline</label>
                <input value={slide.note_author || ''} onChange={e => updateSlide(idx, { note_author: e.target.value })} placeholder="Arthouse Editorial" style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
              </div>
              {slide.note_mode === 'essay' && (
                <div>
                  <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Read essay</label>
                  <select value={slide.essay_article_id || ''} onChange={e => updateSlide(idx, { essay_article_id: e.target.value ? parseInt(e.target.value, 10) : null })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }}>
                    <option value="">Select article...</option>
                    {articles.map(a => (
                      <option key={a.id} value={a.id}>{a.type ? `${a.type} — ` : ''}{a.title}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </>
        )}

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Companion Films (shown alongside this week's pick)</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {companionFilms.map(f => (
              <span key={f.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: 'rgba(155,160,172,0.12)', borderRadius: 2, fontSize: 11, color: '#9BA0AC' }}>
                {f.title}
                <span onClick={e => { e.stopPropagation(); updateSlide(idx, { companion_film_ids: slide.companion_film_ids.filter(id => id !== f.id) }); }} style={{ cursor: 'pointer', color: '#e05555' }}><X size={11} /></span>
              </span>
            ))}
          </div>
          <div onClick={e => e.stopPropagation()}>
            <FilmSearchInput films={films.filter(f => !slide.companion_film_ids.includes(f.id))} value={null} onChange={id => { if (id) updateSlide(idx, { companion_film_ids: [...slide.companion_film_ids, id] }); }} placeholder="Add companion film..." />
          </div>
        </div>

        <div>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Tags</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {slide.tags.map((tag, ti) => (
              <span key={ti} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: 'rgba(255,255,255,0.06)', borderRadius: 2, fontSize: 11, color: '#9BA0AC' }}>
                {tag}
                <span onClick={e => { e.stopPropagation(); updateSlide(idx, { tags: slide.tags.filter((_, i) => i !== ti) }); }} style={{ cursor: 'pointer', color: '#e05555' }}><X size={11} /></span>
              </span>
            ))}
          </div>
          <div onClick={e => e.stopPropagation()}>
            <input placeholder="Type a tag and press Enter" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const val = (e.target as HTMLInputElement).value.trim(); if (val) { updateSlide(idx, { tags: [...slide.tags, val] }); (e.target as HTMLInputElement).value = ''; } } }} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
          </div>
        </div>
      </div>
    );
  };

  const previewPanel = (
    <div>
      <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Live Preview — Slide {previewIdx + 1}</div>
      <div style={{ position: 'relative', aspectRatio: '16/9', overflow: 'hidden', background: '#050505', border: '1px solid rgba(155,160,172,0.3)' }}>
        <img src={previewFilm?.hero || previewFilm?.portrait || ''} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.5) saturate(0.85)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(110deg, rgba(17,17,17,0.7) 0%, rgba(17,17,17,0.2) 50%, transparent 70%)' }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '60%', background: 'linear-gradient(to top, #050505 0%, transparent 100%)' }} />
        <div style={{ position: 'absolute', bottom: 16, left: 18, maxWidth: '70%' }}>
          <div style={{ fontSize: 8, letterSpacing: '0.22em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 6 }}>{previewSlide?.label || 'Featured Film'}</div>
          <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 18, lineHeight: 1, letterSpacing: '-0.02em', color: '#EDE6D6', margin: '0 0 6px' }}>{previewFilm?.title || '—'}</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 9, color: 'rgba(237,230,214,0.45)' }}>{previewFilm?.year || '—'}</span>
            <span style={{ width: 1, height: 8, background: '#E8362F' }} />
            <span style={{ fontSize: 9, color: 'rgba(237,230,214,0.45)' }}>{previewFilm?.genres?.[0] || ''}</span>
          </div>
          {previewSlide?.note_mode === 'tagline' ? (
            previewFilm?.tagline && (
              <p style={{ fontSize: 10, lineHeight: 1.5, color: 'rgba(237,230,214,0.6)', margin: '0 0 10px', fontStyle: 'italic' }}>"{previewFilm.tagline}"</p>
            )
          ) : (
            previewSlide?.curator_note && (
              <>
                <p style={{ fontSize: 10, lineHeight: 1.5, color: 'rgba(237,230,214,0.6)', margin: '0 0 6px', fontStyle: 'italic' }}>"{previewSlide.curator_note}"</p>
                <div style={{ fontSize: 9, color: 'rgba(237,230,214,0.3)', marginBottom: 8 }}>— {previewSlide.note_author || 'Arthouse Editorial'}</div>
              </>
            )
          )}
          {(previewSlide?.tags || []).length > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
              {(previewSlide?.tags || []).map((t, i) => (
                <span key={i} style={{ padding: '2px 8px', background: 'rgba(155,160,172,0.2)', fontSize: 8, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}>{t}</span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#E8362F', border: '1px solid #E8362F', padding: '8px 18px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 9, letterSpacing: '0.12em', color: '#050505', textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
              <Play size={10} fill="#EDE6D6" color="#EDE6D6" /> Watch Now
            </button>
            {previewSlide?.note_mode === 'essay' && previewSlide.essay_article_id && (
              <button style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px solid rgba(237,230,214,0.5)', padding: '8px 18px', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 9, letterSpacing: '0.12em', color: '#EDE6D6', textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
                <ArrowUpRight size={10} /> Read Essay
              </button>
            )}
            {(previewCompanions.length > 0) && (
              <div style={{ display: 'flex', gap: 8, marginLeft: 4 }}>
                {previewCompanions.slice(0, 3).map(f => (
                  <div key={f.id} style={{ width: 28, height: 42, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <img src={f.portrait} alt={f.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <p style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)', marginTop: 10, lineHeight: 1.6 }}>
        The preview updates live as you edit. Use the chips above to switch slides.
      </p>
    </div>
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Hero & Featured Content</h2>
          <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', margin: 0 }}>Dashboard hero slides, landing featured film & tagline</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {saved && <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#E8362F', fontWeight: 600 }}><Check size={13} /> Saved</span>}
          <button onClick={saveAll} disabled={!dirty || saving} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: dirty && !saving ? '#E8362F' : 'rgba(255,255,255,0.06)', border: 'none', cursor: dirty && !saving ? 'pointer' : 'not-allowed', color: dirty && !saving ? '#EDE6D6' : 'rgba(237,230,214,0.2)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
            <Save size={13} /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {saveError && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 20, padding: '12px 16px', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.3)', borderRadius: 2, fontSize: 12, color: '#f0a5a5', lineHeight: 1.5 }}>
          <X size={13} style={{ marginTop: 2, cursor: 'pointer' }} onClick={() => setSaveError(null)} />
          <span>Failed to save: {saveError}. Your changes have not been saved — fix the issue and try again.</span>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, overflowX: 'auto', paddingBottom: 4 }}>
        {slides.map((slide, idx) => (
          <div key={idx} onClick={() => setPreviewIdx(idx)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: previewIdx === idx ? 'rgba(45,95,232,0.15)' : '#1a1a1a', border: previewIdx === idx ? '1px solid rgba(45,95,232,0.6)' : '1px solid rgba(255,255,255,0.06)', borderRadius: 2, cursor: 'pointer', whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: 12, fontWeight: previewIdx === idx ? 600 : 400 }}>Slide {idx + 1}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span onClick={e => { e.stopPropagation(); moveSlide(idx, -1); }} title="Move up" style={{ cursor: idx === 0 ? 'not-allowed' : 'pointer', opacity: idx === 0 ? 0.3 : 1, color: 'rgba(237,230,214,0.6)', display: 'inline-flex' }}><ChevronUp size={13} /></span>
              <span onClick={e => { e.stopPropagation(); moveSlide(idx, 1); }} title="Move down" style={{ cursor: idx === slides.length - 1 ? 'not-allowed' : 'pointer', opacity: idx === slides.length - 1 ? 0.3 : 1, color: 'rgba(237,230,214,0.6)', display: 'inline-flex' }}><ChevronDown size={13} /></span>
              <span onClick={e => { e.stopPropagation(); }}><Checkbox checked={slide.active} onChange={v => updateSlide(idx, { active: v })} /></span>
              <span onClick={e => { e.stopPropagation(); removeSlide(idx); }} title="Delete slide" style={{ cursor: 'pointer', color: 'rgba(237,230,214,0.35)', display: 'inline-flex' }}><Trash2 size={12} /></span>
            </span>
          </div>
        ))}
        <button onClick={addSlide} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'transparent', border: '1px dashed rgba(255,255,255,0.15)', borderRadius: 2, cursor: 'pointer', color: '#E8362F', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif", whiteSpace: 'nowrap' }}>
          <Plus size={12} /> Add Slide
        </button>
      </div>

      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {previewPanel}
          {slides[previewIdx] ? renderSlideEditor(slides[previewIdx], previewIdx) : null}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)', gap: 24, alignItems: 'start' }}>
          <div>{slides[previewIdx] ? renderSlideEditor(slides[previewIdx], previewIdx) : null}</div>
          <div style={{ position: 'sticky', top: 32, alignSelf: 'start' }}>{previewPanel}</div>
        </div>
      )}

      <div style={{ marginTop: 40, paddingTop: 28, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 20, marginBottom: 4 }}>Landing Page</h2>
            <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', margin: 0 }}>Featured film and tagline shown on the onboarding landing page at /</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 2fr) minmax(0, 3fr)', gap: 24, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <div style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.5)', textTransform: 'uppercase', fontWeight: 600, marginBottom: 8 }}>Featured Film</div>
              <FilmSearchInput films={films} value={featuredFilmId} onChange={id => { setFeaturedFilmId(id); setDirty(true); setSaveError(null); }} placeholder="Select the featured film..." />
            </div>
            <div>
              <div style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.5)', textTransform: 'uppercase', fontWeight: 600, marginBottom: 8 }}>Tagline</div>
              <textarea value={tagline} onChange={e => { setTagline(e.target.value); setDirty(true); setSaveError(null); }}
                placeholder="A home for the films nobody else is showing..."
                style={{ width: '100%', minHeight: 90, background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', padding: 12, fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif", resize: 'vertical', borderRadius: 2,  }} />
            </div>
          </div>

          <div style={{ border: '1px solid rgba(155,160,172,0.3)', background: '#050505', borderRadius: 2, overflow: 'hidden', alignSelf: 'start' }}>
            <div style={{ padding: '10px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 9, letterSpacing: '0.14em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', fontWeight: 600 }}>Live Preview</div>
            <div style={{ padding: 16 }}>
              <div style={{ position: 'relative', height: 320, overflow: 'hidden', borderRadius: 2 }}>
                {landingFilm ? (
                  <img src={landingFilm.hero || landingFilm.portrait || ''} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.5)' }} />
                ) : (
                  <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #1a1a1a, #000)' }} />
                )}
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 24, background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.8))' }}>
                  <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 26, color: '#EDE6D6', marginBottom: 6 }}>
                    {landingFilm ? landingFilm.title : 'Featured Film'}
                  </div>
                  {landingFilm && (
                    <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.55)', marginBottom: 12, fontFamily: "'Hanken Grotesk', sans-serif" }}>
                      {landingFilm.year} · {landingFilm.genres?.[0] || 'Arthouse'}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.75)', lineHeight: 1.6, fontWeight: 300, fontFamily: "'Hanken Grotesk', sans-serif" }}>
                    {tagline || 'A home for the films nobody else is showing — curated daily by people who love cinema.'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Collections Tab ───────────────────────────────────────────────────────────

export function CollectionsTab({ films }: { films: FilmType[] }) {
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [editing, setEditing] = useState<CollectionItem | null>(null);
  const [selectedFilmIds, setSelectedFilmIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [saved, setSaved] = useState(false);
  const isMobile = useIsMobile();
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const toSortMode = (c: any): SortMode =>
    (['ranked', 'custom', 'a-z', 'year_new', 'year_old'] as SortMode[]).includes(c.sort_mode)
      ? c.sort_mode
      : (c.is_ranked ? 'ranked' : 'custom');

  const load = async () => {
    const supabase = await supabasePromise;
    const { data: cols } = await (supabase.from('collections') as any).select('*, film_collections(film_id, position)').order('id');
    if (cols) {
      setCollections(cols.map((c: any) => ({
        ...c,
        sort_mode: toSortMode(c),
        film_count: c.film_collections?.length || 0,
        film_ids: c.film_collections?.map((fc: any) => fc.film_id) || [],
      })));
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const startEdit = (col: CollectionItem | null) => {
    setErrorMsg('');
    setSaved(false);
    if (!col) {
      setEditing({ id: 0, name: '', slug: '', description: '', cover_url: null, is_featured: false, sort_mode: 'custom' });
      setSelectedFilmIds([]);
    } else {
      setEditing(col);
      setSelectedFilmIds([]);
      (async () => {
        const supabase = await supabasePromise;
        const { data: fcs } = await (supabase.from('film_collections') as any).select('film_id, position').eq('collection_id', col.id).order('position');
        if (fcs) setSelectedFilmIds(fcs.map((fc: any) => fc.film_id));
      })();
    }
  };

  const saveCollection = async () => {
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    setErrorMsg('');
    const supabase = await supabasePromise;
    const baseSlug = editing.slug || editing.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const fields = {
      name: editing.name,
      description: editing.description,
      cover_url: editing.cover_url,
      is_featured: editing.is_featured,
      sort_mode: editing.sort_mode,
      is_ranked: editing.sort_mode === 'ranked',
    };

    let id: number | null = editing.id || null;
    if (id) {
      const { error } = await (supabase.from('collections') as any).update({ ...fields, slug: baseSlug }).eq('id', id);
      if (error) { setErrorMsg(error.message); setSaving(false); return; }
      const { error: delErr } = await (supabase.from('film_collections') as any).delete().eq('collection_id', id);
      if (delErr) { setErrorMsg(delErr.message); setSaving(false); return; }
    } else {
      const { data: existing } = await (supabase.from('collections') as any).select('slug');
      const taken = new Set((existing || []).map((c: any) => c.slug));
      let slug = baseSlug || 'collection';
      let n = 2;
      while (taken.has(slug)) { slug = `${baseSlug}-${n}`; n++; }
      const { data, error } = await (supabase.from('collections') as any).insert({ ...fields, slug }).select('id').single();
      if (error) { setErrorMsg(error.message); setSaving(false); return; }
      id = data?.id ?? null;
    }

    if (id && selectedFilmIds.length > 0) {
      const inserts = selectedFilmIds.map((film_id, i) => ({ film_id, collection_id: id, position: i }));
      const { error: insErr } = await (supabase.from('film_collections') as any).insert(inserts);
      if (insErr) { setErrorMsg(insErr.message); setSaving(false); return; }
    }

    clearCache();
    setSaving(false);
    setEditing(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
    load();
  };

  const deleteCollection = async (id: number) => {
    if (!confirm('Delete this collection?')) return;
    setErrorMsg('');
    const supabase = await supabasePromise;
    const { error: fcErr } = await (supabase.from('film_collections') as any).delete().eq('collection_id', id);
    if (fcErr) { setErrorMsg(fcErr.message); return; }
    const { error: cErr } = await (supabase.from('collections') as any).delete().eq('id', id);
    if (cErr) { setErrorMsg(cErr.message); return; }
    clearCache();
    load();
  };

  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const moveFilm = (from: number, to: number) => {
    if (to < 0 || to >= selectedFilmIds.length) return;
    setSelectedFilmIds(prev => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  if (loading) return <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)' }}>Loading...</div>;

  if (editing) {
    const manual = editing.sort_mode === 'ranked' || editing.sort_mode === 'custom';
    const orderedFilms = (() => {
      const byId = selectedFilmIds.map(id => films.find(f => f.id === id)).filter(Boolean) as FilmType[];
      if (editing.sort_mode === 'a-z') {
        return [...byId].sort((a, b) => a.title.localeCompare(b.title));
      }
      if (editing.sort_mode === 'year_new' || editing.sort_mode === 'year_old') {
        const yearNum = (f: FilmType) => parseInt(f.year, 10) || 0;
        return [...byId].sort((a, b) =>
          editing.sort_mode === 'year_old'
            ? yearNum(a) - yearNum(b) || a.title.localeCompare(b.title)
            : yearNum(b) - yearNum(a) || a.title.localeCompare(b.title));
      }
      return byId;
    })();
    const previewCover = editing.cover_url || orderedFilms[0]?.portrait || '';

    const editorPanel = (
      <div>
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Name</label>
          <input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 13, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Description</label>
          <textarea rows={3} value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2, resize: 'vertical' }} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Cover Image</label>
          <CollectionCoverUpload value={editing.cover_url || ''} onChange={url => setEditing({ ...editing, cover_url: url })} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 20 }}>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Sort order</label>
            <select value={editing.sort_mode} onChange={e => setEditing({ ...editing, sort_mode: e.target.value as SortMode })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', color: '#EDE6D6', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif",  borderRadius: 2 }}>
              {SORT_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(237,230,214,0.5)', cursor: 'pointer' }}>
              <Checkbox checked={editing.is_featured} onChange={v => setEditing({ ...editing, is_featured: v })} /> Featured collection
            </label>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.35)', textTransform: 'uppercase', display: 'block' }}>Films ({selectedFilmIds.length})</label>
            {editing.sort_mode === 'ranked' && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase' }}>Ranked — #1 is first</span>}
            {editing.sort_mode === 'custom' && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase' }}>Curated — drag to order</span>}
            {(editing.sort_mode === 'a-z' || editing.sort_mode === 'year_new' || editing.sort_mode === 'year_old') && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase' }}>Sorted automatically</span>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
            {orderedFilms.map((f, fi) => (
              <div key={f.id}
                draggable={manual}
                onDragStart={() => setDragIdx(fi)}
                onDragOver={e => { if (manual && dragIdx !== null) e.preventDefault(); }}
                onDrop={e => { e.preventDefault(); if (manual && dragIdx !== null && dragIdx !== fi) { moveFilm(dragIdx, fi); setDragIdx(null); } }}
                onDragEnd={() => setDragIdx(null)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, opacity: dragIdx === fi ? 0.5 : 1, transition: 'opacity 0.15s' }}>
                {editing.sort_mode === 'ranked' && (
                  <span style={{ width: 20, height: 20, borderRadius: '50%', background: 'rgba(155,160,172,0.15)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#E8362F', flexShrink: 0 }}>{fi + 1}</span>
                )}
                {manual && <GripVertical size={12} color="#9BA0AC" style={{ cursor: 'grab' }} />}
                <div style={{ width: 28, height: 28, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                  <img src={f.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <span style={{ fontSize: 12, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.title}</span>
                <span style={{ fontSize: 10, color: '#9BA0AC' }}>{f.year}</span>
                {manual && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <button type="button" onClick={() => moveFilm(fi, fi - 1)} disabled={fi === 0} title="Move up" style={{ background: 'none', border: 'none', cursor: fi === 0 ? 'default' : 'pointer', color: fi === 0 ? 'rgba(237,230,214,0.15)' : 'rgba(237,230,214,0.5)', padding: 0, lineHeight: 1 }}><ChevronUp size={11} /></button>
                    <button type="button" onClick={() => moveFilm(fi, fi + 1)} disabled={fi === orderedFilms.length - 1} title="Move down" style={{ background: 'none', border: 'none', cursor: fi === orderedFilms.length - 1 ? 'default' : 'pointer', color: fi === orderedFilms.length - 1 ? 'rgba(237,230,214,0.15)' : 'rgba(237,230,214,0.5)', padding: 0, lineHeight: 1 }}><ChevronDown size={11} /></button>
                  </div>
                )}
                <button onClick={() => { setSelectedFilmIds(prev => prev.filter(id => id !== f.id)); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#e05555', padding: 0 }}><X size={13} /></button>
              </div>
            ))}
            {orderedFilms.length === 0 && (
              <div style={{ padding: '16px', textAlign: 'center', fontSize: 11, color: 'rgba(237,230,214,0.25)', border: '1px dashed rgba(155,160,172,0.3)', borderRadius: 2 }}>No films yet — add some below</div>
            )}
          </div>
          <FilmSearchInput films={films.filter(f => !selectedFilmIds.includes(f.id))} value={null} onChange={id => { if (id) setSelectedFilmIds(prev => [...prev, id]); }} placeholder="Add film to collection..." />
        </div>

        {errorMsg && (
          <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(224,85,85,0.12)', border: '1px solid rgba(224,85,85,0.4)', color: '#f0a5a5', fontSize: 12, borderRadius: 2 }}>{errorMsg}</div>
        )}

        <div style={{ display: 'flex', gap: 12 }}>
          <button onClick={saveCollection} disabled={!editing.name.trim() || saving} style={{ padding: '10px 24px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
            {saving ? 'Saving...' : 'Save Collection'}
          </button>
          <button onClick={() => setEditing(null)} style={{ padding: '10px 24px', background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', color: 'rgba(237,230,214,0.5)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>Cancel</button>
          {saved && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#9BA0AC', fontFamily: "'Hanken Grotesk', sans-serif" }}><Check size={12} /> Saved</span>}
        </div>
      </div>
    );

    const previewPanel = (
      <div>
        <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#9BA0AC', textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Live Preview</div>
        <div style={{ maxWidth: 300, margin: '0 auto', border: '1px solid rgba(155,160,172,0.3)', background: '#050505', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ position: 'relative', aspectRatio: '2 / 3', overflow: 'hidden', background: '#1a1a1a' }}>
            {previewCover ? (
              <img src={previewCover} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'linear-gradient(180deg, #1a1a1a, #000)' }}>
                {orderedFilms.slice(0, 3).map((f, i) => (
                  <div key={f.id} style={{ width: 64, height: 96, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)', transform: i === 1 ? 'rotate(-4deg)' : i === 2 ? 'rotate(4deg)' : 'none', zIndex: 3 - i, boxShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
                    <img src={f.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ))}
                {orderedFilms.length === 0 && <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)' }}>No cover yet</span>}
              </div>
            )}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.25) 45%, transparent 65%)' }} />
            <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 6 }}>
              {editing.is_featured && <span style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(45,95,232,0.85)', color: '#EDE6D6', borderRadius: 2, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Featured</span>}
              <span style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(0,0,0,0.55)', color: 'rgba(237,230,214,0.7)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 2, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{SORT_BADGE[editing.sort_mode]}</span>
            </div>
            <div style={{ position: 'absolute', left: 14, right: 14, bottom: 14 }}>
              <div style={{ fontSize: 15, fontWeight: 700, fontFamily: "'Syne', sans-serif", color: '#EDE6D6', marginBottom: 4 }}>{editing.name || 'Untitled Collection'}</div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.55)', textTransform: 'uppercase', marginBottom: 6 }}>{orderedFilms.length} films</div>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.55)', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{editing.description || 'No description'}</div>
            </div>
          </div>
        </div>
        <p style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)', marginTop: 10, lineHeight: 1.6 }}>Preview updates live as you edit. Ranked &amp; Custom display films in your chosen order; A–Z and By Year sort automatically.</p>
      </div>
    );

    return (
      <div>
        <button onClick={() => setEditing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0, marginBottom: 20 }}>
          ← Back to Collections
        </button>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 20 }}>{editing.id ? 'Edit Collection' : 'New Collection'}</h2>
        {isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {previewPanel}
            <div>{editorPanel}</div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)', gap: 24, alignItems: 'start' }}>
            <div>{editorPanel}</div>
            <div style={{ position: 'sticky', top: 32, alignSelf: 'start' }}>{previewPanel}</div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Collections</h2>
          <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.4)', margin: 0 }}>Curated film collections shown on the dashboard</p>
        </div>
        <button onClick={() => startEdit(null)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
          <Plus size={14} /> New Collection
        </button>
      </div>

      {errorMsg && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(224,85,85,0.12)', border: '1px solid rgba(224,85,85,0.4)', color: '#f0a5a5', fontSize: 12, borderRadius: 2 }}>{errorMsg}</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
        {collections.map(col => {
          const firstFilm = films.find(f => f.id === col.film_ids?.[0]);
          const coverImg = col.cover_url || firstFilm?.portrait || '';
          return (
            <div key={col.id} onClick={() => startEdit(col)}
              style={{ position: 'relative', borderRadius: 2, overflow: 'hidden', cursor: 'pointer', border: '1px solid rgba(255,255,255,0.06)', aspectRatio: '2 / 3', background: '#1a1a1a', transition: 'border 0.2s, transform 0.2s' }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(45,95,232,0.5)'; e.currentTarget.style.transform = 'translateY(-3px)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
              {coverImg ? (
                <img src={coverImg} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #1a1a1a, #000)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Film size={26} color="rgba(155,160,172,0.5)" />
                </div>
              )}
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.3) 45%, transparent 65%)' }} />
              <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 6 }}>
                {col.is_featured && <span style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(45,95,232,0.85)', color: '#EDE6D6', borderRadius: 2, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Featured</span>}
                <span style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(0,0,0,0.55)', color: 'rgba(237,230,214,0.7)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 2, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{SORT_BADGE[col.sort_mode]}</span>
              </div>
              <div style={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}>
                <div style={{ fontSize: 15, fontWeight: 700, fontFamily: "'Syne', sans-serif", color: '#EDE6D6', marginBottom: 3 }}>{col.name}</div>
                <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.55)', marginBottom: 8, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{col.description || 'No description'}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10, color: 'rgba(237,230,214,0.45)' }}>{col.film_count || 0} films</span>
                  <button onClick={e => { e.stopPropagation(); deleteCollection(col.id); }} title="Delete collection" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(224,85,85,0.7)', padding: 0, display: 'inline-flex' }}><Trash2 size={13} /></button>
                </div>
              </div>
            </div>
          );
        })}
        {collections.length === 0 && (
          <div style={{ gridColumn: '1 / -1', border: '1px dashed rgba(155,160,172,0.3)', padding: '40px', textAlign: 'center', borderRadius: 2 }}>
            <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.2)', marginBottom: 12 }}>No collections yet</div>
            <button onClick={() => startEdit(null)} style={{ padding: '8px 18px', background: '#E8362F', border: 'none', cursor: 'pointer', color: '#050505', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 2 }}>
              Create your first collection
            </button>
          </div>
        )}
      </div>
    </div>
  );
}


