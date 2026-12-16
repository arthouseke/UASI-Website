'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Clock, ArrowRight, Search } from 'lucide-react';
import { token, font, alpha, palette } from '@/lib/tokens';
import { blocksToHtml } from '@/lib/articleBody';
import Wordmark from '@/components/Wordmark';

interface Article {
  id: number;
  type: 'Review' | 'Interview' | 'Essay' | 'Filmmaker Spotlight';
  title: string;
  subtitle: string;
  author: string;
  date: string;
  readTime: string;
  hero: string;
  body: string[];
  featured?: boolean;
  issue: number;
  relatedFilm?: { id: number; title: string } | null;
}

const TYPE_STAMP: Record<string, { label: string }> = {
  Review: { label: 'REVIEW' },
  Interview: { label: 'INTERVIEW' },
  Essay: { label: 'ESSAY' },
  'Filmmaker Spotlight': { label: 'SPOTLIGHT' },
};


const ARTICLE_CSS = `
  .ah-fd-article { --ah-fd-pad: 24px; }
  .ah-fd-bar { padding: 12px 24px; }
  .ah-fd-ah-hero { height: 50vh; }
  .ah-fd-ah-copy { padding: 0 24px 32px; }
  .ah-fd-ah-title { font-size: 26px; }
  .ah-fd-ah-sub { font-size: 13px; }
  .ah-fd-ah-meta { padding: 14px 24px; }
  .ah-fd-ah-body { padding: 40px 24px; }
  .ah-fd-ah-pad { padding: 0 24px; }
  .ah-fd-ah-related { padding: 40px 24px 64px; }
  .ah-fd-ah-related-grid { display: grid; grid-template-columns: 1fr; gap: 16px; }
  @media (min-width: 768px) {
    .ah-fd-article { --ah-fd-pad: 48px; }
    .ah-fd-bar { padding: 20px 48px; }
    .ah-fd-ah-hero { height: 60vh; }
    .ah-fd-ah-copy { padding: 0 48px 48px; }
    .ah-fd-ah-title { font-size: 36px; }
    .ah-fd-ah-sub { font-size: 15px; }
    .ah-fd-ah-meta { padding: 18px 48px; }
    .ah-fd-ah-body { padding: 56px 48px 40px; }
    .ah-fd-ah-pad { padding: 0 48px; }
    .ah-fd-ah-related { padding: 56px 48px 64px; }
    .ah-fd-ah-related-grid { grid-template-columns: repeat(3, 1fr); }
  }
`;

