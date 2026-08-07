'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, X, Plus, Trash2, Film, Layout, FileText, Users, Mail, Star, Settings, LogOut, Search, GripVertical, Save, Send, Eye, Upload as UploadIcon, Play, Bold, Italic, Underline, Strikethrough, List as ListIcon, ListOrdered, Quote, Link2, Heading2, Heading3, Image as ImageIcon, Clock, Menu, ChevronUp, ChevronDown, ArrowUpRight } from 'lucide-react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import UnderlineExtension from '@tiptap/extension-underline';
import LinkExtension from '@tiptap/extension-link';
import { getAllFilms, clearCache } from '@/lib/films';
import type { SortMode } from '@/lib/films';
import type { Film as FilmType } from '@/lib/allFilms';

type AdminTab = 'hero' | 'collections' | 'homepage' | 'films' | 'creators' | 'originals' | 'first-draft';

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

const TABS: { key: AdminTab; label: string; icon: React.ReactNode }[] = [
  { key: 'hero', label: 'Hero & Landing', icon: <Star size={14} /> },
  { key: 'collections', label: 'Collections', icon: <Layout size={14} /> },
  { key: 'homepage', label: 'Homepage Sections', icon: <Settings size={14} /> },
  { key: 'first-draft', label: 'The First Draft', icon: <FileText size={14} /> },
  { key: 'films', label: 'Films', icon: <Film size={14} /> },
  { key: 'creators', label: 'Creators', icon: <Users size={14} /> },
  { key: 'originals', label: 'Upload Film', icon: <Film size={14} /> },
];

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
  const [films, setFilms] = useState<FilmType[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    (async () => {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/auth'); return; }
      const { data: profile } = await (supabase.from('profiles') as any).select('role').eq('id', user.id).single();
      if (profile?.role !== 'admin') { router.push('/dashboard'); return; }
      setAuthorized(true);
      const allFilms = await getAllFilms();
      setFilms(allFilms);
    })();
  }, [router]);

  if (!authorized) {
    return <div style={{ minHeight: '100vh', background: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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
    background: activeTab === key ? 'rgba(109,0,26,0.12)' : 'transparent', border: 'none', cursor: 'pointer',
    fontFamily: "'Inter', sans-serif", fontSize: 13, fontWeight: activeTab === key ? 600 : 400,
    color: activeTab === key ? '#F4EFE7' : 'rgba(244,239,231,0.4)', textAlign: 'left',
    borderLeft: activeTab === key ? '2px solid #6d001a' : '2px solid transparent',
  });

  const navItems = (
    <>
      {TABS.map(tab => (
        <button key={tab.key} onClick={() => { setActiveTab(tab.key); setMenuOpen(false); }} style={tabBtnStyle(tab.key)}>
          {tab.icon} {tab.label}
        </button>
      ))}
    </>
  );

  const content = (
    <>
      {activeTab === 'hero' && <HeroTab films={films} />}
      {activeTab === 'collections' && <CollectionsTab films={films} />}
      {activeTab === 'homepage' && <HomepageTab films={films} />}
      {activeTab === 'first-draft' && <FirstDraftTab />}
      {activeTab === 'films' && <FilmsTab />}
      {activeTab === 'creators' && <CreatorsTab />}
      {activeTab === 'originals' && <UploadFilmTab films={films} />}
    </>
  );

  if (isMobile) {
    return (
      <div style={{ minHeight: '100vh', background: '#0d0d0d', color: '#F4EFE7', fontFamily: "'Inter', sans-serif" }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60, padding: '0 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#111', position: 'sticky', top: 0, zIndex: 40 }}>
          <Link href="/dashboard"><img src="/assets/icons/WORDMARK.png" alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain' }} /></Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button onClick={signOut} title="Sign out" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: 'rgba(244,239,231,0.5)' }}>
              <LogOut size={17} />
            </button>
            <button onClick={() => setMenuOpen(!menuOpen)} title="Menu" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: 'none', cursor: 'pointer', color: '#F4EFE7' }}>
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div style={{ background: '#111', borderBottom: '1px solid rgba(255,255,255,0.06)', animation: 'nav-slide-in 0.28s cubic-bezier(0.4, 0, 0.2, 1) forwards' }}>
            {navItems}
            <div style={{ padding: '10px 20px', borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Editorial CMS</div>
          </div>
        )}
        <div style={{ padding: '16px' }}>{content}</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0d0d0d', color: '#F4EFE7', fontFamily: "'Inter', sans-serif", display: 'flex' }}>
      {/* Sidebar */}
      <div style={{ width: 220, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', background: '#111' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <Link href="/dashboard"><img src="/assets/icons/WORDMARK.png" alt="Arthouse" className="header-logo" style={{ height: 120, objectFit: 'contain' }} /></Link>
          <div style={{ fontSize: 9, letterSpacing: '0.16em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600, marginTop: 4 }}>Editorial CMS</div>
        </div>
        <div style={{ flex: 1, padding: '8px 0' }}>{navItems}</div>
        <div style={{ padding: '12px 20px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <button onClick={signOut} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(244,239,231,0.3)', fontSize: 11, fontFamily: "'Inter', sans-serif", padding: 0 }}>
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
      <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', marginBottom: 24 }}>{desc}</p>
      <div style={{ border: '1px dashed rgba(255,255,255,0.08)', padding: '60px 40px', textAlign: 'center', borderRadius: 4 }}>
        <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.2)' }}>Coming soon</div>
      </div>
    </div>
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
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, background: active ? 'rgba(109,0,26,0.55)' : 'transparent', border: 'none', cursor: 'pointer', color: active ? '#F4EFE7' : '#C0C0C0', borderRadius: 2 }}>
      {icon}
    </button>
  );

  return (
    <div style={{ border: '1px solid rgba(255,255,255,0.09)', borderRadius: 2, overflow: 'hidden', position: 'relative' }}>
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
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', padding: '12px 14px', color: 'rgba(244,239,231,0.25)', fontSize: 13, fontFamily: "'Inter', sans-serif", lineHeight: 1.7 }}>
            {placeholder}
          </div>
        )}
      </div>
      <style>{`
        .arthouse-prose { min-height: 200px; max-height: 480px; overflow: auto; padding: 12px 14px; background: rgba(255,255,255,0.02); color: #C0C0C0; font-size: 13px; font-family: 'Inter', sans-serif; outline: none; line-height: 1.7; }
        .arthouse-prose:focus { outline: none; }
        .arthouse-prose p { margin: 0 0 10px; }
        .arthouse-prose h2 { font-family: 'Syne', sans-serif; font-size: 17px; color: #F4EFE7; margin: 18px 0 8px; letter-spacing: -0.01em; }
        .arthouse-prose h3 { font-family: 'Syne', sans-serif; font-size: 15px; color: #F4EFE7; margin: 16px 0 6px; }
        .arthouse-prose blockquote { border-left: 2px solid #6d001a; margin: 12px 0; padding: 4px 0 4px 14px; color: rgba(244,239,231,0.7); font-style: italic; }
        .arthouse-prose ul, .arthouse-prose ol { margin: 0 0 10px; padding-left: 20px; }
        .arthouse-prose li { margin: 0 0 4px; }
        .arthouse-prose a { color: #e0863a; text-decoration: underline; }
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
        <div style={{ position: 'relative', borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.09)' }}>
          <img src={value} alt="" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', display: 'block' }} />
          <div style={{ position: 'absolute', bottom: 8, right: 8, display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: 'rgba(17,17,17,0.85)', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', color: '#F4EFE7', fontSize: 10, fontWeight: 600, fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
              <UploadIcon size={11} /> Replace
            </button>
            <button type="button" onClick={() => onChange('')} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: 'rgba(224,85,85,0.85)', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 10, fontWeight: 600, fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
              <Trash2 size={11} /> Remove
            </button>
          </div>
        </div>
      ) : (
        <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${error ? 'rgba(224,85,85,0.5)' : 'rgba(109,0,26,0.3)'}`, padding: '28px 20px', textAlign: 'center', cursor: 'pointer', borderRadius: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: error ? '#f0a5a5' : 'rgba(244,239,231,0.5)', marginBottom: 4 }}>
            <ImageIcon size={14} /> {uploading ? 'Uploading...' : 'Upload hero image'}
          </div>
          <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.2)' }}>Click to browse · JPG, PNG, WebP · Max 10MB</div>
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
        <div style={{ position: 'relative', borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.09)', aspectRatio: '2 / 3', maxWidth: 200, background: '#111' }}>
          <img src={value} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          <div style={{ position: 'absolute', bottom: 8, right: 8, display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: 'rgba(17,17,17,0.85)', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', color: '#F4EFE7', fontSize: 10, fontWeight: 600, fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
              <UploadIcon size={11} /> Replace
            </button>
            <button type="button" onClick={() => onChange('')} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', background: 'rgba(224,85,85,0.85)', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 10, fontWeight: 600, fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
              <Trash2 size={11} /> Remove
            </button>
          </div>
        </div>
      ) : (
        <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${error ? 'rgba(224,85,85,0.5)' : 'rgba(109,0,26,0.3)'}`, padding: '28px 20px', textAlign: 'center', cursor: 'pointer', borderRadius: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: error ? '#f0a5a5' : 'rgba(244,239,231,0.5)', marginBottom: 4 }}>
            <ImageIcon size={14} /> {uploading ? 'Uploading...' : 'Upload collection cover'}
          </div>
          <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.2)' }}>Click to browse · JPG, PNG, WebP · Max 10MB</div>
        </div>
      )}
    </div>
  );
}

function FirstDraftTab() {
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
        <button onClick={() => setEditing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(244,239,231,0.4)', fontSize: 11, fontFamily: "'Inter', sans-serif", padding: 0, marginBottom: 20 }}>← Back to The First Draft</button>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 20 }}>{editing.id ? 'Edit Article' : 'New Article'}</h2>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr', gap: 24 }}>
          <div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Title</label>
              <input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 16, fontWeight: 700, fontFamily: "'Syne', sans-serif", outline: 'none', borderRadius: 2 }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Subtitle</label>
              <input value={editing.subtitle || ''} onChange={e => setEditing({ ...editing, subtitle: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block' }}>Body</label>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#6d001a', fontFamily: "'Inter', sans-serif" }}><Clock size={10} /> {estimateReadTime(editing.body || [])} · live</span>
              </div>
              <RichTextEditor key={editing.id || 'new'} value={editing.body || []} onChange={paras => setEditing({ ...editing, body: paras })} placeholder="Write the article body here..." />
            </div>
          </div>
          <div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Type</label>
              <select value={editing.type} onChange={e => setEditing({ ...editing, type: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }}>
                {ARTICLE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Author</label>
              <input value={editing.author || ''} onChange={e => setEditing({ ...editing, author: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Issue #</label>
              <input type="number" value={editing.issue || 1} onChange={e => setEditing({ ...editing, issue: parseInt(e.target.value) || 1 })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Hero Image</label>
              <HeroImageUpload value={editing.hero_image || ''} onChange={url => setEditing({ ...editing, hero_image: url })} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Related Film</label>
              <FilmSearchInput films={films} value={editing.related_film_id} onChange={id => setEditing({ ...editing, related_film_id: id })} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(244,239,231,0.5)', marginBottom: 12 }}>
              <input type="checkbox" checked={editing.featured || false} onChange={e => setEditing({ ...editing, featured: e.target.checked })} /> Featured article
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(244,239,231,0.5)', marginBottom: 20 }}>
              <input type="checkbox" checked={editing.published || false} onChange={e => setEditing({ ...editing, published: e.target.checked })} /> Published
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={save} disabled={!editing.title.trim() || saving} style={{ flex: 1, padding: '10px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
                {saving ? 'Saving...' : 'Save Article'}
              </button>
              <button onClick={() => setEditing(null)} style={{ padding: '10px 18px', background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', color: 'rgba(244,239,231,0.5)', fontSize: 11, fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>Cancel</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (editingIssue) {
    return (
      <div>
        <button onClick={() => setEditingIssue(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(244,239,231,0.4)', fontSize: 11, fontFamily: "'Inter', sans-serif", padding: 0, marginBottom: 20 }}>← Back to The First Draft</button>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 20 }}>{editingIssue.id ? 'Edit Issue' : 'New Issue'}</h2>
        <div style={{ maxWidth: 600 }}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Title</label>
            <input value={editingIssue.title} onChange={e => setEditingIssue({ ...editingIssue, title: e.target.value })} style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 16, fontWeight: 700, fontFamily: "'Syne', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Body</label>
            <RichTextEditor key={`issue-${editingIssue.id || 'new'}`} value={editingIssue.body || []} onChange={paras => setEditingIssue({ ...editingIssue, body: paras })} placeholder="Write the issue body here..." />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Hero Image</label>
            <HeroImageUpload value={editingIssue.hero_image || ''} onChange={url => setEditingIssue({ ...editingIssue, hero_image: url })} />
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button onClick={saveIssue} disabled={!editingIssue.title.trim() || issueSaving} style={{ padding: '10px 24px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
              {issueSaving ? 'Saving...' : 'Save Issue'}
            </button>
            <button onClick={() => setEditingIssue(null)} style={{ padding: '10px 24px', background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', color: 'rgba(244,239,231,0.5)', fontSize: 11, fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>Cancel</button>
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
          <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', margin: 0 }}>{articles.length} articles · {issues.length} issues · {subscribers.length} subscribers</p>
        </div>
        <button onClick={() => setEditing(NEW_ARTICLE)}
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
          <Plus size={14} /> New Article
        </button>
      </div>

      {errorMsg && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(224,85,85,0.12)', border: '1px solid rgba(224,85,85,0.4)', color: '#f0a5a5', fontSize: 12, borderRadius: 2 }}>{errorMsg}</div>
      )}

      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: 24 }}>
        <button onClick={() => setSection('articles')} style={{ padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 11, fontWeight: section === 'articles' ? 700 : 400, letterSpacing: '0.1em', textTransform: 'uppercase', color: section === 'articles' ? '#F4EFE7' : 'rgba(244,239,231,0.4)', borderBottom: section === 'articles' ? '2px solid #6d001a' : '2px solid transparent' }}>Articles</button>
        <button onClick={() => setSection('newsletter')} style={{ padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 11, fontWeight: section === 'newsletter' ? 700 : 400, letterSpacing: '0.1em', textTransform: 'uppercase', color: section === 'newsletter' ? '#F4EFE7' : 'rgba(244,239,231,0.4)', borderBottom: section === 'newsletter' ? '2px solid #6d001a' : '2px solid transparent' }}>Newsletter</button>
      </div>

      {loading ? (
        <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)' }}>Loading...</div>
      ) : section === 'articles' ? (
        articles.length === 0 ? (
          <div style={{ border: '1px dashed rgba(255,255,255,0.08)', padding: '60px 40px', textAlign: 'center', borderRadius: 4 }}>
            <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.2)', marginBottom: 12 }}>No articles yet</div>
            <button onClick={() => setEditing(NEW_ARTICLE)}
              style={{ padding: '8px 18px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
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
                  <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)' }}>{article.type} · Issue {article.issue} · {article.author}</div>
                </div>
                <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', background: article.published ? 'rgba(109,0,26,0.15)' : 'rgba(244,239,231,0.08)', color: article.published ? '#6d001a' : 'rgba(244,239,231,0.4)', borderRadius: 2 }}>{article.published ? 'Published' : 'Draft'}</span>
                {article.featured && <Star size={13} color="#6d001a" />}
                <span onClick={e => { e.stopPropagation(); if (confirm('Delete this article?')) deleteArticle(article.id); }} style={{ cursor: 'pointer', color: 'rgba(224,85,85,0.4)' }}><Trash2 size={13} /></span>
              </div>
            ))}
          </div>
        )
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 24 }}>
          <div>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#555', textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Subscribers</div>
            {subscribers.length === 0 ? (
              <div style={{ border: '1px dashed rgba(255,255,255,0.08)', padding: '40px', textAlign: 'center', borderRadius: 4 }}>
                <div style={{ fontSize: 12, color: 'rgba(244,239,231,0.2)' }}>No subscribers yet</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {subscribers.map(sub => (
                  <div key={sub.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                    <Mail size={12} color="#555" />
                    <span style={{ fontSize: 12, flex: 1 }}>{sub.email}</span>
                    <span style={{ fontSize: 9, color: 'rgba(244,239,231,0.3)' }}>{new Date(sub.subscribed_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#555', textTransform: 'uppercase', fontWeight: 600 }}>Issues</div>
              <button onClick={() => setEditingIssue(NEW_ISSUE)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: '#6d001a', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", padding: 0 }}>
                <Plus size={12} /> New Issue
              </button>
            </div>
            {issues.length === 0 ? (
              <div style={{ border: '1px dashed rgba(255,255,255,0.08)', padding: '40px', textAlign: 'center', borderRadius: 4 }}>
                <div style={{ fontSize: 12, color: 'rgba(244,239,231,0.2)', marginBottom: 8 }}>No issues yet</div>
                <button onClick={() => setEditingIssue(NEW_ISSUE)} style={{ padding: '6px 14px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
                  Create your first issue
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {issues.map(issue => (
                  <div key={issue.id} onClick={() => setEditingIssue(issue)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, cursor: 'pointer' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{issue.title}</div>
                      <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)' }}>{new Date(issue.created_at).toLocaleDateString()} · {issue.sent_at ? 'Sent' : 'Draft'}</div>
                    </div>
                    {issue.sent_at ? <Send size={12} color="#6d001a" /> : <span style={{ fontSize: 9, padding: '2px 6px', background: 'rgba(244,239,231,0.08)', color: 'rgba(244,239,231,0.4)', borderRadius: 2 }}>Draft</span>}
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

function FilmsTab() {
  const [films, setFilms] = useState<FilmType[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');
  const isMobile = useIsMobile();
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const load = async () => {
    const all = await getAllFilms();
    setFilms(all);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    const supabase = await supabasePromise;
    const body = {
      title: editing.title, year: editing.year, synopsis: editing.synopsis,
      director: editing.director, genres: editing.genres || [],
      poster_url: editing.portrait, hero_url: editing.hero,
      trailer_url: editing.trailer_url || null, runtime: editing.runtime || null,
      language: editing.language, origin_country: editing.originCountry,
      rating: editing.rating, resolution: editing.resolution, audio: editing.audio,
      studio: editing.studio, movement: editing.movement,
      mood: editing.mood || [], themes: editing.themes || [], craft: editing.craft || [],
      availability: editing.availability || 'free', film_type: editing.type,
      arthouse: editing.arthouse || false,
      status: editing.status || 'draft',
    };
    if (editing.id) {
      await (supabase.from('films') as any).update(body).eq('id', editing.id);
    }
    clearCache();
    setSaving(false);
    setEditing(null);
    load();
  };

  const filtered = films.filter(f =>
    f.title.toLowerCase().includes(q.toLowerCase()) ||
    f.director?.toLowerCase().includes(q.toLowerCase())
  );

  if (editing) {
    return (
      <div>
        <button onClick={() => setEditing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(244,239,231,0.4)', fontSize: 11, fontFamily: "'Inter', sans-serif", padding: 0, marginBottom: 20 }}>← Back to Films</button>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 20 }}>Edit Film — {editing.title}</h2>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 20 }}>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Title</label>
            <input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Year</label>
            <input value={editing.year} onChange={e => setEditing({ ...editing, year: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Director</label>
            <input value={editing.director} onChange={e => setEditing({ ...editing, director: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Genres (comma-separated)</label>
            <input value={(editing.genres || []).join(', ')} onChange={e => setEditing({ ...editing, genres: e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean) })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Language</label>
            <input value={editing.language} onChange={e => setEditing({ ...editing, language: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Country</label>
            <input value={editing.originCountry} onChange={e => setEditing({ ...editing, originCountry: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Runtime (min)</label>
            <input type="number" value={editing.runtime || ''} onChange={e => setEditing({ ...editing, runtime: parseInt(e.target.value) || undefined })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Studio</label>
            <input value={editing.studio || ''} onChange={e => setEditing({ ...editing, studio: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Synopsis</label>
          <textarea rows={5} value={editing.synopsis || ''} onChange={e => setEditing({ ...editing, synopsis: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2, resize: 'vertical', lineHeight: 1.6 }} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 20 }}>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Poster URL</label>
            <input value={editing.portrait || ''} onChange={e => setEditing({ ...editing, portrait: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Hero URL</label>
            <input value={editing.hero || ''} onChange={e => setEditing({ ...editing, hero: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Trailer URL</label>
            <input value={editing.trailerUrl || ''} onChange={e => setEditing({ ...editing, trailerUrl: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Rating</label>
            <input value={editing.rating || ''} onChange={e => setEditing({ ...editing, rating: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Type</label>
            <select value={editing.type || 'Film'} onChange={e => setEditing({ ...editing, type: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }}>
              {['Film', 'Short', 'Series', 'Documentary'].map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Availability</label>
            <select value={editing.availability || 'free'} onChange={e => setEditing({ ...editing, availability: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }}>
              {['free', 'subscription', 'rental', 'purchase'].map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(244,239,231,0.5)' }}>
            <input type="checkbox" checked={editing.arthouse || false} onChange={e => setEditing({ ...editing, arthouse: e.target.checked })} /> Arthouse Original
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(244,239,231,0.5)' }}>
            <input type="checkbox" checked={(editing.status || 'draft') === 'published'} onChange={e => setEditing({ ...editing, status: e.target.checked ? 'published' : 'draft' })} /> Published
          </label>
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <button onClick={save} disabled={!editing.title.trim() || saving} style={{ padding: '10px 24px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
          <button onClick={() => setEditing(null)} style={{ padding: '10px 24px', background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', color: 'rgba(244,239,231,0.5)', fontSize: 11, fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Films</h2>
          <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', margin: 0 }}>Browse and edit all films in the database</p>
        </div>
        <div style={{ position: 'relative', width: 280 }}>
          <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#555' }} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search films..." style={{ width: '100%', padding: '9px 12px 9px 34px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
        </div>
      </div>

      {loading ? (
        <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)' }}>Loading...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {filtered.map(film => (
            <div key={film.id} onClick={() => setEditing(film)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2, cursor: 'pointer' }}>
              <div style={{ width: 36, height: 36, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                <img src={film.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{film.title}</div>
                <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)' }}>{film.year} · {film.director} · {film.genres?.[0] || ''}</div>
              </div>
              {film.arthouse && <Star size={12} color="#6d001a" />}
              <span style={{ fontSize: 9, padding: '2px 8px', background: 'rgba(255,255,255,0.06)', color: 'rgba(244,239,231,0.4)', borderRadius: 2 }}>{film.status || 'draft'}</span>
            </div>
          ))}
          {filtered.length === 0 && <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.2)', textAlign: 'center', padding: 40 }}>No films match your search</div>}
        </div>
      )}
    </div>
  );
}

// ─── Creators Tab ─────────────────────────────────────────────────────────────

function CreatorsTab() {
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
      .select('id, display_name, email, role, created_at')
      .eq('role', 'creator')
      .order('created_at', { ascending: false });
    if (profs) setProfiles(profs);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleDecision = async (id: number, userId: string, decision: 'approved' | 'rejected') => {
    setProcessing(id);
    const supabase = await supabasePromise;
    await (supabase.from('creator_applications') as any)
      .update({ status: decision, reviewed_at: new Date().toISOString() }).eq('id', id);
    if (decision === 'approved') {
      await (supabase.from('profiles') as any).update({ role: 'creator' }).eq('id', userId);
    }
    setProcessing(null);
    load();
  };

  if (loading) return <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)' }}>Loading...</div>;

  const pending = applications.filter(a => a.status === 'pending');
  const reviewed = applications.filter(a => a.status !== 'pending');

  return (
    <div>
      <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Creator Management</h2>
      <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', marginBottom: 24 }}>
        {pending.length} pending applications · {profiles.length} active creators
      </p>

      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {['pending', 'approved'].map(t => (
          <button key={t} onClick={() => setTab(t as any)}
            style={{ padding: '10px 20px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: 11, fontWeight: tab === t ? 700 : 400, letterSpacing: '0.12em', textTransform: 'uppercase', color: tab === t ? '#F4EFE7' : 'rgba(244,239,231,0.35)', borderBottom: tab === t ? '2px solid #6d001a' : '2px solid transparent', marginBottom: -1 }}>
            {t === 'pending' ? `Pending (${pending.length})` : `Reviewed (${reviewed.length})`}
          </button>
        ))}
      </div>

      {tab === 'pending' ? (
        pending.length === 0 ? (
          <div style={{ border: '1px dashed rgba(255,255,255,0.08)', padding: '60px 40px', textAlign: 'center', borderRadius: 4 }}>
            <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.2)' }}>No pending applications</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pending.map(app => (
              <div key={app.id} style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{app.name || 'Unknown'}</div>
                    <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)' }}>{app.email} · {new Date(app.created_at).toLocaleDateString()}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => handleDecision(app.id, app.user_id, 'approved')} disabled={processing === app.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'rgba(109,0,26,0.15)', border: '1px solid rgba(109,0,26,0.3)', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#6d001a', borderRadius: 2 }}>
                      <Check size={12} /> Approve
                    </button>
                    <button onClick={() => handleDecision(app.id, app.user_id, 'rejected')} disabled={processing === app.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: '#e05555', borderRadius: 2 }}>
                      <X size={12} /> Reject
                    </button>
                  </div>
                </div>
                {app.bio && <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.5)', lineHeight: 1.5, marginBottom: 6 }}>{app.bio}</div>}
                {app.portfolio && <div style={{ fontSize: 10, color: '#6d001a' }}>Portfolio: {app.portfolio}</div>}
              </div>
            ))}
          </div>
        )
      ) : (
        <div>
          {reviewed.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#555', textTransform: 'uppercase', marginBottom: 8, fontWeight: 600 }}>Reviewed Applications</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {reviewed.slice(0, 20).map(app => (
                  <div key={app.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                    <span style={{ flex: 1, fontSize: 12 }}>{app.name || 'Unknown'}</span>
                    <span style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)' }}>{app.email}</span>
                    <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', background: app.status === 'approved' ? 'rgba(109,0,26,0.15)' : 'rgba(224,85,85,0.08)', color: app.status === 'approved' ? '#6d001a' : '#e05555', borderRadius: 2 }}>{app.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#555', textTransform: 'uppercase', marginBottom: 8, fontWeight: 600 }}>Active Creators ({profiles.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {profiles.map(p => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
                  <span style={{ flex: 1, fontSize: 12 }}>{p.display_name || 'Unknown'}</span>
                  <span style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)' }}>{p.email}</span>
                  <span style={{ padding: '2px 8px', fontSize: 9, background: 'rgba(109,0,26,0.15)', color: '#6d001a', borderRadius: 2 }}>Creator</span>
                </div>
              ))}
              {profiles.length === 0 && <div style={{ fontSize: 12, color: 'rgba(244,239,231,0.2)', textAlign: 'center', padding: 20 }}>No creators yet</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Upload Film Tab ──────────────────────────────────────────────────────────

const EMPTY_FILM_FORM = {
  title: '', year: '', director: '', genres: '', language: '', origin_country: '',
  runtime: '', tagline: '', studio: '', film_type: 'Film', rating: '', synopsis: '',
  availability: 'free', arthouse: false,
  original_title: '', movement: '', mood: '', themes: '', craft: '', festivals: '',
  awards: '', filmmaker_notes: '',
};

function slugifyTitle(t: string): string {
  return (t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) || 'film';
}

function splitList(s: string): string[] {
  return s ? s.split(',').map(x => x.trim()).filter(Boolean) : [];
}

function UploadFilmTab({ films }: { films: FilmType[] }) {
  const [form, setForm] = useState(EMPTY_FILM_FORM);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [heroFile, setHeroFile] = useState<File | null>(null);
  const [posterUrl, setPosterUrl] = useState('');
  const [heroUrl, setHeroUrl] = useState('');
  const [trailerUrl, setTrailerUrl] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [error, setError] = useState('');
  const isMobile = useIsMobile();
  const fileRef = useRef<HTMLInputElement>(null);
  const posterRef = useRef<HTMLInputElement>(null);
  const heroRef = useRef<HTMLInputElement>(null);
  const originals = films.filter(f => f.arthouse);

  const set = (k: keyof typeof EMPTY_FILM_FORM, v: any) => setForm(prev => ({ ...prev, [k]: v }));

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, kind: 'video' | 'poster' | 'hero') => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (kind === 'video') {
      if (selected.size > 10 * 1024 * 1024 * 1024) { setError('Video exceeds 10GB limit'); return; }
      setVideoFile(selected);
    } else if (kind === 'poster') {
      setPosterFile(selected);
      setPosterUrl(URL.createObjectURL(selected));
    } else {
      setHeroFile(selected);
      setHeroUrl(URL.createObjectURL(selected));
    }
    setError('');
  };

  const uniqueSlug = async (supabase: any, base: string) => {
    let attempt = base;
    let n = 2;
    while (true) {
      const { data } = await (supabase.from('films') as any).select('id').eq('slug', attempt).limit(1);
      if (!data || data.length === 0) return attempt;
      attempt = `${base}-${n++}`;
    }
  };

  const handleSubmit = async () => {
    if (!form.title.trim() || !videoFile) return;
    setUploading(true);
    setError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setError('You must be logged in'); setUploading(false); return; }

      const ext = (f: File) => f.name.split('.').pop() || 'bin';
      const ts = Date.now();

      const videoPath = `${user.id}/${ts}-film.${ext(videoFile)}`;
      const { error: videoError } = await supabase.storage.from('films').upload(videoPath, videoFile);
      if (videoError) { setError(videoError.message); setUploading(false); return; }
      const { data: { publicUrl: videoUrl } } = supabase.storage.from('films').getPublicUrl(videoPath);

      let poster = '';
      if (posterFile) {
        const p = `${user.id}/${ts}-poster.${ext(posterFile)}`;
        const { error: perr } = await supabase.storage.from('film-images').upload(p, posterFile);
        if (perr) { setError(perr.message); setUploading(false); return; }
        poster = supabase.storage.from('film-images').getPublicUrl(p).data.publicUrl;
      }

      let hero = '';
      if (heroFile) {
        const h = `${user.id}/${ts}-hero.${ext(heroFile)}`;
        const { error: herr } = await supabase.storage.from('film-images').upload(h, heroFile);
        if (herr) { setError(herr.message); setUploading(false); return; }
        hero = supabase.storage.from('film-images').getPublicUrl(h).data.publicUrl;
      }

      const slug = await uniqueSlug(supabase, slugifyTitle(form.title));

      const { error: filmError } = await (supabase.from('films') as any).insert({
        title: form.title.trim(),
        slug,
        year: form.year || '',
        synopsis: form.synopsis || null,
        video_url: videoUrl,
        poster_url: poster || null,
        hero_url: hero || null,
        trailer_url: trailerUrl.trim() || null,
        director: form.director || null,
        genres: splitList(form.genres),
        language: form.language || null,
        origin_country: form.origin_country || null,
        runtime: form.runtime ? parseInt(form.runtime, 10) || null : null,
        tagline: form.tagline || null,
        studio: form.studio || null,
        film_type: form.film_type,
        rating: form.rating || null,
        availability: form.availability || 'free',
        arthouse: form.arthouse,
        original_title: form.original_title || null,
        movement: form.movement || null,
        mood: splitList(form.mood),
        themes: splitList(form.themes),
        craft: splitList(form.craft),
        festivals: splitList(form.festivals),
        awards: form.awards || null,
        filmmaker_notes: form.filmmaker_notes || null,
        status: 'published',
        visibility: 'public',
        creator_id: user.id,
      });

      if (filmError) { setError(filmError.message); setUploading(false); return; }

      clearCache();
      setUploaded(true);
    } catch (err: any) {
      setError(err?.message || 'Upload failed');
    }
    setUploading(false);
  };

  const ready = form.title.trim() && videoFile;

  const inputStyle: React.CSSProperties = { width: '100%', padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2, boxSizing: 'border-box' };
  const labelStyle: React.CSSProperties = { fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block', marginBottom: 6 };

  const field = (label: string, key: keyof typeof EMPTY_FILM_FORM, placeholder = '', opts?: { type?: string }) => (
    <div>
      <label style={labelStyle}>{label}</label>
      <input type={opts?.type || 'text'} value={String(form[key] ?? '')} onChange={e => set(key, e.target.value)} placeholder={placeholder} style={inputStyle} />
    </div>
  );

  const imageDrop = (label: string, ref: React.RefObject<HTMLInputElement | null>, kind: 'poster' | 'hero', src: string, ratio: string, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void) => (
    <div>
      <label style={labelStyle}>{label}</label>
      <div onClick={() => ref.current?.click()} style={{ border: `2px dashed ${src ? 'rgba(109,0,26,0.5)' : 'rgba(109,0,26,0.25)'}`, borderRadius: 2, cursor: 'pointer', overflow: 'hidden', position: 'relative', aspectRatio: ratio, background: 'rgba(255,255,255,0.02)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={onChange} />
        {src ? (
          <img src={src} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.35)', fontFamily: "'Inter', sans-serif", textAlign: 'center', padding: 12 }}>Click to upload</div>
        )}
      </div>
    </div>
  );

  if (uploaded) {
    return (
      <div>
        <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 6 }}>Film Published</h2>
        <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', marginBottom: 24 }}><strong style={{ color: '#F4EFE7' }}>{form.title}</strong> is now live on Arthouse and visible to all members.</p>
        <button onClick={() => { setForm(EMPTY_FILM_FORM); setVideoFile(null); setPosterFile(null); setHeroFile(null); setPosterUrl(''); setHeroUrl(''); setTrailerUrl(''); setShowMore(false); setError(''); setUploaded(false); }} style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#6d001a', border: 'none', padding: '10px 22px', fontFamily: "'Inter', sans-serif", fontWeight: 600, fontSize: 11, letterSpacing: '0.1em', color: '#F4EFE7', textTransform: 'uppercase', cursor: 'pointer', borderRadius: 2 }}>
          <Plus size={12} /> Upload Another Film
        </button>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 6 }}>Upload Film</h2>
      <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', marginBottom: 24 }}>Publish a film to the platform immediately — no review queue.</p>

      <input ref={fileRef} type="file" accept="video/mp4,video/webm,video/quicktime" style={{ display: 'none' }} onChange={e => handleFileChange(e, 'video')} />
      <div onClick={() => fileRef.current?.click()} style={{ border: `2px dashed ${videoFile ? 'rgba(109,0,26,0.5)' : 'rgba(109,0,26,0.25)'}`, padding: '40px 32px', textAlign: 'center', marginBottom: 20, cursor: 'pointer', borderRadius: 2 }}>
        {videoFile ? (
          <div>
            <div style={{ fontSize: 13, color: '#C0C0C0', marginBottom: 4 }}>{videoFile.name}</div>
            <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)' }}>{(videoFile.size / (1024 * 1024 * 1024)).toFixed(2)} GB</div>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 14, color: 'rgba(244,239,231,0.5)', marginBottom: 8 }}>Drop your film file here or click to browse</div>
            <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.2)' }}>Supports MP4, WebM, MOV &middot; Max 10GB</div>
          </>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 20 }}>
        {imageDrop('Poster Image (2:3)', posterRef, 'poster', posterUrl, '2/3', e => handleFileChange(e, 'poster'))}
        {imageDrop('Hero Image (16:9)', heroRef, 'hero', heroUrl, '16/9', e => handleFileChange(e, 'hero'))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {field('Film Title', 'title', 'Enter film title')}
        {field('Release Year', 'year', '2025')}
        {field('Director', 'director', 'e.g. Denis Villeneuve')}
        {field('Genres (comma-separated)', 'genres', 'Drama, Thriller')}
        {field('Language', 'language', 'English')}
        {field('Country', 'origin_country', 'USA')}
        {field('Runtime (minutes)', 'runtime', '120', { type: 'number' })}
        {field('Studio', 'studio', 'A24')}
        {field('Tagline', 'tagline', 'One line that captures the film')}
        {field('Rating', 'rating', 'e.g. PG-13')}
        <div>
          <label style={labelStyle}>Film Type</label>
          <select value={form.film_type} onChange={e => set('film_type', e.target.value)} style={inputStyle}>
            {['Film', 'Short', 'Series', 'Documentary'].map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label style={labelStyle}>Availability</label>
          <select value={form.availability} onChange={e => set('availability', e.target.value)} style={inputStyle}>
            {['free', 'subscription', 'rental', 'purchase'].map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <label style={labelStyle}>Synopsis</label>
        <textarea rows={4} value={form.synopsis} onChange={e => set('synopsis', e.target.value)} placeholder="Enter synopsis" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.6 }} />
      </div>

      <div style={{ marginBottom: 16 }}>
        <label style={labelStyle}>Trailer URL</label>
        <input type="text" value={trailerUrl} onChange={e => setTrailerUrl(e.target.value)} placeholder="https://youtube.com/..." style={inputStyle} />
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(244,239,231,0.5)', marginBottom: 16 }}>
        <input type="checkbox" checked={form.arthouse} onChange={e => set('arthouse', e.target.checked)} /> Arthouse Original
      </label>

      <button onClick={() => setShowMore(s => !s)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: '#6d001a', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600, fontFamily: "'Inter', sans-serif", padding: 0, marginBottom: showMore ? 16 : 24 }}>
        {showMore ? <ChevronUp size={13} /> : <ChevronDown size={13} />} More Details
      </button>

      {showMore && (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 24, padding: '16px', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 }}>
          {field('Original Title', 'original_title')}
          {field('Movement', 'movement', 'e.g. French New Wave')}
          {field('Mood (comma-separated)', 'mood', 'Haunting, Meditative')}
          {field('Themes (comma-separated)', 'themes', 'Memory, Grief')}
          {field('Craft (comma-separated)', 'craft', 'Cinematography, Editing')}
          {field('Festivals (comma-separated)', 'festivals', 'Cannes, TIFF')}
          {field('Awards', 'awards', 'Best Director, 2024')}
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>Filmmaker Notes</label>
            <textarea rows={3} value={form.filmmaker_notes} onChange={e => set('filmmaker_notes', e.target.value)} placeholder="Director's statement, context..." style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.6 }} />
          </div>
        </div>
      )}

      {error && <div style={{ padding: '10px 14px', background: 'rgba(255,0,0,0.08)', border: '1px solid rgba(255,0,0,0.2)', color: '#ff6b6b', fontSize: 12, marginBottom: 16, borderRadius: 2 }}>{error}</div>}

      <button onClick={handleSubmit} disabled={!ready || uploading}
        style={{ display: 'flex', alignItems: 'center', gap: 8, background: ready ? '#6d001a' : 'rgba(255,255,255,0.06)', border: 'none', padding: '10px 24px', fontFamily: "'Inter', sans-serif", fontWeight: 600, fontSize: 11, letterSpacing: '0.1em', color: ready ? '#F4EFE7' : 'rgba(244,239,231,0.3)', textTransform: 'uppercase', cursor: ready ? 'pointer' : 'default', borderRadius: 2 }}>
        <UploadIcon size={13} /> {uploading ? 'Publishing...' : 'Publish Film'}
      </button>

      {originals.length > 0 && (
        <div style={{ marginTop: 40 }}>
          <div style={{ fontSize: 11, letterSpacing: '0.14em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>Previously Published</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
            {originals.map(film => (
              <div key={film.id} style={{ background: '#151515', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 4, padding: '16px' }}>
                <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                  <div style={{ width: 48, height: 64, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                    <img src={film.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>{film.title}</div>
                    <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.4)' }}>{film.year} · {film.director}</div>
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
      <div onClick={() => setOpen(!open)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', cursor: 'pointer', borderRadius: 2, fontSize: 13, color: selected ? '#F4EFE7' : 'rgba(244,239,231,0.3)' }}>
        {selected ? <><Film size={13} color="#6d001a" /> {selected.title} <span style={{ color: '#555', fontSize: 11 }}>({selected.year})</span></> : <span>{placeholder || 'Select film...'}</span>}
      </div>
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50, marginTop: 4, background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2, maxHeight: 280, overflow: 'auto' }}>
          <div style={{ padding: '8px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search..." style={{ width: '100%', padding: '6px 10px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          {filtered.map(f => (
            <div key={f.id} onClick={() => { onChange(f.id); setOpen(false); setQ(''); }} style={{ padding: '8px 12px', cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8, background: f.id === value ? 'rgba(109,0,26,0.12)' : 'transparent', color: f.id === value ? '#F4EFE7' : 'rgba(244,239,231,0.7)' }}>
              <Film size={12} color="#6d001a" /> {f.title} <span style={{ color: '#555', fontSize: 10 }}>{f.year}</span>
            </div>
          ))}
          {filtered.length === 0 && <div style={{ padding: '12px', fontSize: 11, color: 'rgba(244,239,231,0.3)', textAlign: 'center' }}>No films found</div>}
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
  section_type: 'row' | 'themes' | 'director';
  meta: any;
  film_ids: number[];
  enabled: boolean;
  sort_order: number;
}

const sectionInput: React.CSSProperties = { width: '100%', maxWidth: 480, padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2, boxSizing: 'border-box' };
const sectionTextarea: React.CSSProperties = { ...sectionInput, resize: 'vertical', lineHeight: 1.5, maxWidth: 480 };
const miniInput: React.CSSProperties = { flex: 1, padding: '7px 10px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 };

function FilmPicker({ label, ids, onIds, films }: { label: string; ids: number[]; onIds: (ids: number[]) => void; films: FilmType[] }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.45)', fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>{label}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {ids.map(id => {
          const f = films.find(x => x.id === id);
          return (
            <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(109,0,26,0.15)', border: '1px solid rgba(109,0,26,0.35)', padding: '4px 8px', fontSize: 11, color: '#F4EFE7', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
              {f?.title || `Film #${id}`}
              <button onClick={() => onIds(ids.filter(x => x !== id))} title="Remove" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(244,239,231,0.4)', padding: 0, display: 'inline-flex' }}><X size={11} /></button>
            </span>
          );
        })}
        {ids.length === 0 && <span style={{ fontSize: 11, color: 'rgba(244,239,231,0.25)', fontFamily: "'Inter', sans-serif" }}>No films yet</span>}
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
        <span style={{ fontSize: 11, color: 'rgba(244,239,231,0.45)', fontFamily: "'Inter', sans-serif" }}>Themes (tabs)</span>
        <button onClick={() => setThemes([...themes, { title: '', description: '', film_ids: [] }])} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: '1px dashed rgba(255,255,255,0.2)', color: 'rgba(244,239,231,0.6)', padding: '5px 10px', fontSize: 11, cursor: 'pointer', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}><Plus size={11} /> Add theme</button>
      </div>
      {themes.map((t: any, i: number) => (
        <div key={i} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 3, padding: 12, marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <input value={t.title || ''} onChange={e => setThemes(themes.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} placeholder="Theme title" style={miniInput} />
            <button onClick={() => setThemes(themes.filter((_, j) => j !== i))} title="Remove theme" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(244,239,231,0.4)', display: 'inline-flex' }}><Trash2 size={13} /></button>
          </div>
          <textarea value={t.description || ''} onChange={e => setThemes(themes.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} placeholder="Theme description" rows={2} style={{ ...sectionTextarea, maxWidth: '100%' }} />
          <div style={{ marginTop: 8 }}>
            <FilmPicker label="Films" ids={t.film_ids || []} onIds={ids => setThemes(themes.map((x, j) => j === i ? { ...x, film_ids: ids } : x))} films={films} />
          </div>
        </div>
      ))}
      {themes.length === 0 && <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.3)', fontFamily: "'Inter', sans-serif" }}>No themes yet — add one to show the "Because You Connected" section.</div>}
    </div>
  );
}

