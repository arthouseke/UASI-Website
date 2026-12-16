'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, Play, Plus, Save, Trash2, X } from 'lucide-react';
import { Checkbox } from '@/components/ui/Selection';
import { clearCache } from '@/lib/films';
import { token, font, alpha, control, radius } from '@/lib/tokens';
import { FilmSearchInput, type FilmLite } from './adminEditors';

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
  note_author?: string | null;
  essay_article_id?: number | null;
}

const SLIDE_COLUMNS = 'id,slide_index,label,film_id,curator_note,subtitle,tags,companion_film_ids,active,note_mode,note_author,essay_article_id';

const NEW_SLIDE = (index: number): HeroSlide => ({
  slide_index: index, label: `Slide ${index + 1}`, film_id: null, curator_note: null, subtitle: null,
  tags: [], companion_film_ids: [], active: true, note_mode: 'curator', note_author: 'Arthouse Editorial', essay_article_id: null,
});

export default function HeroSlidesEditor({ films }: { films: FilmLite[] }) {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [articles, setArticles] = useState<{ id: number; title: string; type: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  useEffect(() => {
    (async () => {
      const supabase = await supabasePromise;
      const { data } = await (supabase.from('hero_config') as any).select(SLIDE_COLUMNS).order('slide_index');
      if (data && data.length > 0) {
        setSlides(data.map((s: Record<string, any>) => ({
          ...s,
          tags: s.tags || [],
          companion_film_ids: s.companion_film_ids || [],
          note_mode: (['curator', 'tagline', 'essay'] as const).includes(s.note_mode) ? s.note_mode : 'curator',
          note_author: s.note_author || 'Arthouse Editorial',
          essay_article_id: s.essay_article_id || null,
        })));
      } else {
        setSlides([NEW_SLIDE(0), NEW_SLIDE(1), NEW_SLIDE(2)]);
      }
      const { data: art } = await (supabase.from('articles') as any).select('id,title,type').eq('published', true).order('title');
      if (art) setArticles(art);
      setLoading(false);
    })();
  }, []);

  const updateSlide = (idx: number, patch: Partial<HeroSlide>) => {
    setSlides(prev => prev.map((s, i) => i === idx ? { ...s, ...patch } : s));
    setDirty(true);
    setSaveError(null);
  };

  const addSlide = () => {
    setSlides(prev => [...prev, NEW_SLIDE(prev.length)]);
    setPreviewIdx(slides.length);
    setDirty(true);
    setSaveError(null);
  };

  const removeSlide = async (idx: number) => {
    const target = slides[idx];
    if (target?.id) {
      const supabase = await supabasePromise;
      const { error } = await (supabase.from('hero_config') as any).delete().eq('id', target.id);
      if (error) { setSaveError(error.message); return; }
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
    const results = await Promise.all(slides.map((s, i) => {
      const payload = { ...s, slide_index: i };
      return s.id
        ? (supabase.from('hero_config') as any).update(payload).eq('id', s.id)
        : (supabase.from('hero_config') as any).insert(payload);
    }));
    const failed = results.find((r: { error: { message: string } | null }) => r.error);
    if (failed) {
      setSaveError(failed.error.message);
      setSaving(false);
      return;
    }
    const { data } = await (supabase.from('hero_config') as any).select(SLIDE_COLUMNS).order('slide_index');
    if (data) setSlides(data.map((s: Record<string, any>) => ({
      ...s,
      tags: s.tags || [],
      companion_film_ids: s.companion_film_ids || [],
      note_mode: (['curator', 'tagline', 'essay'] as const).includes(s.note_mode) ? s.note_mode : 'curator',
      note_author: s.note_author || 'Arthouse Editorial',
      essay_article_id: s.essay_article_id || null,
    })));
    clearCache();
    setDirty(false);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (loading) return <div style={{ fontSize: 13, color: token.muted }}>Loading…</div>;

  const previewSlide = slides[previewIdx] || slides[0];
  const previewFilm = films.find(f => f.id === previewSlide?.film_id);
  const previewCompanions = (previewSlide?.companion_film_ids || [])
    .map(id => films.find(f => f.id === id)).filter(Boolean) as FilmLite[];

  const renderSlideEditor = (slide: HeroSlide, idx: number) => {
    const selectedFilm = films.find(f => f.id === slide.film_id);
    const companionFilms = slide.companion_film_ids.map(id => films.find(f => f.id === id)).filter(Boolean) as FilmLite[];
    return (
      <div style={{ background: token.surface, border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md, padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 24, height: 24, borderRadius: '50%', background: alpha(token.text, 0.08), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: token.text }}>{idx + 1}</span>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Slide {idx + 1}</span>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: token.muted }}>
            <Checkbox checked={slide.active} onChange={v => updateSlide(idx, { active: v })} /> Active
          </label>
        </div>

        <div className="ah-hero-pair">
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Label</label>
            <input value={slide.label} onChange={e => updateSlide(idx, { label: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 13, fontFamily: font.body, borderRadius: radius.md }} />
          </div>
          <div>
            <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Subtitle (optional)</label>
            <input value={slide.subtitle || ''} onChange={e => updateSlide(idx, { subtitle: e.target.value })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 13, fontFamily: font.body, borderRadius: radius.md }} />
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Featured film</label>
          <FilmSearchInput films={films} value={slide.film_id} onChange={id => updateSlide(idx, { film_id: id })} />
          {selectedFilm && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, padding: '8px 12px', background: control.fieldBg, borderRadius: radius.md }}>
              <div style={{ width: 36, height: 44, overflow: 'hidden', borderRadius: radius.md, flexShrink: 0, background: token.bg }}>
                {selectedFilm.portrait && <img src={selectedFilm.portrait} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>{selectedFilm.title}</div>
                <div style={{ fontSize: 10, color: token.muted }}>{[selectedFilm.year, selectedFilm.genres[0]].filter(Boolean).join(' · ')}</div>
              </div>
            </div>
          )}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Note type</label>
          <select value={slide.note_mode} onChange={e => updateSlide(idx, { note_mode: e.target.value as HeroSlide['note_mode'] })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }}>
            <option value="curator">Curator&rsquo;s note</option>
            <option value="essay">Essay excerpt</option>
            <option value="tagline">Tagline</option>
          </select>
        </div>

        {slide.note_mode === 'tagline' ? (
          <div style={{ marginBottom: 16, padding: '10px 14px', background: control.fieldBg, borderRadius: radius.md, fontSize: 12, color: token.muted, lineHeight: 1.5 }}>
            {selectedFilm?.tagline ? <>Uses the film&rsquo;s tagline: <span style={{ fontStyle: 'italic', color: alpha(token.text, 0.8) }}>&ldquo;{selectedFilm.tagline}&rdquo;</span></> : 'Tagline mode shows the selected film’s own tagline. Pick a film to preview it.'}
          </div>
        ) : (
          <>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>
                {slide.note_mode === 'essay' ? 'Essay excerpt' : 'Curator note'}
              </label>
              <textarea rows={3} value={slide.curator_note || ''} onChange={e => updateSlide(idx, { curator_note: e.target.value })} placeholder={slide.note_mode === 'essay' ? 'Paste the essay excerpt here…' : "Write a curator note for this week's selection…"} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md, resize: 'vertical' }} />
            </div>
            <div className="ah-hero-pair">
              <div>
                <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Byline</label>
                <input value={slide.note_author || ''} onChange={e => updateSlide(idx, { note_author: e.target.value })} placeholder="Arthouse Editorial" style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }} />
              </div>
              {slide.note_mode === 'essay' && (
                <div>
                  <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Read essay</label>
                  <select value={slide.essay_article_id || ''} onChange={e => updateSlide(idx, { essay_article_id: e.target.value ? parseInt(e.target.value, 10) : null })} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }}>
                    <option value="">Select article…</option>
                    {articles.map(a => (
                      <option key={a.id} value={a.id}>{a.type ? `${a.type} · ` : ''}{a.title}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </>
        )}

        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Companion Films (shown alongside this week&apos;s pick)</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {companionFilms.map(f => (
              <span key={f.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: alpha(token.text, 0.06), borderRadius: radius.md, fontSize: 11, color: token.muted }}>
                {f.title}
                <button onClick={() => updateSlide(idx, { companion_film_ids: slide.companion_film_ids.filter(id => id !== f.id) })} title="Remove companion film" aria-label={`Remove ${f.title}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, padding: 0, background: 'none', border: 'none', cursor: 'pointer', color: control.danger }}><X size={11} /></button>
              </span>
            ))}
          </div>
          <FilmSearchInput films={films.filter(f => !slide.companion_film_ids.includes(f.id))} value={null} onChange={id => { if (id) updateSlide(idx, { companion_film_ids: [...slide.companion_film_ids, id] }); }} placeholder="Add companion film…" />
        </div>

        <div>
          <label style={{ fontSize: 9, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>Tags</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {slide.tags.map((tag, ti) => (
              <span key={ti} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: alpha(token.text, 0.06), borderRadius: radius.md, fontSize: 11, color: token.muted }}>
                {tag}
                <button onClick={() => updateSlide(idx, { tags: slide.tags.filter((_, i) => i !== ti) })} title="Remove tag" aria-label={`Remove tag ${tag}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, padding: 0, background: 'none', border: 'none', cursor: 'pointer', color: control.danger }}><X size={11} /></button>
              </span>
            ))}
          </div>
          <input placeholder="Type a tag and press Enter" aria-label="Add tag" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const val = (e.target as HTMLInputElement).value.trim(); if (val) { updateSlide(idx, { tags: [...slide.tags, val] }); (e.target as HTMLInputElement).value = ''; } } }} style={{ width: '100%', padding: '8px 12px', background: control.fieldBg, border: `1px solid ${control.fieldBorder}`, color: token.text, fontSize: 12, fontFamily: font.body, borderRadius: radius.md }} />
        </div>
      </div>
    );
  };

  const previewPanel = (
    <div>
      <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 12, fontWeight: 600 }}>Live preview · Slide {previewIdx + 1}</div>
      <div style={{ position: 'relative', aspectRatio: '16/9', overflow: 'hidden', background: token.bg, border: `1px solid ${control.fieldBorder}` }}>
        {previewFilm?.hero || previewFilm?.portrait ? (
          <img src={previewFilm?.hero || previewFilm?.portrait} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.5) saturate(0.85)' }} />
        ) : null}
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(110deg, ${alpha(token.surface, 0.7)} 0%, ${alpha(token.surface, 0.2)} 50%, transparent 70%)` }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '60%', background: `linear-gradient(to top, ${token.bg} 0%, transparent 100%)` }} />
        <div style={{ position: 'absolute', bottom: 16, left: 18, maxWidth: '70%' }}>
          <div style={{ fontSize: 8, letterSpacing: '0.22em', color: token.text, textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body, marginBottom: 6 }}>{previewSlide?.label || 'Featured film'}</div>
          <h3 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 18, lineHeight: 1, letterSpacing: '-0.02em', color: token.text, margin: '0 0 6px' }}>{previewFilm?.title || '—'}</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 9, color: token.muted }}>{previewFilm?.year || '—'}</span>
            <span style={{ width: 1, height: 8, background: token.accent }} />
            <span style={{ fontSize: 9, color: token.muted }}>{previewFilm?.genres?.[0] || ''}</span>
          </div>
          {previewSlide?.note_mode === 'tagline' ? (
            previewFilm?.tagline && (
              <p style={{ fontSize: 10, lineHeight: 1.5, color: alpha(token.text, 0.75), margin: '0 0 10px', fontStyle: 'italic' }}>&ldquo;{previewFilm.tagline}&rdquo;</p>
            )
          ) : (
            previewSlide?.curator_note && (
              <>
                <p style={{ fontSize: 10, lineHeight: 1.5, color: alpha(token.text, 0.75), margin: '0 0 6px', fontStyle: 'italic' }}>&ldquo;{previewSlide.curator_note}&rdquo;</p>
                <div style={{ fontSize: 9, color: token.muted, marginBottom: 8 }}>{previewSlide.note_author || 'Arthouse Editorial'}</div>
              </>
            )
          )}
          {(previewSlide?.tags || []).length > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
              {(previewSlide?.tags || []).map((t, i) => (
                <span key={i} style={{ padding: '2px 8px', background: alpha(token.text, 0.12), fontSize: 8, color: token.muted, fontFamily: font.body }}>{t}</span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: token.accent, border: `1px solid ${token.accent}`, padding: '8px 18px', fontFamily: font.body, fontWeight: 700, fontSize: 9, letterSpacing: '0.12em', color: token.bg, textTransform: 'uppercase' }}>
              <Play size={10} fill={token.bg} color={token.bg} /> Watch Now
            </span>
            {previewSlide?.note_mode === 'essay' && previewSlide.essay_article_id && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: `1px solid ${alpha(token.text, 0.5)}`, padding: '8px 18px', fontFamily: font.body, fontWeight: 700, fontSize: 9, letterSpacing: '0.12em', color: token.text, textTransform: 'uppercase' }}>
                <ArrowUpRight size={10} /> Read Essay
              </span>
            )}
            {previewCompanions.length > 0 && (
              <div style={{ display: 'flex', gap: 8, marginLeft: 4 }}>
                {previewCompanions.slice(0, 3).map(f => (
                  <div key={f.id} style={{ width: 28, height: 42, overflow: 'hidden', border: `1px solid ${control.chrome}` }}>
                    {f.portrait && <img src={f.portrait} alt={f.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <p style={{ fontSize: 10, color: token.muted, marginTop: 10, lineHeight: 1.6 }}>
        The preview updates live as you edit. Use the chips above to switch slides.
      </p>
    </div>
  );

  return (
    <div>
      <style>{`
        .ah-hero-pair { display: grid; grid-template-columns: 1fr; gap: 16px; margin-bottom: 16px; }
        .ah-hero-edit-grid { display: flex; flex-direction: column; gap: 20px; }
        .ah-hero-preview { order: -1; }
        @media (min-width: 768px) {
          .ah-hero-pair { grid-template-columns: 1fr 1fr; }
          .ah-hero-edit-grid {
            display: grid;
            grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
            gap: 24px;
            align-items: start;
          }
          .ah-hero-preview { order: 0; position: sticky; top: 32px; align-self: start; }
        }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Home hero</h2>
          <p style={{ fontSize: 13, color: token.muted, margin: 0 }}>Slides that rotate at the top of the member home.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {saved && <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: token.text, fontWeight: 600 }}><Check size={13} /> Saved</span>}
          <button onClick={saveAll} disabled={!dirty || saving} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 22px', background: dirty && !saving ? token.accent : alpha(token.text, 0.06), border: 'none', cursor: dirty && !saving ? 'pointer' : 'not-allowed', color: dirty && !saving ? token.bg : token.muted, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontFamily: font.body, borderRadius: radius.md }}>
            <Save size={13} /> {saving ? 'Saving…' : 'Save slides'}
          </button>
        </div>
      </div>

      {saveError && (
        <div role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 20, padding: '12px 16px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.5)}`, borderRadius: radius.md, fontSize: 12, color: control.danger, lineHeight: 1.5 }}>
          <button onClick={() => setSaveError(null)} aria-label="Dismiss error" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: control.danger, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24 }}><X size={13} /></button>
          <span>Failed to save: {saveError}. Your changes have not been saved. Fix the issue and try again.</span>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, overflowX: 'auto', paddingBottom: 4 }}>
        {slides.map((slide, idx) => (
          <div key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: previewIdx === idx ? alpha(token.apparatus, 0.15) : token.surface, border: previewIdx === idx ? `1px solid ${alpha(token.apparatus, 0.6)}` : `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md, whiteSpace: 'nowrap' }}>
            <button onClick={() => setPreviewIdx(idx)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', minHeight: 24, display: 'inline-flex', alignItems: 'center', fontSize: 12, fontWeight: previewIdx === idx ? 600 : 400, color: token.text }}>Slide {idx + 1}</button>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <button onClick={() => moveSlide(idx, -1)} title="Move up" aria-label={`Move slide ${idx + 1} up`} style={{ cursor: idx === 0 ? 'not-allowed' : 'pointer', opacity: idx === 0 ? 0.3 : 1, color: token.muted, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, background: 'none', border: 'none', padding: 0 }}><ChevronUp size={13} /></button>
              <button onClick={() => moveSlide(idx, 1)} title="Move down" aria-label={`Move slide ${idx + 1} down`} style={{ cursor: idx === slides.length - 1 ? 'not-allowed' : 'pointer', opacity: idx === slides.length - 1 ? 0.3 : 1, color: token.muted, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, background: 'none', border: 'none', padding: 0 }}><ChevronDown size={13} /></button>
              <Checkbox checked={slide.active} onChange={v => updateSlide(idx, { active: v })} />
              <button onClick={() => removeSlide(idx)} title="Delete slide" aria-label={`Delete slide ${idx + 1}`} style={{ cursor: 'pointer', color: token.muted, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, background: 'none', border: 'none', padding: 0 }}><Trash2 size={12} /></button>
            </span>
          </div>
        ))}
        <button onClick={addSlide} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'transparent', border: `1px dashed ${alpha(token.text, 0.2)}`, borderRadius: radius.md, cursor: 'pointer', color: token.text, fontSize: 12, fontFamily: font.body, whiteSpace: 'nowrap' }}>
          <Plus size={12} /> Add Slide
        </button>
      </div>

      <div className="ah-hero-edit-grid">
        <div>{slides[previewIdx] ? renderSlideEditor(slides[previewIdx], previewIdx) : null}</div>
        <div className="ah-hero-preview">{previewPanel}</div>
      </div>
    </div>
  );
}