const LANDING_CSS = `
  .ah-fd-landing { --ah-fd-pad: 24px; }
  .ah-fd-head { padding: 48px var(--ah-fd-pad) 0; }
  .ah-fd-head-row { margin-bottom: 20px; }
  .ah-fd-rule-top { margin-bottom: 20px; }
  .ah-fd-eyebrow { margin-bottom: 16px; }
  .ah-fd-title { font-size: 36px; }
  .ah-fd-issue { margin-top: 14px; }
  .ah-fd-rule-bottom { margin-top: 20px; }
  .ah-fd-search { padding: 12px var(--ah-fd-pad); }
  .ah-fd-types { gap: 16px; padding: 16px var(--ah-fd-pad); }
  .ah-fd-featured { grid-template-columns: 1fr; }
  .ah-fd-feat-img { height: 260px; }
  .ah-fd-feat-copy { padding: 32px 24px; }
  .ah-fd-feat-title { font-size: 24px; }
  .ah-fd-feat-sub { font-size: 13px; }
  .ah-fd-more { padding: 40px var(--ah-fd-pad) 64px; }
  .ah-fd-more-rule { margin-bottom: 28px; }
  .ah-fd-more-grid { display: grid; grid-template-columns: 1fr; gap: 20px; }
  .ah-fd-card-img { height: 180px; }
  .ah-fd-card-copy { padding: 16px; }
  .ah-fd-card-title { font-size: 15px; }
  .ah-fd-card-sub { font-size: 11px; -webkit-line-clamp: 2; }
  .ah-fd-news { padding: 48px var(--ah-fd-pad); }
  .ah-fd-news-rule-top { margin-bottom: 32px; }
  .ah-fd-news-title { font-size: 18px; }
  .ah-fd-news-input { width: 180px; }
  .ah-fd-news-rule-bottom { margin-top: 32px; }
  .ah-fd-footer { padding: 24px var(--ah-fd-pad); }
  .ah-fd-footer-row { flex-direction: column; gap: 8px; }
  @media (min-width: 768px) {
    .ah-fd-landing { --ah-fd-pad: 36px; }
    .ah-fd-head { padding-top: 64px; }
    .ah-fd-head-row { margin-bottom: 28px; }
    .ah-fd-rule-top { margin-bottom: 28px; }
    .ah-fd-eyebrow { margin-bottom: 20px; }
    .ah-fd-title { font-size: 52px; }
    .ah-fd-issue { margin-top: 20px; }
    .ah-fd-rule-bottom { margin-top: 28px; }
    .ah-fd-search { padding-top: 16px; padding-bottom: 16px; }
    .ah-fd-types { gap: 28px; padding-top: 20px; padding-bottom: 20px; }
    .ah-fd-featured { grid-template-columns: 1fr 1fr; }
    .ah-fd-feat-img { height: 480px; }
    .ah-fd-feat-copy { padding: 56px 48px; }
    .ah-fd-feat-title { font-size: 32px; }
    .ah-fd-feat-sub { font-size: 15px; }
    .ah-fd-more { padding-top: 56px; }
    .ah-fd-more-rule { margin-bottom: 36px; }
    .ah-fd-more-grid { grid-template-columns: repeat(2, 1fr); gap: 24px; }
    .ah-fd-card-img { height: 220px; }
    .ah-fd-card-copy { padding: 20px; }
    .ah-fd-card-title { font-size: 17px; }
    .ah-fd-card-sub { font-size: 12px; -webkit-line-clamp: 3; }
    .ah-fd-news { padding-top: 64px; padding-bottom: 64px; }
    .ah-fd-news-rule-top { margin-bottom: 40px; }
    .ah-fd-news-title { font-size: 22px; }
    .ah-fd-news-input { width: 240px; }
    .ah-fd-news-rule-bottom { margin-top: 40px; }
    .ah-fd-footer { padding-top: 32px; padding-bottom: 32px; }
    .ah-fd-footer-row { flex-direction: row; gap: 0; }
  }
  @media (min-width: 1024px) {
    .ah-fd-landing { --ah-fd-pad: 48px; }
    .ah-fd-title { font-size: 64px; }
    .ah-fd-more-grid { grid-template-columns: repeat(3, 1fr); }
  }
`;