function HomepageTab({ films }: { films: FilmType[] }) {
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
        const payload = { key: s.key, title: s.title, section_type: s.section_type, meta: s.meta, film_ids: s.film_ids, enabled: s.enabled, sort_order: s.sort_order };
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

  return (
    <div style={{ padding: isMobile ? '4px' : '24px 32px 40px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 18, fontFamily: "'Syne', sans-serif", fontWeight: 800, color: '#F4EFE7' }}>Homepage Sections</div>
          <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.4)', fontFamily: "'Inter', sans-serif", marginTop: 2 }}>Editorial rails rendered on /dashboard, ordered by sort order</div>
        </div>
        <button onClick={save} disabled={saving || loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#6d001a', color: '#F4EFE7', border: 'none', padding: '9px 18px', fontFamily: "'Inter', sans-serif", fontSize: 12, fontWeight: 700, cursor: 'pointer', borderRadius: 2, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          <Save size={13} /> {saving ? 'Saving…' : saved ? 'Saved' : 'Save All'}
        </button>
      </div>
      {errorMsg && <div style={{ padding: '10px 14px', background: 'rgba(109,0,26,0.15)', border: '1px solid rgba(109,0,26,0.4)', color: '#ff8a9a', fontSize: 12, fontFamily: "'Inter', sans-serif", marginBottom: 16 }}>{errorMsg}</div>}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.7s linear infinite' }} />
        </div>
      ) : (
        sections.map(s => (
          <div key={s.key} style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 4, padding: 18, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#6d001a', fontWeight: 700, fontFamily: "'Inter', sans-serif", marginBottom: 6 }}>{s.key} · {s.section_type}</div>
                <input value={s.title} onChange={e => patch(s.key, x => ({ ...x, title: e.target.value }))} style={sectionInput} placeholder="Section title" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, color: s.enabled ? '#6d001a' : 'rgba(244,239,231,0.3)', fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>{s.enabled ? 'LIVE' : 'HIDDEN'}</span>
                <button onClick={() => patch(s.key, x => ({ ...x, enabled: !x.enabled }))} title="Toggle" style={{ width: 36, height: 18, borderRadius: 9, border: 'none', cursor: 'pointer', background: s.enabled ? '#6d001a' : '#333', position: 'relative' }}>
                  <span style={{ position: 'absolute', top: 2, left: s.enabled ? 18 : 2, width: 14, height: 14, borderRadius: '50%', background: '#F4EFE7', transition: 'left 0.15s' }} />
                </button>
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
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12, marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.45)', fontFamily: "'Inter', sans-serif", marginBottom: 6 }}>Director name</div>
                    <input value={s.meta.name || ''} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, name: e.target.value } }))} style={sectionInput} placeholder="e.g. Christopher Nolan" />
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.45)', fontFamily: "'Inter', sans-serif", marginBottom: 6 }}>Stats (comma separated)</div>
                    <input value={(s.meta.stats || []).join(', ')} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, stats: e.target.value.split(',').map((v: string) => v.trim()).filter(Boolean) } }))} style={sectionInput} placeholder="12 Films, 25-Year Career" />
                  </div>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.45)', fontFamily: "'Inter', sans-serif", marginBottom: 6 }}>Portrait URL</div>
                  <input value={s.meta.portrait_url || ''} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, portrait_url: e.target.value } }))} style={sectionInput} placeholder="/assets/images/directors/Christopher Nolan.webp" />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.45)', fontFamily: "'Inter', sans-serif", marginBottom: 6 }}>Bio</div>
                  <textarea value={s.meta.bio || ''} onChange={e => patch(s.key, x => ({ ...x, meta: { ...x.meta, bio: e.target.value } }))} rows={3} style={sectionTextarea} placeholder="Short editorial bio" />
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

