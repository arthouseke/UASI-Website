#!/usr/bin/env node
/**
 * Export the Arthouse home dashboard (`src/app/(main)/dashboard/page.tsx`) as a
 * self-contained HTML file with live data baked in.
 *
 * Replicates the page's data flow exactly (anon Supabase client + RLS), then
 * renders a faithful static snapshot of the desktop layout:
 *   - transparent header + plain-text nav (Home active)
 *   - auto-cycling hero (reduced-motion gated, pause on hover)
 *   - Filmmaker Highlight
 *   - From the Vault (coverflow rendered as a static card row)
 *   - footer
 *
 * "Continue Watching" is intentionally omitted — it depends on the signed-in
 * user's watch history, which is not available to a static export.
 *
 * Usage:  node scripts/export-dashboard.mjs
 * Output: dashboard-export.html (project root)
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function loadEnv(path) {
  const out = {};
  const txt = readFileSync(path, 'utf8');
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[m[1]] = v;
  }
  return out;
}

const env = loadEnv(join(ROOT, '.env.local'));
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

const DISPLAY = "'Syne', sans-serif";
const BODY = "'Hanken Grotesk', sans-serif";
const MONO = "'IBM Plex Mono', monospace";

const playSvg = (size, color) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>`;

function sectionHeader(label) {
  return `<div style="display:flex;align-items:center;gap:16px;margin-bottom:28px;">
    <div style="width:4px;height:28px;background:#E8362F;flex-shrink:0;"></div>
    <span style="font-size:13px;letter-spacing:0.18em;color:#E8362F;text-transform:uppercase;font-weight:700;font-family:${BODY};">${esc(label)}</span>
    <div style="flex:1;height:1px;background:linear-gradient(to right, rgba(155,160,172,0.3), transparent);"></div>
  </div>`;
}

function heroOf(film) {
  const raw = Array.isArray(film.frames) ? film.frames : [];
  const frames = raw.length > 0 ? raw : film.hero_url ? [film.hero_url] : [];
  const idx = frames.length > 0 ? Math.min(Math.max(film.active_frame_index ?? 0, 0), frames.length - 1) : 0;
  return frames[idx] || film.hero_url || '';
}

const MIME = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.avif': 'image/avif', '.gif': 'image/gif' };
function resolveImage(src) {
  if (!src) return '';
  if (/^(https?:|data:)/i.test(src)) return src;
  if (src.startsWith('/')) {
    const p = join(ROOT, 'public', src.replace(/^\//, ''));
    if (existsSync(p)) {
      const ext = (p.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
      const mime = MIME[ext] || 'image/jpeg';
      try {
        return `data:${mime};base64,${readFileSync(p).toString('base64')}`;
      } catch {}
    }
  }
  return src;
}

async function main() {
  const [filmsRes, heroRes, colsRes, artRes] = await Promise.all([
    supabase
      .from('films')
      .select('id,title,year,genres,tagline,poster_url,hero_url,frames,active_frame_index')
      .in('status', ['published', 'public'])
      .order('id'),
    supabase.from('hero_config').select('*').order('slide_index').limit(6),
    supabase.from('collections').select('*, film_collections(film_id, position)').order('id'),
    supabase
      .from('articles')
      .select('id,title,body,author,issue,read_time')
      .eq('type', 'Filmmaker Spotlight')
      .eq('published', true)
      .eq('featured', true)
      .order('created_at', { ascending: false })
      .limit(1),
  ]);

  const films = filmsRes.data || [];
  const configSlides = heroRes.data || [];
  const cols = colsRes.data || [];
  const spotlightArticle = (artRes.data && artRes.data[0]) || null;

  console.log(`films=${films.length} heroConfig=${configSlides.length} collections=${cols.length} spotlight=${spotlightArticle ? spotlightArticle.title : '(none)'}`);
  if (films[0]) {
    console.log('sample film:', JSON.stringify({ title: films[0].title, poster_url: films[0].poster_url, hero_url: films[0].hero_url, frames: films[0].frames }, null, 2));
  }
  if (configSlides[0]) console.log('sample hero slide:', JSON.stringify(configSlides[0], null, 2));
  if (cols[0]) console.log('sample collection:', JSON.stringify({ name: cols[0].name, cover_url: cols[0].cover_url, is_featured: cols[0].is_featured, sort_mode: cols[0].sort_mode, entries: (cols[0].film_collections || []).length }, null, 2));

  // --- Replicate dashboard derivation -------------------------------------
  const filmMap = new Map(films.map((f) => [f.id, f]));

  const HERO_SLIDES = configSlides
    .filter((s) => s.active !== false)
    .map((s) => {
      const f = filmMap.get(s.film_id);
      if (!f) return null;
      return {
        id: f.id,
        label: s.label || 'Featured Film',
        title: f.title,
        image: heroOf(f) || f.poster_url || '',
        year: f.year,
        genre: (f.genres || [])[0] || '',
        tagline: f.tagline || undefined,
        curator: s.note_author || 'Arthouse Editorial',
        note_mode: ['curator', 'tagline', 'essay'].includes(s.note_mode) ? s.note_mode : 'curator',
        essay_article_id: s.essay_article_id || null,
        note: s.curator_note || undefined,
      };
    })
    .filter(Boolean);

  // No signed-in watch history → no continue-watching slide/section.
  const heroSlides = HERO_SLIDES.slice(0, 3);
  console.log('hero slides:', JSON.stringify(heroSlides.map((s) => ({ title: s.title, image: s.image, mode: s.note_mode, hasTagline: !!s.tagline })), null, 2));

  const dbCollections = cols.map((col) => {
    const sortMode = ['ranked', 'custom', 'a-z', 'year_new', 'year_old'].includes(col.sort_mode)
      ? col.sort_mode
      : col.is_ranked
        ? 'ranked'
        : 'custom';
    const entries = col.film_collections || [];
    const sorted = entries
      .map((fc) => ({ fc, film: filmMap.get(fc.film_id) }))
      .filter((x) => !!x.film);
    const yearNum = (f) => parseInt(f.year, 10) || 0;
    if (sortMode === 'ranked' || sortMode === 'custom') {
      sorted.sort((a, b) => (a.fc.position || 0) - (b.fc.position || 0));
    } else if (sortMode === 'a-z') {
      sorted.sort((a, b) => a.film.title.localeCompare(b.film.title));
    } else if (sortMode === 'year_old') {
      sorted.sort((a, b) => yearNum(a.film) - yearNum(b.film) || a.film.title.localeCompare(b.film.title));
    } else {
      sorted.sort((a, b) => yearNum(b.film) - yearNum(a.film) || a.film.title.localeCompare(b.film.title));
    }
    return {
      id: col.id,
      name: col.name,
      slug: col.slug,
      coverUrl: col.cover_url || null,
      isFeatured: col.is_featured ?? false,
      films: sorted.map((x) => x.film),
    };
  });

  const withFilms = dbCollections.filter((c) => c.films.length > 0);
  const featured = withFilms.filter((c) => c.isFeatured);
  const vaultSlides = (featured.length > 0 ? featured : withFilms).slice(0, 12).map((col) => ({
    id: col.id,
    src: col.coverUrl || col.films[0]?.poster_url || '',
    alt: col.name,
    title: col.name,
    slug: col.slug,
  }));

  const active = heroSlides[0];

  const heroBgHtml = heroSlides
    .map(
      (s, i) => `<div class="hero-bg" data-i="${i}" style="position:absolute;inset:0;opacity:${i === 0 ? 1 : 0};transition:opacity 0.9s ease;">
        <img src="${esc(resolveImage(s.image))}" alt="${esc(s.title)}" class="hero-push" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(0.45) saturate(0.85);" />
      </div>`
    )
    .join('');

  const heroContentHtml = heroSlides.map((s, i) => {
    const noteParts = [];
    if (s.note_mode === 'tagline') {
      if (s.tagline) {
        noteParts.push(`<p style="font-family:${BODY};font-weight:300;font-size:15px;line-height:1.6;color:rgba(237,230,214,0.6);margin:0 0 16px;font-style:italic;max-width:480px;">&ldquo;${esc(s.tagline)}&rdquo;</p>`);
      }
    } else if (s.note) {
      noteParts.push(`<p style="font-family:${BODY};font-weight:300;font-size:15px;line-height:1.6;color:rgba(237,230,214,0.6);margin:0 0 8px;font-style:italic;max-width:480px;">&ldquo;${esc(s.note)}&rdquo;</p>`);
      noteParts.push(`<div style="font-size:11px;color:rgba(237,230,214,0.3);font-family:${BODY};margin-bottom:16px;">&mdash; ${esc(s.curator)}</div>`);
    }

    const essayBtn =
      s.note_mode === 'essay' && s.essay_article_id
        ? `<a href="#" style="display:inline-flex;align-items:center;gap:8px;background:transparent;border:1px solid rgba(237,230,214,0.5);padding:10px 24px;font-family:${BODY};font-weight:700;font-size:11px;letter-spacing:0.12em;color:#EDE6D6;text-transform:uppercase;text-decoration:none;clip-path:polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px));">Read Essay</a>`
        : '';

    return `<div class="hero-content" data-i="${i}" style="position:absolute;bottom:104px;left:64px;max-width:560px;z-index:5;opacity:${i === 0 ? 1 : 0};pointer-events:${i === 0 ? 'auto' : 'none'};transition:opacity 0.6s ease;">
      <div style="font-size:10px;letter-spacing:0.22em;color:#E8362F;text-transform:uppercase;font-weight:700;font-family:${BODY};margin-bottom:10px;">${esc(s.label)}</div>
      <h1 style="font-family:${DISPLAY};font-weight:800;font-size:56px;line-height:0.92;letter-spacing:-0.03em;color:#EDE6D6;margin:0 0 12px;">${esc(s.title)}</h1>
      <div style="display:flex;gap:12px;align-items:center;margin-bottom:20px;">
        <span style="font-size:11px;color:rgba(237,230,214,0.45);letter-spacing:0.06em;">${esc(s.year)}</span>
        <div style="width:16px;height:1px;background:#E8362F;"></div>
        <span style="font-size:11px;color:rgba(237,230,214,0.45);letter-spacing:0.06em;">${esc(s.genre)}</span>
      </div>
      ${noteParts.join('')}
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <a href="#" style="display:inline-flex;align-items:center;gap:8px;background:#E8362F;border:1px solid #E8362F;padding:10px 24px;font-family:${BODY};font-weight:700;font-size:11px;letter-spacing:0.12em;color:#050505;text-transform:uppercase;text-decoration:none;clip-path:polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 5px 100%, 0 calc(100% - 5px));">${playSvg(11, '#050505')} Watch Now</a>
        ${essayBtn}
      </div>
    </div>`;
  }).join('');

  const dotsHtml = heroSlides
    .map(
      (s, i) => `<button type="button" class="hero-dot" data-i="${i}" aria-label="Slide ${i + 1}: ${esc(s.title)}" style="width:${i === 0 ? 28 : 14}px;height:3px;background:${i === 0 ? '#E8362F' : 'rgba(237,230,214,0.2)'};border:none;cursor:pointer;transition:all 0.3s ease;"></button>`
    )
    .join('');

  const heroSection = active
    ? `<section id="hero" style="position:relative;height:100vh;min-height:560px;overflow:hidden;background:#050505;">
        ${heroBgHtml}
        <div style="position:absolute;inset:0;background:linear-gradient(110deg, rgba(5,5,5,0.72) 0%, rgba(5,5,5,0.22) 50%, transparent 70%);"></div>
        <div style="position:absolute;bottom:0;left:0;right:0;height:60%;background:linear-gradient(to top, #050505 0%, transparent 100%);"></div>
        ${heroContentHtml}
        <div class="hero-counter" style="position:absolute;bottom:24px;left:64px;z-index:10;font-family:${MONO};font-size:11px;letter-spacing:0.14em;color:rgba(237,230,214,0.5);">01 / ${String(heroSlides.length).padStart(2, '0')}</div>
        <div style="position:absolute;bottom:28px;right:64px;z-index:10;display:flex;gap:6px;">${dotsHtml}</div>
      </section>`
    : '';

  const spotlightSection = spotlightArticle
    ? `<section style="padding:0 64px 80px;">
        ${sectionHeader('Filmmaker Highlight')}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:stretch;">
          <div style="position:relative;width:100%;aspect-ratio:16/9;background:#050505;border:1px solid #E8362F;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;">
            ${playSvg(44, 'rgba(232,54,47,0.35)')}
            <span style="font-family:${MONO};font-size:10px;letter-spacing:0.16em;color:rgba(237,230,214,0.4);text-transform:uppercase;">Interview coming soon</span>
          </div>
          <div style="display:flex;flex-direction:column;justify-content:center;">
            <div style="font-size:9px;letter-spacing:0.18em;color:rgba(237,230,214,0.35);text-transform:uppercase;font-weight:600;font-family:${BODY};margin-bottom:12px;">${esc(spotlightArticle.issue ? `Issue ${spotlightArticle.issue}` : 'Filmmaker Portrait')}</div>
            <h2 style="font-family:${DISPLAY};font-weight:800;font-size:36px;color:#EDE6D6;margin:0 0 14px;line-height:1.05;letter-spacing:-0.02em;max-width:560px;">${esc(spotlightArticle.title)}</h2>
            <p style="font-family:${BODY};font-weight:300;font-size:13px;line-height:1.7;color:rgba(237,230,214,0.55);margin:0 0 22px;max-width:520px;">${esc(articleExcerpt(spotlightArticle))}&hellip;</p>
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <a href="#" style="display:inline-flex;align-items:center;gap:8px;background:transparent;border:1px solid rgba(155,160,172,0.4);padding:10px 22px;font-family:${BODY};font-weight:600;font-size:10px;letter-spacing:0.08em;color:#9BA0AC;text-transform:uppercase;text-decoration:none;">Read the Portrait <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9BA0AC" stroke-width="2" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg></a>
              <span style="font-family:${BODY};font-size:11px;color:rgba(237,230,214,0.4);">By ${esc(spotlightArticle.author)}</span>
            </div>
          </div>
        </div>
      </section>`
    : '';

  const vaultSection = vaultSlides.length
    ? `<section style="padding:0 64px 100px;">
        ${sectionHeader('From the Vault')}
        <div style="display:flex;gap:18px;overflow-x:auto;padding-bottom:40px;scrollbar-width:none;">
          ${vaultSlides
            .map(
              (slide) => `<div role="link" tabindex="0" style="flex-shrink:0;width:300px;height:400px;cursor:pointer;position:relative;overflow:hidden;border:1px solid rgba(255,255,255,0.06);">
                <img src="${esc(resolveImage(slide.src))}" alt="${esc(slide.alt)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;filter:brightness(0.6) saturate(0.9);" />
                <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(5,5,5,0.12) 0%, transparent 25%, rgba(5,5,5,0.75) 70%, #050505 100%);z-index:1;"></div>
                <div style="position:absolute;bottom:16px;left:16px;right:16px;z-index:2;">
                  <div style="font-family:${DISPLAY};font-weight:700;font-size:16px;color:#EDE6D6;line-height:1.15;">${esc(slide.title)}</div>
                </div>
              </div>`
            )
            .join('')}
        </div>
        <div style="display:flex;justify-content:center;margin-top:40px;">
          <a href="#" style="display:inline-flex;align-items:center;gap:8px;background:transparent;border:none;padding:8px 0;font-family:${BODY};font-weight:600;font-size:10px;letter-spacing:0.1em;color:#9BA0AC;text-transform:uppercase;text-decoration:none;">Browse the full library <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9BA0AC" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7"/></svg></a>
        </div>
      </section>`
    : '';

  const htmlHead = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Arthouse — Curated Independent Film</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=Hanken+Grotesk:wght@300;400;500;600;700&family=IBM+Plex+Mono:wght@400;500&family=Big+Shoulders:wght@600&display=swap" rel="stylesheet" />
<style>
  html { background:#050505; }
  body { margin:0; background:#050505; color:#EDE6D6; font-family:${BODY}; -webkit-font-smoothing:antialiased; }
  ::-webkit-scrollbar { display:none; }
  @keyframes heroPush { from { transform:scale(1.05); } to { transform:scale(1.14); } }
  .hero-push { animation:heroPush 7s linear forwards; transform-origin:center; }
  @keyframes fadeUp { from { opacity:0; transform:translateY(30px); } to { opacity:1; transform:translateY(0); } }
  .hero-content.visible { animation:fadeUp 0.6s ease; }
  @media (prefers-reduced-motion: reduce) {
    .hero-push { animation:none !important; }
  }
</style>
</head>
<body>
  <header style="position:fixed;top:0;left:0;right:0;z-index:50;height:60px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;background:transparent;border-bottom:1px solid transparent;padding:0 24px;">
    <div style="justify-self:start;">
      <a href="#" style="text-decoration:none;display:inline-flex;align-items:baseline;">
        <span style="font-family:${DISPLAY};font-weight:800;font-size:18px;line-height:1;letter-spacing:-0.01em;text-transform:uppercase;color:#EDE6D6;">ARTHOUSE</span>
      </a>
    </div>
    <nav style="justify-self:center;display:flex;gap:2px;align-items:center;">
      <a href="#" style="display:flex;align-items:center;padding:7px 12px;text-decoration:none;font-family:${BODY};font-size:12px;font-weight:600;letter-spacing:0.06em;color:#EDE6D6;position:relative;">Home<div style="position:absolute;bottom:2px;left:12px;right:12px;height:2px;background:#2D5FE8;"></div></a>
      <a href="#" style="display:flex;align-items:center;padding:7px 12px;text-decoration:none;font-family:${BODY};font-size:12px;font-weight:400;letter-spacing:0.06em;color:rgba(237,230,214,0.55);position:relative;">Discover</a>
      <a href="#" style="display:flex;align-items:center;padding:7px 12px;text-decoration:none;font-family:${BODY};font-size:12px;font-weight:400;letter-spacing:0.06em;color:rgba(237,230,214,0.55);position:relative;">Search</a>
      <a href="#" style="display:flex;align-items:center;padding:7px 12px;text-decoration:none;font-family:${BODY};font-size:12px;font-weight:400;letter-spacing:0.06em;color:rgba(237,230,214,0.55);position:relative;">The First Draft</a>
    </nav>
    <div style="justify-self:end;display:flex;align-items:center;gap:6px;">
      <span style="width:32px;height:32px;border-radius:50%;border:1.5px solid rgba(155,160,172,0.4);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:#EDE6D6;">?</span>
    </div>
  </header>

  <main style="background:#050505;min-height:100vh;">`;

  const htmlTail = `
    <footer style="border-top:1px solid rgba(255,255,255,0.06);padding:32px 64px;display:flex;align-items:center;justify-content:space-between;">
      <span style="font-family:${DISPLAY};font-weight:800;font-size:16px;line-height:1;letter-spacing:-0.01em;text-transform:uppercase;color:#EDE6D6;opacity:0.4;">ARTHOUSE</span>
      <div style="font-family:${BODY};font-weight:300;font-size:11px;color:rgba(237,230,214,0.15);letter-spacing:0.06em;">Inspire. Entertain. Provoke.</div>
      <div style="display:flex;gap:24px;flex-wrap:wrap;">
        ${['About', 'Press', 'Careers', 'Privacy', 'Terms'].map((item) => `<a href="#" style="font-family:${BODY};font-weight:400;font-size:10px;letter-spacing:0.06em;color:rgba(237,230,214,0.25);text-decoration:none;">${item}</a>`).join('')}
      </div>
    </footer>
  </main>

  <script>
    (function () {
      var n = ${heroSlides.length};
      if (n <= 1) return;
      var idx = 0;
      var paused = false;
      var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var bgs = Array.prototype.slice.call(document.querySelectorAll('.hero-bg'));
      var contents = Array.prototype.slice.call(document.querySelectorAll('.hero-content'));
      var dots = Array.prototype.slice.call(document.querySelectorAll('.hero-dot'));
      var counter = document.querySelector('.hero-counter');

      function pad(v) { return String(v).padStart(2, '0'); }
      function show(i) {
        idx = ((i % n) + n) % n;
        bgs.forEach(function (el, k) { el.style.opacity = k === idx ? '1' : '0'; });
        contents.forEach(function (el, k) {
          var on = k === idx;
          el.style.opacity = on ? '1' : '0';
          el.style.pointerEvents = on ? 'auto' : 'none';
          el.classList.toggle('visible', on);
        });
        dots.forEach(function (el, k) {
          el.style.width = k === idx ? '28px' : '14px';
          el.style.background = k === idx ? '#E8362F' : 'rgba(237,230,214,0.2)';
        });
        if (counter) counter.textContent = pad(idx + 1) + ' / ' + pad(n);
      }
      dots.forEach(function (el) {
        el.addEventListener('click', function () { show(parseInt(el.getAttribute('data-i'), 10)); });
      });
      var hero = document.getElementById('hero');
      if (hero) {
        hero.addEventListener('mouseenter', function () { paused = true; });
        hero.addEventListener('mouseleave', function () { paused = false; });
        hero.addEventListener('focusin', function () { paused = true; });
        hero.addEventListener('focusout', function () { paused = false; });
      }
      if (!reduced) {
        setInterval(function () { if (!paused) show(idx + 1); }, 6500);
      }
    })();
  </script>
</body>
</html>`;

  const html = htmlHead + heroSection + spotlightSection + vaultSection + htmlTail;

  const outPath = join(ROOT, 'dashboard-export.html');
  writeFileSync(outPath, html, 'utf8');
  console.log(`\nWrote ${outPath} (${(html.length / 1024).toFixed(1)} KB)`);
}

function articleExcerpt(article) {
  const body = article.body;
  const text = Array.isArray(body)
    ? body.join(' ')
    : typeof body === 'string'
      ? body
      : '';
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