function ArticlePage({ article, articles, onBack, onArticleClick }: {
  article: Article;
  articles: Article[];
  onBack: () => void;
  onArticleClick: (a: Article) => void;
}) {
  const [progress, setProgress] = useState(0);

  useEffect(() => { window.scrollTo(0, 0); }, [article.id]);

  useEffect(() => {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(docHeight > 0 ? Math.min(scrollTop / docHeight, 1) : 0);
    };
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const related = articles.filter(a => a.id !== article.id && (a.type === article.type || a.issue === article.issue - 1)).slice(0, 3);

  return (
    <div className="ah-fd-article" style={{ minHeight: '100vh', background: token.paper, color: token.bg, fontFamily: font.body, position: 'relative' }}>
      <style>{ARTICLE_CSS}</style>
      <div className="newsprint-dots" />
      <div style={{ position: 'fixed', top: 0, left: 0, zIndex: 200, width: `${progress * 100}%`, height: 3, background: token.accent }} />
      <div className="ah-fd-bar" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={onBack} style={{
          display: 'flex', alignItems: 'center', gap: 6, background: token.paper, border: `1px solid ${alpha(token.bg, 0.15)}`,
          padding: '6px 14px', cursor: 'pointer', color: alpha(token.bg, 0.7), fontSize: 10, fontWeight: 600,
          letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.mono,
        }}>
          <ArrowLeft size={12} /> Back
        </button>
        <Link href="/" style={{ cursor: 'pointer', fontFamily: font.display, fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: token.bg, textTransform: 'uppercase', textDecoration: 'none' }}>
          ARTHOUSE
        </Link>
      </div>
      <div className="ah-fd-ah-hero" style={{ position: 'relative', overflow: 'hidden' }}>
        <img src={article.hero} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.22)' }} />
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(to top, ${alpha(token.bg, 0.7)} 0%, transparent 50%)` }} />
        <div className="ah-fd-ah-copy" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, maxWidth: 960 }}>
          <span style={{ fontSize: 9, letterSpacing: '0.16em', fontWeight: 700, textTransform: 'uppercase', color: palette.risoDeep, fontFamily: font.mono }}>
            {TYPE_STAMP[article.type]?.label || article.type}
          </span>
          <h1 className="ah-fd-ah-title" style={{ margin: '14px 0 0', fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.02em', color: token.text, fontFamily: font.display }}>
            {article.title}
          </h1>
          <p className="ah-fd-ah-sub" style={{ margin: '12px 0 0', color: alpha(token.text, 0.55), lineHeight: 1.5, fontWeight: 400, fontFamily: font.body, maxWidth: 640 }}>
            {article.subtitle}
          </p>
        </div>
      </div>
      <div className="ah-fd-ah-meta" style={{ borderBottom: `2px solid ${token.bg}`, borderTop: `1px solid ${alpha(token.bg, 0.15)}`, display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', fontFamily: font.mono, fontSize: 10, letterSpacing: '0.08em', color: alpha(token.bg, 0.62) }}>
        <span style={{ fontWeight: 600, color: token.bg }}>{article.author}</span>
        <span style={{ width: 1, height: 10, background: alpha(token.bg, 0.2) }} />
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={10} /> {article.readTime}</span>
        <span style={{ width: 1, height: 10, background: alpha(token.bg, 0.2) }} />
        <span>ISSUE {article.issue}</span>
        <span style={{ width: 1, height: 10, background: alpha(token.bg, 0.2) }} />
        <span>{article.date}</span>
      </div>
        <div className="ah-fd-ah-body" style={{ maxWidth: 640, margin: '0 auto' }}>
          <style>{`
            .ah-article-prose { font-family: var(--font-hanken), 'Hanken Grotesk', sans-serif; }
            .ah-article-prose p { font-size: 16px; line-height: 1.85; color: ${alpha(token.bg, 0.82)}; margin: 0 0 24px; }
            .ah-article-prose > p:first-of-type { font-weight: 500; color: ${token.bg}; }
            .ah-article-prose h2 { font-family: var(--font-syne), 'Syne', sans-serif; font-size: 24px; font-weight: 700; line-height: 1.2; color: ${token.bg}; margin: 40px 0 18px; letter-spacing: -0.01em; }
            .ah-article-prose h3 { font-family: var(--font-syne), 'Syne', sans-serif; font-size: 19px; font-weight: 700; line-height: 1.25; color: ${token.bg}; margin: 32px 0 14px; }
            .ah-article-prose ul, .ah-article-prose ol { margin: 0 0 24px; padding-left: 22px; }
            .ah-article-prose li { font-size: 16px; line-height: 1.75; color: ${alpha(token.bg, 0.82)}; margin-bottom: 8px; }
            .ah-article-prose blockquote { border-left: 2px solid ${alpha(token.bg, 0.3)}; margin: 0 0 24px; padding: 4px 0 4px 18px; font-family: var(--font-syne), 'Syne', sans-serif; font-size: 18px; line-height: 1.5; color: ${token.bg}; }
            .ah-article-prose a { color: ${palette.risoDeep}; text-decoration: underline; }
            .ah-article-prose strong { font-weight: 600; color: ${token.bg}; }
          `}</style>
          <div className="ah-article-prose" dangerouslySetInnerHTML={{ __html: blocksToHtml(article.body) }} />
        </div>
      {article.relatedFilm && (
        <div className="ah-fd-ah-pad" style={{ maxWidth: 640, margin: '0 auto' }}>
          <Link href={`/watch/${article.relatedFilm.id}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, margin: '0 0 40px', padding: '18px 20px', background: token.bg, color: token.paper, textDecoration: 'none' }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.14em', color: alpha(token.paper, 0.6), textTransform: 'uppercase' }}>The film this essay is about</span>
              <span style={{ fontFamily: font.display, fontSize: 17, fontWeight: 700, color: token.paper }}>{article.relatedFilm.title}</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: token.paper, flexShrink: 0 }}>
              Watch <ArrowRight size={13} />
            </span>
          </Link>
        </div>
      )}
      <div className="ah-fd-ah-pad" style={{ maxWidth: 640, margin: `0 auto 56px` }}>
        <div style={{ borderTop: `1px solid ${alpha(token.bg, 0.12)}`, borderBottom: `1px solid ${alpha(token.bg, 0.12)}`, padding: '20px 0', display: 'flex', gap: 14, alignItems: 'center' }}>
          <div style={{ width: 36, height: 36, background: token.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: font.display, fontSize: 12, fontWeight: 800, color: token.paper, flexShrink: 0 }}>
            {article.author.split(' ').map((n: string) => n[0]).join('')}
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: token.bg }}>{article.author}</div>
            <div style={{ fontSize: 9, color: alpha(token.bg, 0.62), marginTop: 2, fontFamily: font.mono, letterSpacing: '0.06em' }}>CONTRIBUTING WRITER · THE FIRST DRAFT</div>
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <div className="ah-fd-ah-related" style={{ borderTop: `2px solid ${token.bg}` }}>
          <div style={{ maxWidth: 1100, margin: '0 auto' }}>
            <div style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.12em', color: palette.risoDeep, marginBottom: 24 }}>ALSO IN THIS ISSUE</div>
            <div className="ah-fd-ah-related-grid">
              {related.map(a => (
                <div key={a.id} onClick={() => onArticleClick(a)} style={{ cursor: 'pointer', border: `1px solid ${alpha(token.bg, 0.12)}`, padding: 20 }}>
                  <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.1em', color: palette.risoDeep, fontWeight: 600, marginBottom: 8 }}>{TYPE_STAMP[a.type]?.label || a.type}</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: token.bg, lineHeight: 1.35, marginBottom: 10, fontFamily: font.display }}>{a.title}</div>
                  <div style={{ fontSize: 10, color: alpha(token.bg, 0.62), fontFamily: font.mono }}>{a.author} · {a.readTime}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <div style={{ borderTop: `1px solid ${alpha(token.bg, 0.1)}`, padding: '20px 24px', textAlign: 'center' }}>
        <span style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.1em', color: alpha(token.bg, 0.62) }}>THE FIRST DRAFT · A PUBLICATION BY ARTHOUSE</span>
      </div>
    </div>
  );
}
export default function FirstDraftPage() {
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [activeType, setActiveType] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [dbArticles, setDbArticles] = useState<Article[] | null>(null);
  const [dbLoaded, setDbLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data } = await (supabase.from('articles') as any)
          .select('id, title, subtitle, type, author, body, hero_image, featured, issue, read_time, related_film_id')
          .eq('published', true)
          .order('created_at', { ascending: false });
        const rows = ((data || []) as Array<Record<string, unknown>>);
        // Resolve related films in one query so the reader can offer a watch CTA.
        const filmIds = Array.from(new Set(
          rows.map(r => r.related_film_id).filter((v): v is number => typeof v === 'number')
        ));
        let filmMap = new Map<number, string>();
        if (filmIds.length) {
          const { data: filmRows } = await supabase.from('films').select('id, title').in('id', filmIds);
          filmMap = new Map(
            ((filmRows || []) as Array<{ id: number; title: string }>).map(f => [Number(f.id), String(f.title)] as const)
          );
        }
        setDbArticles(rows.map((a) => ({
          id: Number(a.id),
          type: a.type as Article['type'],
          title: String(a.title),
          subtitle: a.subtitle ? String(a.subtitle) : '',
          author: a.author ? String(a.author) : 'Arthouse Editorial',
          date: a.issue ? `${Number(a.issue) > 9 ? '' : 'Issue '}${Number(a.issue)}` : 'Latest',
          readTime: a.read_time ? String(a.read_time) : '8 min read',
          hero: a.hero_image ? String(a.hero_image) : '',
          body: Array.isArray(a.body) ? (a.body as string[]) : [],
          featured: !!a.featured,
          issue: a.issue ? Number(a.issue) : 1,
          relatedFilm: typeof a.related_film_id === 'number' && filmMap.has(a.related_film_id)
            ? { id: a.related_film_id, title: filmMap.get(a.related_film_id) as string }
            : null,
        })));
        setDbLoaded(true);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (!dbLoaded) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('article');
    if (!id) return;
    const target = (dbArticles || []).find(a => String(a.id) === id);
    if (target) {
      setSelectedArticle(target);
      window.history.replaceState({}, '', '/first-draft');
    }
  }, [dbLoaded]);

  const articles = dbArticles || [];

  if (selectedArticle) {
    return (
      <ArticlePage
        article={selectedArticle}
        articles={articles}
        onBack={() => setSelectedArticle(null)}
        onArticleClick={setSelectedArticle}
      />
    );
  }

  const searched = searchQuery.trim()
    ? articles.filter(a =>
        a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.subtitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.body.some(p => p.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : articles;
  const featured = searched.find(a => a.featured) || searched[0];
  if (!featured) {
    return (
      <div style={{ minHeight: '100vh', background: token.paper, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, textAlign: 'center', padding: '0 24px', fontFamily: font.body, position: 'relative' }}>
        <div className="newsprint-dots" />
        <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: '-0.03em', fontFamily: font.display, color: token.bg }}>The First Draft</h1>
        <p style={{ fontSize: 11, color: alpha(token.bg, 0.62), fontFamily: font.mono, letterSpacing: '0.08em' }}>{searchQuery.trim() ? 'NO ARTICLES MATCH YOUR SEARCH' : 'NO PUBLISHED ARTICLES YET'}</p>
      </div>
    );
  }
  const filtered = activeType ? searched.filter(a => a.type === activeType) : searched;
  const grid = filtered.filter(a => !a.featured || activeType);

  return (
    <div className="ah-fd-landing" style={{ minHeight: '100vh', background: token.paper, color: token.bg, fontFamily: font.body, position: 'relative' }}>
      <style>{LANDING_CSS}</style>
      <div className="newsprint-dots" />

      {/* ─── Masthead ──────────────────────────────────────────────── */}
      <header className="ah-fd-head">
        <div className="ah-fd-head-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: font.mono, fontSize: 10, letterSpacing: '0.1em' }}>
          <Wordmark color={token.bg} size={14} href="/" style={{ marginBottom: 2 }} />
          <span style={{ color: alpha(token.bg, 0.62) }}>EDITORIAL DESK</span>
        </div>
        <div className="rough-rule ah-fd-rule-top" />
        <div style={{ textAlign: 'center' }}>
          <div className="ah-fd-eyebrow" style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.18em', color: alpha(token.bg, 0.62) }}>
            A PUBLICATION BY ARTHOUSE
          </div>
          <h1 className="ah-fd-title" style={{
            margin: 0, fontFamily: font.display, fontWeight: 800,
            letterSpacing: '-0.03em',
            lineHeight: 0.92, color: token.bg, textTransform: 'uppercase',
          }}>
            The First<br />Draft
          </h1>
          <div className="ah-fd-issue" style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.12em', color: alpha(token.bg, 0.62) }}>
            ISSUE Nº {Math.max(...articles.map(a => a.issue), 1)} · {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()}
          </div>
        </div>
        <div className="rough-rule ah-fd-rule-bottom" />
      </header>

{/* --- Search --- */}
      <div className="ah-fd-search" style={{ borderBottom: `1px solid ${alpha(token.bg, 0.1)}`, display: 'flex', justifyContent: 'center' }}>
        <div style={{ position: 'relative', width: '100%', maxWidth: 520 }}>
          <Search size={14} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: alpha(token.bg, 0.62) }} />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search articles, authors, topics…"
            aria-label="Search articles"
            style={{
              width: '100%', boxSizing: 'border-box', padding: '12px 16px 12px 40px',
              background: token.paper, border: `1px solid ${alpha(token.bg, 0.25)}`,
              color: token.bg, fontFamily: font.body, fontSize: 13, outline: 'none',
            }}
          />
        </div>
      </div>
      {/* ─── Type Filter ───────────────────────────────────────────── */}
      <div className="ah-fd-types" style={{ display: 'flex', justifyContent: 'center', borderBottom: `1px solid ${alpha(token.bg, 0.1)}`, overflowX: 'auto' }}>
        {['All', ...new Set(articles.map(a => a.type))].map(type => {
          const isActive = type === 'All' ? !activeType : activeType === type;
          return (
            <button key={type} onClick={() => setActiveType(type === 'All' ? null : type)} style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0', minHeight: 24, minWidth: 24,
              fontFamily: font.mono, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase',
              fontWeight: isActive ? 700 : 400, whiteSpace: 'nowrap',
              color: isActive ? token.bg : alpha(token.bg, 0.62),
              borderBottom: isActive ? `2px solid ${token.bg}` : '2px solid transparent',
            }}>{type}</button>
          );
        })}
        </div>

      {/* ─── Featured Story ────────────────────────────────────────── */}
      <div className="ah-fd-featured" style={{ display: 'grid', borderBottom: `1px solid ${alpha(token.bg, 0.1)}` }}>
        <div className="ah-fd-feat-img" style={{ position: 'relative', overflow: 'hidden' }}>
          <img src={featured.hero} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
        <div className="ah-fd-feat-copy" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <span style={{ fontSize: 9, letterSpacing: '0.16em', fontWeight: 700, textTransform: 'uppercase', color: palette.risoDeep, fontFamily: font.mono }}>
            {TYPE_STAMP[featured.type]?.label || featured.type}
            <span style={{ marginLeft: 12, color: alpha(token.bg, 0.62), fontWeight: 400 }}>· FEATURED</span>
          </span>
          <h2 className="ah-fd-feat-title" style={{ margin: '16px 0 12px', fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.02em', color: token.bg, fontFamily: font.display }}>
            {featured.title}
          </h2>
          <p className="ah-fd-feat-sub" style={{ margin: '0 0 24px', color: alpha(token.bg, 0.62), lineHeight: 1.65, fontWeight: 400 }}>
            {featured.subtitle}
          </p>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em', color: alpha(token.bg, 0.62) }}>
            <span style={{ color: token.bg, fontWeight: 600 }}>{featured.author}</span>
            <span style={{ width: 1, height: 8, background: alpha(token.bg, 0.15) }} />
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={10} /> {featured.readTime}</span>
          </div>
          <button onClick={() => setSelectedArticle(featured)} style={{
            alignSelf: 'flex-start', padding: '10px 24px', background: token.bg,
            border: 'none', color: token.paper, fontSize: 11, fontWeight: 700,
            letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: font.mono,
          }}>
            Read <ArrowRight size={12} style={{ marginLeft: 6, verticalAlign: 'middle' }} />
          </button>
        </div>
      </div>

      {/* --- More Articles Grid --- */}
      <div className="ah-fd-more">
        {grid.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 0", fontFamily: font.mono, fontSize: 11, letterSpacing: "0.08em", color: alpha(token.bg, 0.62) }}>
              {searchQuery.trim() ? 'NO ARTICLES MATCH YOUR SEARCH' : 'NO ARTICLES IN THIS CATEGORY'}
            </div>
        ) : (
          <>
            <div className="rough-rule ah-fd-more-rule" />
            <div style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: "0.14em", color: palette.risoDeep, marginBottom: 24 }}>MORE FROM THIS ISSUE</div>
            <div className="ah-fd-more-grid">
              {grid.map(article => (
                <div key={article.id} onClick={() => setSelectedArticle(article)} style={{ cursor: "pointer" }}>
                  <div className="ah-fd-card-img" style={{ width: "100%", overflow: "hidden", border: `1px solid ${alpha(token.bg, 0.12)}`, borderBottom: "none" }}>
                    <img src={article.hero} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  </div>
                  <div className="ah-fd-card-copy" style={{ border: `1px solid ${alpha(token.bg, 0.12)}`, borderTop: "none" }}>
                    <span style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: "0.12em", fontWeight: 700, textTransform: "uppercase", color: palette.risoDeep, display: "block", marginBottom: 10 }}>
                      {TYPE_STAMP[article.type]?.label || article.type}
                      <span style={{ marginLeft: 10, color: alpha(token.bg, 0.62), fontWeight: 400 }}>· ISS {article.issue}</span>
                    </span>
                    <h3 className="ah-fd-card-title" style={{ margin: "0 0 10px", fontWeight: 700, lineHeight: 1.3, letterSpacing: "-0.01em", color: token.bg, fontFamily: font.display }}>{article.title}</h3>
                    <p className="ah-fd-card-sub" style={{ margin: "0 0 16px", color: alpha(token.bg, 0.62), lineHeight: 1.55, fontWeight: 400, display: "-webkit-box", WebkitBoxOrient: "vertical", overflow: "hidden" }}>{article.subtitle}</p>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: font.mono, fontSize: 10, color: alpha(token.bg, 0.62), letterSpacing: "0.04em" }}>
                      <span style={{ fontWeight: 600, color: alpha(token.bg, 0.62) }}>{article.author}</span>
                      <span style={{ display: "flex", alignItems: "center", gap: 4 }}><Clock size={10} /> {article.readTime}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* --- Newsletter Tear-off --- */}
      <div className="ah-fd-news" style={{ borderTop: `2px solid ${token.bg}`, position: "relative" }}>
        <div className="perf-line ah-fd-news-rule-top" />
        <div style={{ maxWidth: 480, margin: "0 auto", textAlign: "center" }}>
          <span style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: "0.16em", color: palette.risoDeep, textTransform: "uppercase", fontWeight: 600 }}>THE FIRST DRAFT · NEWSLETTER</span>
          <h3 className="ah-fd-news-title" style={{ margin: "12px 0 10px", fontWeight: 800, color: token.bg, fontFamily: font.display, letterSpacing: "-0.01em" }}>Delivered Every Issue</h3>
          <p style={{ fontSize: 12, color: alpha(token.bg, 0.62), marginBottom: 20, lineHeight: 1.6 }}>Essays, interviews and criticism on the films we show.</p>
          <form onSubmit={e => e.preventDefault()} style={{ display: "flex", justifyContent: "center" }}>
            <input type="email" placeholder="you@example.com" className="ah-fd-news-input" style={{ border: `1px solid ${alpha(token.bg, 0.2)}`, borderRight: "none", padding: "10px 16px", fontFamily: font.body, fontSize: 12, boxSizing: "border-box", background: token.paper, color: token.bg }} />
            <button type="submit" style={{ padding: "10px 20px", background: token.accent, border: `1px solid ${token.accent}`, color: token.bg, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer", fontFamily: font.mono }}>Subscribe</button>
          </form>
        </div>
        <div className="perf-line ah-fd-news-rule-bottom" />
      </div>

      {/* --- Footer --- */}
      <footer className="ah-fd-footer" style={{ borderTop: `1px solid ${alpha(token.bg, 0.1)}` }}>
        <div className="ah-fd-footer-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontFamily: font.mono, fontSize: 9, letterSpacing: "0.08em", color: alpha(token.bg, 0.62) }}>
          <span>© {new Date().getFullYear()} ARTHOUSE · THE FIRST DRAFT</span>
          <span>INSPIRE. ENTERTAIN. PROVOKE.</span>
        </div>
      </footer>
    </div>
  );
}