function HeroTab({ films }: { films: FilmType[] }) {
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
      const { data } = await (supabase.from('hero_config') as any).select('*').order('slide_index').limit(3);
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

  if (loading) return <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)' }}>Loading...</div>;

  const previewSlide = slides[previewIdx] || slides[0];
  const previewFilm = films.find(f => f.id === previewSlide?.film_id);
  const previewCompanions = (previewSlide?.companion_film_ids || [])
    .map(id => films.find(f => f.id === id)).filter(Boolean) as FilmType[];
  const landingFilm = films.find(f => f.id === featuredFilmId);

  const renderSlideEditor = (slide: HeroSlide, idx: number) => {
    const selectedFilm = films.find(f => f.id === slide.film_id);
    const companionFilms = slide.companion_film_ids.map(id => films.find(f => f.id === id)).filter(Boolean) as FilmType[];
    return (
      <div style={{ background: '#151515', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 4, padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'rgba(109,0,26,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#6d001a' }}>{idx + 1}</span>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Slide {idx + 1}</span>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'rgba(244,239,231,0.5)' }}>
            <input type="checkbox" checked={slide.active} onChange={e => updateSlide(idx, { active: e.target.checked })} /> Active
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Label</label>
            <input value={slide.label} onChange={e => updateSlide(idx, { label: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Subtitle (optional)</label>
            <input value={slide.subtitle || ''} onChange={e => updateSlide(idx, { subtitle: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Featured Film</label>
          <div onClick={e => e.stopPropagation()}>
            <FilmSearchInput films={films} value={slide.film_id} onChange={id => updateSlide(idx, { film_id: id })} />
          </div>
          {selectedFilm && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, padding: '8px 12px', background: 'rgba(109,0,26,0.06)', borderRadius: 2 }}>
              <div style={{ width: 36, height: 36, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                <img src={selectedFilm.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>{selectedFilm.title}</div>
                <div style={{ fontSize: 10, color: '#555' }}>{selectedFilm.year} · {selectedFilm.genres?.[0] || ''}</div>
              </div>
            </div>
          )}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Note type</label>
          <select value={slide.note_mode} onChange={e => updateSlide(idx, { note_mode: e.target.value as HeroSlide['note_mode'] })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }}>
            <option value="curator">Curator&rsquo;s note</option>
            <option value="essay">Essay excerpt</option>
            <option value="tagline">Tagline</option>
          </select>
        </div>

        {slide.note_mode === 'tagline' ? (
          <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(109,0,26,0.06)', borderRadius: 2, fontSize: 12, color: 'rgba(244,239,231,0.5)', lineHeight: 1.5 }}>
            {selectedFilm?.tagline ? <>Uses the film&rsquo;s tagline: <span style={{ fontStyle: 'italic', color: 'rgba(244,239,231,0.75)' }}>&ldquo;{selectedFilm.tagline}&rdquo;</span></> : 'Tagline mode shows the selected film\u2019s own tagline. Pick a film to preview it.'}
          </div>
        ) : (
          <>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>
                {slide.note_mode === 'essay' ? 'Essay excerpt' : 'Curator note'}
              </label>
              <textarea rows={3} value={slide.curator_note || ''} onChange={e => updateSlide(idx, { curator_note: e.target.value })} placeholder={slide.note_mode === 'essay' ? 'Paste the essay excerpt here...' : "Write a curator note for this week's selection..."} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2, resize: 'vertical' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
              <div>
                <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Byline</label>
                <input value={slide.note_author || ''} onChange={e => updateSlide(idx, { note_author: e.target.value })} placeholder="Arthouse Editorial" style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
              </div>
              {slide.note_mode === 'essay' && (
                <div>
                  <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Read essay</label>
                  <select value={slide.essay_article_id || ''} onChange={e => updateSlide(idx, { essay_article_id: e.target.value ? parseInt(e.target.value, 10) : null })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }}>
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
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Companion Films (shown alongside this week's pick)</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {companionFilms.map(f => (
              <span key={f.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: 'rgba(109,0,26,0.1)', borderRadius: 2, fontSize: 11, color: '#C0C0C0' }}>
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
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Tags</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {slide.tags.map((tag, ti) => (
              <span key={ti} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: 'rgba(255,255,255,0.06)', borderRadius: 2, fontSize: 11, color: '#C0C0C0' }}>
                {tag}
                <span onClick={e => { e.stopPropagation(); updateSlide(idx, { tags: slide.tags.filter((_, i) => i !== ti) }); }} style={{ cursor: 'pointer', color: '#e05555' }}><X size={11} /></span>
              </span>
            ))}
          </div>
          <div onClick={e => e.stopPropagation()}>
            <input placeholder="Type a tag and press Enter" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const val = (e.target as HTMLInputElement).value.trim(); if (val) { updateSlide(idx, { tags: [...slide.tags, val] }); (e.target as HTMLInputElement).value = ''; } } }} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
          </div>
        </div>
      </div>
    );
  };

  const previewPanel = (
    <div>
      <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#555', textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Live Preview — Slide {previewIdx + 1}</div>
      <div style={{ position: 'relative', aspectRatio: '16/9', overflow: 'hidden', background: '#111111', border: '1px solid rgba(255,255,255,0.08)' }}>
        <img src={previewFilm?.hero || previewFilm?.portrait || ''} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.5) saturate(0.85)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(110deg, rgba(17,17,17,0.7) 0%, rgba(17,17,17,0.2) 50%, transparent 70%)' }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '60%', background: 'linear-gradient(to top, #111111 0%, transparent 100%)' }} />
        <div style={{ position: 'absolute', bottom: 16, left: 18, maxWidth: '70%' }}>
          <div style={{ fontSize: 8, letterSpacing: '0.22em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 700, fontFamily: "'Inter', sans-serif", marginBottom: 6 }}>{previewSlide?.label || 'Featured Film'}</div>
          <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 18, lineHeight: 1, letterSpacing: '-0.02em', color: '#F4EFE7', margin: '0 0 6px' }}>{previewFilm?.title || '—'}</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 9, color: 'rgba(244,239,231,0.45)' }}>{previewFilm?.year || '—'}</span>
            <span style={{ width: 1, height: 8, background: '#6d001a' }} />
            <span style={{ fontSize: 9, color: 'rgba(244,239,231,0.45)' }}>{previewFilm?.genres?.[0] || ''}</span>
          </div>
          {previewSlide?.note_mode === 'tagline' ? (
            previewFilm?.tagline && (
              <p style={{ fontSize: 10, lineHeight: 1.5, color: 'rgba(244,239,231,0.6)', margin: '0 0 10px', fontStyle: 'italic' }}>"{previewFilm.tagline}"</p>
            )
          ) : (
            previewSlide?.curator_note && (
              <>
                <p style={{ fontSize: 10, lineHeight: 1.5, color: 'rgba(244,239,231,0.6)', margin: '0 0 6px', fontStyle: 'italic' }}>"{previewSlide.curator_note}"</p>
                <div style={{ fontSize: 9, color: 'rgba(244,239,231,0.3)', marginBottom: 8 }}>— {previewSlide.note_author || 'Arthouse Editorial'}</div>
              </>
            )
          )}
          {(previewSlide?.tags || []).length > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
              {(previewSlide?.tags || []).map((t, i) => (
                <span key={i} style={{ padding: '2px 8px', background: 'rgba(109,0,26,0.2)', fontSize: 8, color: '#C0C0C0', fontFamily: "'Inter', sans-serif" }}>{t}</span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#6d001a', border: '1px solid #6d001a', padding: '8px 18px', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 9, letterSpacing: '0.12em', color: '#F4EFE7', textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
              <Play size={10} fill="#F4EFE7" color="#F4EFE7" /> Watch Now
            </button>
            {previewSlide?.note_mode === 'essay' && previewSlide.essay_article_id && (
              <button style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px solid rgba(244,239,231,0.5)', padding: '8px 18px', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 9, letterSpacing: '0.12em', color: '#F4EFE7', textTransform: 'uppercase', cursor: 'pointer', clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px))' }}>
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
      <p style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)', marginTop: 10, lineHeight: 1.6 }}>
        The preview updates live as you edit. Use the chips above to switch slides.
      </p>
    </div>
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Hero & Featured Content</h2>
          <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', margin: 0 }}>Dashboard hero slides, landing featured film & tagline</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {saved && <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6d001a', fontWeight: 600 }}><Check size={13} /> Saved</span>}
          <button onClick={saveAll} disabled={!dirty || saving} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: dirty && !saving ? '#6d001a' : 'rgba(255,255,255,0.06)', border: 'none', cursor: dirty && !saving ? 'pointer' : 'not-allowed', color: dirty && !saving ? '#F4EFE7' : 'rgba(244,239,231,0.2)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
            <Save size={13} /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {saveError && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 20, padding: '12px 16px', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.3)', borderRadius: 4, fontSize: 12, color: '#f0a5a5', lineHeight: 1.5 }}>
          <X size={13} style={{ marginTop: 2, cursor: 'pointer' }} onClick={() => setSaveError(null)} />
          <span>Failed to save: {saveError}. Your changes have not been saved — fix the issue and try again.</span>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, overflowX: 'auto', paddingBottom: 4 }}>
        {slides.map((slide, idx) => (
          <div key={idx} onClick={() => setPreviewIdx(idx)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: previewIdx === idx ? 'rgba(109,0,26,0.15)' : '#151515', border: previewIdx === idx ? '1px solid rgba(109,0,26,0.5)' : '1px solid rgba(255,255,255,0.06)', borderRadius: 2, cursor: 'pointer', whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: 12, fontWeight: previewIdx === idx ? 600 : 400 }}>Slide {idx + 1}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={slide.active} title="Active" onChange={e => { e.stopPropagation(); updateSlide(idx, { active: e.target.checked }); }} />
              <span onClick={e => { e.stopPropagation(); removeSlide(idx); }} title="Delete slide" style={{ cursor: 'pointer', color: 'rgba(244,239,231,0.35)', display: 'inline-flex' }}><Trash2 size={12} /></span>
            </span>
          </div>
        ))}
        <button onClick={addSlide} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'transparent', border: '1px dashed rgba(255,255,255,0.15)', borderRadius: 2, cursor: 'pointer', color: '#6d001a', fontSize: 12, fontFamily: "'Inter', sans-serif", whiteSpace: 'nowrap' }}>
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
            <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', margin: 0 }}>Featured film and tagline shown on the onboarding landing page at /</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 2fr) minmax(0, 3fr)', gap: 24, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <div style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.5)', textTransform: 'uppercase', fontWeight: 600, marginBottom: 8 }}>Featured Film</div>
              <FilmSearchInput films={films} value={featuredFilmId} onChange={id => { setFeaturedFilmId(id); setDirty(true); setSaveError(null); }} placeholder="Select the featured film..." />
            </div>
            <div>
              <div style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.5)', textTransform: 'uppercase', fontWeight: 600, marginBottom: 8 }}>Tagline</div>
              <textarea value={tagline} onChange={e => { setTagline(e.target.value); setDirty(true); setSaveError(null); }}
                placeholder="A home for the films nobody else is showing..."
                style={{ width: '100%', minHeight: 90, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', padding: 12, fontSize: 13, fontFamily: "'Inter', sans-serif", resize: 'vertical', borderRadius: 2, outline: 'none' }} />
            </div>
          </div>

          <div style={{ border: '1px solid rgba(255,255,255,0.08)', background: '#111', borderRadius: 2, overflow: 'hidden', alignSelf: 'start' }}>
            <div style={{ padding: '10px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 9, letterSpacing: '0.14em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', fontWeight: 600 }}>Live Preview</div>
            <div style={{ padding: 16 }}>
              <div style={{ position: 'relative', height: 320, overflow: 'hidden', borderRadius: 2 }}>
                {landingFilm ? (
                  <img src={landingFilm.hero || landingFilm.portrait || ''} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.5)' }} />
                ) : (
                  <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #151515, #000)' }} />
                )}
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 24, background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.8))' }}>
                  <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 26, color: '#F4EFE7', marginBottom: 6 }}>
                    {landingFilm ? landingFilm.title : 'Featured Film'}
                  </div>
                  {landingFilm && (
                    <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.55)', marginBottom: 12, fontFamily: "'Inter', sans-serif" }}>
                      {landingFilm.year} · {landingFilm.genres?.[0] || 'Arthouse'}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'rgba(244,239,231,0.75)', lineHeight: 1.6, fontWeight: 300, fontFamily: "'Inter', sans-serif" }}>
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

