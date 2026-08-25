'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Clock } from 'lucide-react';
import { useWindowWidth } from '@/lib/data';

const WORDMARK_BLACK = '/assets/icons/Wordmark Black.png';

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
  relatedFilm?: string;
}

const TYPE_COLOURS: Record<string, string> = {
  'Review': '#E8362F',
  'Interview': '#6D7FB5',
  'Essay': '#E8362F',
  'Filmmaker Spotlight': '#E8362F',
};


function ArticlePage({ article, articles, onBack, onHome, onArticleClick }: {
  article: Article;
  articles: Article[];
  onBack: () => void;
  onHome: () => void;
  onArticleClick: (a: Article) => void;
}) {
  const w = useWindowWidth();
  const isMobile = w < 768;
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
  const pad = isMobile ? 24 : 48;

  return (
    <div style={{ minHeight: '100vh', background: '#EDE6D6', color: '#050505', fontFamily: "'Hanken Grotesk', sans-serif" }}>
      <div style={{ position: 'fixed', top: 0, left: 0, zIndex: 200, width: `${progress * 100}%`, height: 2, background: '#E8362F', transition: 'width 0.05s linear' }} />
      <div style={{ position: 'relative', height: isMobile ? '60vh' : '70vh', overflow: 'hidden' }}>
        <img src={article.hero} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.3)' }} />
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 10, background: 'rgba(255,255,255,0.95)', borderBottom: '1px solid rgba(17,17,17,0.08)', height: 60, padding: isMobile ? '0 24px' : '0 48px' }}>
          <img src={WORDMARK_BLACK} alt="Arthouse" onClick={onHome} style={{ height: 120, objectFit: 'contain', cursor: 'pointer' }} />
          <button onClick={onBack} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px solid rgba(17,17,17,0.15)', padding: '6px 14px', cursor: 'pointer', color: '#333333', fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif" }}>
            <ArrowLeft size={12} /> Back
          </button>
        </div>
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: `0 ${pad}px ${isMobile ? 40 : 56}px`, maxWidth: 800 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <span style={{ fontSize: 9, letterSpacing: '0.16em', fontWeight: 700, textTransform: 'uppercase', color: TYPE_COLOURS[article.type], fontFamily: "'Hanken Grotesk', sans-serif" }}>{article.type}</span>
            <span style={{ width: 1, height: 10, background: 'rgba(255,255,255,0.2)', display: 'inline-block' }} />
            <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.45)', letterSpacing: '0.06em' }}>Issue {article.issue}</span>
          </div>
          <h1 style={{ margin: '0 0 12px', fontSize: isMobile ? 28 : 40, fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.02em', color: '#EDE6D6', fontFamily: "'Syne', sans-serif" }}>{article.title}</h1>
          <p style={{ margin: '0 0 20px', fontSize: isMobile ? 14 : 16, color: 'rgba(237,230,214,0.6)', lineHeight: 1.6, fontWeight: 300 }}>{article.subtitle}</p>
          <div style={{ display: 'flex', gap: isMobile ? 12 : 20, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)' }}>By {article.author}</span>
            <span style={{ width: 1, height: 8, background: 'rgba(255,255,255,0.15)', display: 'inline-block' }} />
            <span style={{ fontSize: 11, color: 'rgba(237,230,214,0.5)' }}>{article.date}</span>
            <span style={{ width: 1, height: 8, background: 'rgba(255,255,255,0.15)', display: 'inline-block' }} />
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'rgba(237,230,214,0.5)' }}><Clock size={10} /> {article.readTime}</span>
          </div>
        </div>
      </div>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: `${isMobile ? 48 : 72}px ${pad}px 80px` }}>
        {article.body.map((paragraph, i) => (
          <p key={i} style={{
            fontSize: 16, lineHeight: 1.9,
            color: i === 0 ? '#050505' : '#333333',
            marginBottom: 28, fontWeight: 300, fontFamily: "'Hanken Grotesk', sans-serif",
          }} dangerouslySetInnerHTML={{ __html: paragraph }} />
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '24px 0', borderTop: '1px solid rgba(17,17,17,0.08)', borderBottom: '1px solid rgba(17,17,17,0.08)' }}>
          <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'linear-gradient(135deg, #E8362F, #E8362F)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 800, color: '#EDE6D6', flexShrink: 0 }}>
            {article.author.split(' ').map(n => n[0]).join('')}
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#050505' }}>{article.author}</div>
            <div style={{ fontSize: 11, color: '#555555', marginTop: 3 }}>Contributing writer, The First Draft</div>
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <div style={{ borderTop: '1px solid rgba(17,17,17,0.08)', background: '#FFFFFF', padding: `${isMobile ? 48 : 56}px ${pad}px 80px` }}>
          <div style={{ maxWidth: 1100, margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 32 }}>
              <div style={{ width: 3, height: 24, background: '#E8362F', flexShrink: 0 }} />
              <span style={{ fontSize: 10, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600 }}>Also in The First Draft</span>
              <div style={{ flex: 1, height: 1, background: 'rgba(155,160,172,0.12)' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: isMobile ? 12 : 16 }}>
              {related.map(a => (
                <div key={a.id} onClick={() => onArticleClick(a)} style={{ cursor: 'pointer', padding: '20px', background: '#EDE6D6', border: '1px solid rgba(17,17,17,0.06)' }}>
                  <div style={{ fontSize: 9, letterSpacing: '0.14em', color: TYPE_COLOURS[a.type], textTransform: 'uppercase', fontWeight: 700, marginBottom: 10 }}>{a.type}</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#050505', lineHeight: 1.4, marginBottom: 10 }}>{a.title}</div>
                  <div style={{ fontSize: 11, color: '#555555' }}>{a.author} · {a.readTime}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FirstDraftPage() {
  const w = useWindowWidth();
  const isMobile = w < 768;
  const pad = isMobile ? 24 : 48;

  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [activeType, setActiveType] = useState<string | null>(null);
  const [dbArticles, setDbArticles] = useState<Article[] | null>(null);
  const [dbLoaded, setDbLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data } = await (supabase.from('articles') as any)
          .select('id, title, subtitle, type, author, body, hero_image, featured, issue, read_time')
          .eq('published', true)
          .order('created_at', { ascending: false });
        setDbArticles((data || []).map((a: any) => ({
          id: a.id,
          type: a.type,
          title: a.title,
          subtitle: a.subtitle || '',
          author: a.author || 'Arthouse Editorial',
          date: a.issue ? `${a.issue > 9 ? '' : 'Issue '}${a.issue}` : 'Latest',
          readTime: a.read_time || '8 min read',
          hero: a.hero_image || '',
          body: Array.isArray(a.body) ? a.body : [],
          featured: !!a.featured,
          issue: a.issue || 1,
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
  const headerH = isMobile ? 104 : 60;

  if (selectedArticle) {
    return (
      <ArticlePage
        article={selectedArticle}
        articles={articles}
        onBack={() => setSelectedArticle(null)}
        onHome={() => window.location.href = '/dashboard'}
        onArticleClick={setSelectedArticle}
      />
    );
  }

  const featured = articles.find(a => a.featured) || articles[0];
  if (!featured) {
    return (
      <div style={{ minHeight: '100vh', background: '#EDE6D6', color: '#050505', fontFamily: "'Hanken Grotesk', sans-serif", display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, textAlign: 'center', padding: '0 24px' }}>
        <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: '-0.03em', fontFamily: "'Syne', sans-serif" }}>The First Draft</h1>
        <div style={{ fontSize: 13, color: '#555555' }}>No published articles yet.</div>
      </div>
    );
  }
  const types = [...new Set(articles.map(a => a.type))];

  const filtered = activeType ? articles.filter(a => a.type === activeType) : articles;
  const grid = filtered.filter(a => !a.featured || activeType);

  return (
    <div style={{ minHeight: '100vh', background: '#EDE6D6', color: '#050505', fontFamily: "'Hanken Grotesk', sans-serif" }}>
      <header style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50, background: '#FFFFFF', borderBottom: '1px solid rgba(17,17,17,0.1)', height: 60, display: 'flex', alignItems: 'center', padding: isMobile ? '0 24px' : '0 48px' }}>
        {isMobile ? (
          <div style={{ display: 'flex', justifyContent: 'center', flex: 1 }}>
            <img src={WORDMARK_BLACK} alt="Arthouse" style={{ height: 120, objectFit: 'contain', cursor: 'pointer' }} onClick={() => window.location.href = '/dashboard'} />
          </div>
        ) : (
          <>
            <img src={WORDMARK_BLACK} alt="Arthouse" style={{ height: 120, objectFit: 'contain', cursor: 'pointer', flexShrink: 0 }} onClick={() => window.location.href = '/dashboard'} />
            <div style={{ flex: 1 }} />
            <div style={{ display: 'flex', gap: 28, alignItems: 'center' }}>
              {['All', ...types].map(type => {
                const isActive = type === 'All' ? !activeType : activeType === type;
                return (
                  <button key={type} onClick={() => setActiveType(type === 'All' ? null : type)} style={{
                    background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0',
                    fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif",
                    fontWeight: isActive ? 700 : 400,
                    color: isActive ? '#050505' : '#777777',
                    borderBottom: isActive ? '2px solid #050505' : '2px solid transparent',
                  }}>{type}</button>
                );
              })}
            </div>
          </>
        )}
      </header>

      {isMobile && (
        <div style={{ position: 'fixed', top: 60, left: 0, right: 0, zIndex: 49, background: '#FFFFFF', borderBottom: '1px solid rgba(17,17,17,0.1)', overflowX: 'auto', scrollbarWidth: 'none', display: 'flex', padding: '0 24px' }}>
          {['All', ...types].map(type => {
            const isActive = type === 'All' ? !activeType : activeType === type;
            return (
              <button key={type} onClick={() => setActiveType(type === 'All' ? null : type)} style={{
                background: 'none', border: 'none', cursor: 'pointer',
                padding: '12px 0', marginRight: 24,
                fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: "'Hanken Grotesk', sans-serif",
                fontWeight: isActive ? 700 : 400, whiteSpace: 'nowrap',
                color: isActive ? '#050505' : '#777777',
                borderBottom: isActive ? '2px solid #050505' : '2px solid transparent',
              }}>{type}</button>
            );
          })}
        </div>
      )}

      <div style={{ padding: `${headerH + (isMobile ? 40 : 56)}px ${pad}px 0` }}>
        <div style={{ textAlign: 'right', marginBottom: 24 }}>
          <span style={{ fontSize: 9, color: '#777777', letterSpacing: '0.08em', fontFamily: 'monospace' }}>ISSUE {Math.max(...articles.map(a => a.issue), 1)} · {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase()}</span>
        </div>
        <h1 style={{ margin: 0, fontSize: isMobile ? 52 : 80, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 0.9, color: '#050505', fontFamily: "'Syne', sans-serif" }}>
          The<br />First Draft
        </h1>
        <div style={{ fontSize: 10, color: '#555555', letterSpacing: '0.08em', marginTop: 12, marginBottom: 32, fontFamily: 'monospace' }}>
          A publication by Arthouse
        </div>
        <div style={{ height: 4, background: '#E8362F', width: '100%' }} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', borderBottom: '1px solid rgba(17,17,17,0.08)' }}>
        <div style={{ position: 'relative', height: isMobile ? 280 : 480, overflow: 'hidden' }}>
          <img src={featured.hero} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
        <div style={{ padding: isMobile ? '32px 24px' : '56px 48px', display: 'flex', flexDirection: 'column', justifyContent: 'center', background: '#FFFFFF' }}>
          <div style={{ fontSize: 9, letterSpacing: '0.18em', fontWeight: 700, textTransform: 'uppercase', color: TYPE_COLOURS[featured.type], marginBottom: 18 }}>
            {featured.type}
            <span style={{ marginLeft: 10, fontSize: 9, color: '#777777', letterSpacing: '0.08em', fontWeight: 400 }}>· Featured</span>
          </div>
          <h2 style={{ margin: '0 0 14px', fontSize: isMobile ? 24 : 30, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em', color: '#050505', fontFamily: "'Syne', sans-serif" }}>{featured.title}</h2>
          <p style={{ margin: '0 0 24px', fontSize: isMobile ? 13 : 15, color: '#333333', lineHeight: 1.7, fontWeight: 300 }}>{featured.subtitle}</p>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 28, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: '#555555' }}>{featured.author}</span>
            <span style={{ width: 1, height: 8, background: 'rgba(17,17,17,0.12)', display: 'inline-block' }} />
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#555555' }}><Clock size={10} /> {featured.readTime}</span>
          </div>
          <button onClick={() => setSelectedArticle(featured)} style={{ alignSelf: 'flex-start', padding: '10px 24px', background: 'transparent', border: '1px solid rgba(155,160,172,0.4)', color: '#9BA0AC', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif" }}>
            Read Essay
          </button>
        </div>
      </div>

      <div style={{ padding: `${isMobile ? 32 : 48}px ${pad}px 80px` }}>
        {grid.length === 0 ? (
          <div style={{ padding: '60px 0', textAlign: 'center', fontSize: 13, color: '#777777', letterSpacing: '0.04em' }}>
            No articles in this category yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : (w < 1024 ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)'), gap: 16 }}>
            {grid.map(article => (
              <div key={article.id} onClick={() => setSelectedArticle(article)} style={{ background: '#FFFFFF', border: '1px solid rgba(17,17,17,0.08)', cursor: 'pointer' }}>
                <div style={{ width: '100%', height: isMobile ? 160 : 200, overflow: 'hidden' }}>
                  <img src={article.hero} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div style={{ padding: '20px' }}>
                  <div style={{ fontSize: 9, letterSpacing: '0.14em', fontWeight: 700, textTransform: 'uppercase', color: TYPE_COLOURS[article.type], marginBottom: 10 }}>
                    {article.type} <span style={{ color: '#777777', fontWeight: 400 }}>· Issue {article.issue}</span>
                  </div>
                  <h3 style={{ margin: '0 0 10px', fontSize: isMobile ? 15 : 17, fontWeight: 600, lineHeight: 1.35, letterSpacing: '-0.01em', color: '#050505', fontFamily: "'Syne', sans-serif" }}>{article.title}</h3>
                  <p style={{ margin: '0 0 18px', fontSize: isMobile ? 12 : 13, color: '#555555', lineHeight: 1.6, fontWeight: 300, display: '-webkit-box', WebkitLineClamp: isMobile ? 2 : 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{article.subtitle}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, color: '#555555' }}>{article.author}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#777777' }}><Clock size={10} /> {article.readTime}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ padding: `64px ${pad}px`, borderTop: '1px solid rgba(17,17,17,0.08)', background: '#FFFFFF' }}>
        <div style={{ maxWidth: 420, margin: '0 auto', textAlign: 'center' }}>
          <div style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>
            Subscribe
          </div>
          <p style={{ fontSize: 11, color: '#555555', marginBottom: 20, lineHeight: 1.6 }}>
            The First Draft is a publication by Arthouse. Get new issues delivered to your inbox.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <input type="email" placeholder="your@email.com" style={{ border: '1px solid rgba(17,17,17,0.2)', borderRight: 'none', padding: '10px 16px', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12,  width: 220, boxSizing: 'border-box' }} />
            <button style={{ padding: '10px 20px', background: '#E8362F', border: '1px solid #E8362F', color: '#FFFFFF', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif" }}>
              Subscribe
            </button>
          </div>
        </div>
      </div>

      <footer style={{ borderTop: '1px solid rgba(17,17,17,0.08)', padding: `${isMobile ? 24 : 32}px ${pad}px` }}>
        <div style={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 8 : 0, justifyContent: 'space-between' }}>
          <div style={{ fontSize: 10, color: '#777777', letterSpacing: '0.04em' }}>
            The First Draft · &copy; 2025 Arthouse
          </div>
          <div style={{ fontSize: 10, color: 'rgba(17,17,17,0.25)', letterSpacing: '0.06em' }}>
            Inspire. Entertain. Provoke.
          </div>
        </div>
      </footer>
    </div>
  );
}