function CollectionsTab({ films }: { films: FilmType[] }) {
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

  if (loading) return <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)' }}>Loading...</div>;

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
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Name</label>
          <input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 13, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Description</label>
          <textarea rows={3} value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2, resize: 'vertical' }} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Cover Image</label>
          <CollectionCoverUpload value={editing.cover_url || ''} onChange={url => setEditing({ ...editing, cover_url: url })} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 20 }}>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Sort order</label>
            <select value={editing.sort_mode} onChange={e => setEditing({ ...editing, sort_mode: e.target.value as SortMode })} style={{ width: '100%', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', color: '#F4EFE7', fontSize: 12, fontFamily: "'Inter', sans-serif", outline: 'none', borderRadius: 2 }}>
              {SORT_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(244,239,231,0.5)', cursor: 'pointer' }}>
              <input type="checkbox" checked={editing.is_featured} onChange={e => setEditing({ ...editing, is_featured: e.target.checked })} /> Featured collection
            </label>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.35)', textTransform: 'uppercase', display: 'block' }}>Films ({selectedFilmIds.length})</label>
            {editing.sort_mode === 'ranked' && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase' }}>Ranked — #1 is first</span>}
            {editing.sort_mode === 'custom' && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase' }}>Curated — drag to order</span>}
            {(editing.sort_mode === 'a-z' || editing.sort_mode === 'year_new' || editing.sort_mode === 'year_old') && <span style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase' }}>Sorted automatically</span>}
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
                  <span style={{ width: 20, height: 20, borderRadius: '50%', background: 'rgba(109,0,26,0.15)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#6d001a', flexShrink: 0 }}>{fi + 1}</span>
                )}
                {manual && <GripVertical size={12} color="#555" style={{ cursor: 'grab' }} />}
                <div style={{ width: 28, height: 28, overflow: 'hidden', borderRadius: 2, flexShrink: 0 }}>
                  <img src={f.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <span style={{ fontSize: 12, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.title}</span>
                <span style={{ fontSize: 10, color: '#555' }}>{f.year}</span>
                {manual && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <button type="button" onClick={() => moveFilm(fi, fi - 1)} disabled={fi === 0} title="Move up" style={{ background: 'none', border: 'none', cursor: fi === 0 ? 'default' : 'pointer', color: fi === 0 ? 'rgba(244,239,231,0.15)' : 'rgba(244,239,231,0.5)', padding: 0, lineHeight: 1 }}><ChevronUp size={11} /></button>
                    <button type="button" onClick={() => moveFilm(fi, fi + 1)} disabled={fi === orderedFilms.length - 1} title="Move down" style={{ background: 'none', border: 'none', cursor: fi === orderedFilms.length - 1 ? 'default' : 'pointer', color: fi === orderedFilms.length - 1 ? 'rgba(244,239,231,0.15)' : 'rgba(244,239,231,0.5)', padding: 0, lineHeight: 1 }}><ChevronDown size={11} /></button>
                  </div>
                )}
                <button onClick={() => { setSelectedFilmIds(prev => prev.filter(id => id !== f.id)); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#e05555', padding: 0 }}><X size={13} /></button>
              </div>
            ))}
            {orderedFilms.length === 0 && (
              <div style={{ padding: '16px', textAlign: 'center', fontSize: 11, color: 'rgba(244,239,231,0.25)', border: '1px dashed rgba(255,255,255,0.08)', borderRadius: 2 }}>No films yet — add some below</div>
            )}
          </div>
          <FilmSearchInput films={films.filter(f => !selectedFilmIds.includes(f.id))} value={null} onChange={id => { if (id) setSelectedFilmIds(prev => [...prev, id]); }} placeholder="Add film to collection..." />
        </div>

        {errorMsg && (
          <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(224,85,85,0.12)', border: '1px solid rgba(224,85,85,0.4)', color: '#f0a5a5', fontSize: 12, borderRadius: 2 }}>{errorMsg}</div>
        )}

        <div style={{ display: 'flex', gap: 12 }}>
          <button onClick={saveCollection} disabled={!editing.name.trim() || saving} style={{ padding: '10px 24px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
            {saving ? 'Saving...' : 'Save Collection'}
          </button>
          <button onClick={() => setEditing(null)} style={{ padding: '10px 24px', background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', color: 'rgba(244,239,231,0.5)', fontSize: 11, fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>Cancel</button>
          {saved && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#7fbf7f', fontFamily: "'Inter', sans-serif" }}><Check size={12} /> Saved</span>}
        </div>
      </div>
    );

    const previewPanel = (
      <div>
        <div style={{ fontSize: 10, letterSpacing: '0.12em', color: '#555', textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Live Preview</div>
        <div style={{ maxWidth: 300, margin: '0 auto', border: '1px solid rgba(255,255,255,0.08)', background: '#111', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ position: 'relative', aspectRatio: '2 / 3', overflow: 'hidden', background: '#151515' }}>
            {previewCover ? (
              <img src={previewCover} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'linear-gradient(180deg, #151515, #000)' }}>
                {orderedFilms.slice(0, 3).map((f, i) => (
                  <div key={f.id} style={{ width: 64, height: 96, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)', transform: i === 1 ? 'rotate(-4deg)' : i === 2 ? 'rotate(4deg)' : 'none', zIndex: 3 - i, boxShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
                    <img src={f.portrait} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ))}
                {orderedFilms.length === 0 && <span style={{ fontSize: 11, color: 'rgba(244,239,231,0.3)' }}>No cover yet</span>}
              </div>
            )}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.25) 45%, transparent 65%)' }} />
            <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 6 }}>
              {editing.is_featured && <span style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(109,0,26,0.85)', color: '#F4EFE7', borderRadius: 2, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Featured</span>}
              <span style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(0,0,0,0.55)', color: 'rgba(244,239,231,0.7)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 2, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{SORT_BADGE[editing.sort_mode]}</span>
            </div>
            <div style={{ position: 'absolute', left: 14, right: 14, bottom: 14 }}>
              <div style={{ fontSize: 15, fontWeight: 700, fontFamily: "'Syne', sans-serif", color: '#F4EFE7', marginBottom: 4 }}>{editing.name || 'Untitled Collection'}</div>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.55)', textTransform: 'uppercase', marginBottom: 6 }}>{orderedFilms.length} films</div>
              <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.55)', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{editing.description || 'No description'}</div>
            </div>
          </div>
        </div>
        <p style={{ fontSize: 10, color: 'rgba(244,239,231,0.3)', marginTop: 10, lineHeight: 1.6 }}>Preview updates live as you edit. Ranked &amp; Custom display films in your chosen order; A–Z and By Year sort automatically.</p>
      </div>
    );

    return (
      <div>
        <button onClick={() => setEditing(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(244,239,231,0.4)', fontSize: 11, fontFamily: "'Inter', sans-serif", padding: 0, marginBottom: 20 }}>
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
          <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.4)', margin: 0 }}>Curated film collections shown on the dashboard</p>
        </div>
        <button onClick={() => startEdit(null)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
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
              style={{ position: 'relative', borderRadius: 4, overflow: 'hidden', cursor: 'pointer', border: '1px solid rgba(255,255,255,0.06)', aspectRatio: '2 / 3', background: '#151515', transition: 'border 0.2s, transform 0.2s' }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(109,0,26,0.4)'; e.currentTarget.style.transform = 'translateY(-3px)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
              {coverImg ? (
                <img src={coverImg} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #151515, #000)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Film size={26} color="rgba(109,0,26,0.4)" />
                </div>
              )}
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.3) 45%, transparent 65%)' }} />
              <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 6 }}>
                {col.is_featured && <span style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(109,0,26,0.85)', color: '#F4EFE7', borderRadius: 2, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Featured</span>}
                <span style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(0,0,0,0.55)', color: 'rgba(244,239,231,0.7)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 2, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{SORT_BADGE[col.sort_mode]}</span>
              </div>
              <div style={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}>
                <div style={{ fontSize: 15, fontWeight: 700, fontFamily: "'Syne', sans-serif", color: '#F4EFE7', marginBottom: 3 }}>{col.name}</div>
                <div style={{ fontSize: 10, color: 'rgba(244,239,231,0.55)', marginBottom: 8, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{col.description || 'No description'}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10, color: 'rgba(244,239,231,0.45)' }}>{col.film_count || 0} films</span>
                  <button onClick={e => { e.stopPropagation(); deleteCollection(col.id); }} title="Delete collection" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(224,85,85,0.7)', padding: 0, display: 'inline-flex' }}><Trash2 size={13} /></button>
                </div>
              </div>
            </div>
          );
        })}
        {collections.length === 0 && (
          <div style={{ gridColumn: '1 / -1', border: '1px dashed rgba(255,255,255,0.08)', padding: '40px', textAlign: 'center', borderRadius: 4 }}>
            <div style={{ fontSize: 13, color: 'rgba(244,239,231,0.2)', marginBottom: 12 }}>No collections yet</div>
            <button onClick={() => startEdit(null)} style={{ padding: '8px 18px', background: '#6d001a', border: 'none', cursor: 'pointer', color: '#F4EFE7', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: "'Inter', sans-serif", borderRadius: 2 }}>
              Create your first collection
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
