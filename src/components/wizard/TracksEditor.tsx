'use client';

import { useRef, useState } from 'react';
import { Plus, Trash2, Loader2, Upload } from 'lucide-react';
import type { FilmDraftApi } from './useFilmDraft';
import { uploadSubtitle } from '@/lib/media';
import { palette as p, control } from '@/lib/tokens';
import { card, cardTitle, cardHint, inp, TEXT, ACCENT } from './wizardStyles';

const LANG_NAMES: Record<string, string> = {
  en: 'English', eng: 'English', es: 'Spanish', spa: 'Spanish', fr: 'French', fra: 'French',
  de: 'German', ger: 'German', it: 'Italian', ita: 'Italian', pt: 'Portuguese', por: 'Portuguese',
  ja: 'Japanese', jpn: 'Japanese', ko: 'Korean', kor: 'Korean', zh: 'Chinese', zho: 'Chinese',
  ar: 'Arabic', ara: 'Arabic', hi: 'Hindi', hin: 'Hindi', sw: 'Swahili', swa: 'Swahili',
};

function langName(tag?: unknown): string | null {
  if (typeof tag !== 'string' || !tag) return null;
  const low = tag.toLowerCase();
  if (low === 'zxx') return null;
  return LANG_NAMES[low] || low.toUpperCase();
}

function channelsOf(ch?: unknown): string {
  const n = Number(ch) || 0;
  if (n >= 8) return '7.1';
  if (n >= 6) return '5.1';
  if (n === 2) return 'Stereo';
  if (n === 1) return 'Mono';
  return '';
}

const chip: React.CSSProperties = {
  flexShrink: 0, minWidth: 104, background: 'rgba(45,95,232,0.12)',
  border: '1px solid rgba(45,95,232,0.35)', color: p.protest, borderRadius: 999,
  padding: '4px 10px', fontSize: 10, letterSpacing: '0.04em', textAlign: 'center',
  fontFamily: '"IBM Plex Mono", monospace',
};

const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 };
const rowAdd: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' };
const inputSm: React.CSSProperties = { ...inp, padding: '9px 12px' };
const inputLang: React.CSSProperties = { ...inp, padding: '9px 10px', maxWidth: 64 };
const subHead: React.CSSProperties = { fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(237,230,214,0.5)', fontWeight: 600, marginBottom: 10, marginTop: 4 };
const subHeadSubs: React.CSSProperties = { ...subHead, margin: '18px 0 10px' };
const empty: React.CSSProperties = { fontSize: 11, color: 'rgba(237,230,214,0.3)', marginBottom: 12 };
const errBox: React.CSSProperties = { marginTop: 8, fontSize: 11, color: control.danger };
const fname: React.CSSProperties = { fontSize: 10, color: 'rgba(237,230,214,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140 };
const seg: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(155,160,172,0.3)', color: 'rgba(237,230,214,0.7)', padding: '7px 10px',
  fontSize: 10, fontFamily: '"Hanken Grotesk", sans-serif', fontWeight: 600, cursor: 'pointer', borderRadius: 8,
};
const segPrimary: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(232,54,47,0.35)',
  border: `1px solid ${ACCENT}`, color: TEXT, padding: '7px 12px', fontSize: 10,
  fontFamily: '"Hanken Grotesk", sans-serif', fontWeight: 700, cursor: 'pointer', borderRadius: 8,
};

interface Props {
  w: FilmDraftApi;
  source: Record<string, unknown> | null;
}

// Editorial track control: rename the tracks the ingest found (the labels a
// watcher sees in the player) and add/replace/remove sidecar subtitle files.
// Names persist to films.metadata.tracks; sidecar subs also mirror into
// metadata.subtitles so the watch page keeps working unchanged.
export default function TracksEditor({ w, source }: Props) {
  const meta = (source?.metadata && typeof source.metadata === 'object') ? (source.metadata as Record<string, unknown>) : {};
  const probeAudio = (Array.isArray(meta.audio_tracks) ? meta.audio_tracks : []) as { language?: unknown; title?: unknown; channels?: unknown }[];
  const probeSubs = (Array.isArray(meta.subtitle_tracks) ? meta.subtitle_tracks : []) as { language?: unknown; title?: unknown }[];

  const [adding, setAdding] = useState(false);
  const [nLang, setNLang] = useState('');
  const [nLabel, setNLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const addFileRef = useRef<HTMLInputElement>(null);
  const rowFiles = useRef<Record<number, HTMLInputElement | null>>({});

  const audioValue = function (key: string, fallback: string) {
    const ov = w.trackAudio.find(function (p) { return p.key === key; });
    return ov ? ov.label : fallback;
  };
  const subValue = function (lang: string, fallback: string) {
    const ov = w.embeddedLabels.find(function (p) { return p.lang === lang; });
    return ov ? ov.label : fallback;
  };

  const uploadAndAdd = async function (lang: string, label: string) {
    const file = addFileRef.current?.files?.[0];
    if (!file) { setErr('Choose a subtitle file first.'); return; }
    setBusy(true); setErr('');
    const { url, error } = await uploadSubtitle(w.filmId ?? 0, file);
    setBusy(false);
    if (error || !url) { setErr(error || 'Upload failed'); return; }
    w.addSubtitle({ lang: lang || 'en', label: label || 'Subtitles', url });
    if (addFileRef.current) addFileRef.current.value = '';
    setNLang(''); setNLabel(''); setAdding(false);
  };

  const replaceSub = async function (i: number, file: File | undefined) {
    if (!file) return;
    const { url, error } = await uploadSubtitle(w.filmId ?? 0, file);
    if (error || !url) { setErr(error || 'Upload failed'); return; }
    w.updateSubtitle(i, { url });
  };

  const nameOf = function (url: string) {
    const last = url.split('/').pop() || '';
    return last.length > 42 ? last.slice(0, 39) + '...' : last;
  };


  // One row per audible rendition: each probe stream yields its native
  // layout, and a surround (5.1/7.1) stream also yields its stereo downmix.
  const rows: { key: string; lang: string; kind: string; chip: string; fallback: string; downmix: boolean }[] = [];
  probeAudio.forEach(function (t, i) {
    const lang = (typeof t.language === 'string' && t.language) ? t.language : ((['zxx','mul','mis'][i]) || 'zxx');
    const ch = Number(t.channels) || 0;
    const tag = channelsOf(t.channels);
    const name = (typeof t.title === 'string' && t.title)
      ? t.title
      : ([langName(t.language), tag].filter(Boolean).join(' \u00b7 ') || ('Audio ' + (i + 1)));
    const surround = ch > 5;
    const kind = surround ? '5' : '2';
    rows.push({ key: lang + '|' + kind, lang, kind, chip: surround ? (tag || '5.1') : (tag || 'Stereo'), fallback: name, downmix: false });
    if (surround) {
      rows.push({ key: lang + '|2', lang, kind: '2', chip: 'Stereo', fallback: name + ' (Stereo downmix)', downmix: true });
    }
  });
  return (
    <div style={card}>
      <div style={cardTitle}>Tracks &amp; Subtitles</div>
      <div style={cardHint}>
        Friendly names for the watcher, plus subtitles you add yourself. Names are stored on the film - the player applies them without a re-encode.
      </div>

      <div style={subHead}>Audio Tracks</div>
            {rows.length === 0 ? (
        <div style={empty}>Track names appear once the source file has been probed.</div>
      ) : rows.map(function (r, i) {
        return (
          <div key={i} style={row}>
            <span style={chip}>{r.chip}</span>
            <input
              style={inputSm}
              value={audioValue(r.key, r.fallback)}
              onChange={function (e) { w.setAudioTrackLabel(r.key, r.lang, r.kind, e.target.value); }}
              placeholder={r.kind === '5' ? 'Name of the 5.1 mix' : (r.downmix ? 'Name of the stereo downmix' : 'Name of track')}
            />
          </div>
        );
      })}
      <div style={subHeadSubs}>Subtitles</div>
      {probeSubs.map(function (s, i) {
        const lang = (typeof s.language === 'string' && s.language) ? s.language : 'zxx';
        const fallback = (typeof s.title === 'string' && s.title) || langName(s.language) || 'Subtitle ' + (i + 1);
        return (
          <div key={i} style={row}>
            <span style={chip}>Embedded</span>
            <input
              style={inputSm}
              value={subValue(lang, fallback)}
              onChange={function (e) { w.setEmbeddedSubLabel(lang, e.target.value); }}
              placeholder={'Embedded subtitle ' + (i + 1)}
            />
          </div>
        );
      })}

      {w.sidecarSubs.map(function (s, i) {
        return (
          <div key={i} style={row}>
            <input style={inputLang} value={s.lang} onChange={function (e) { w.updateSubtitle(i, { lang: e.target.value }); }} placeholder='en' title='Language code' />
            <input style={inputSm} value={s.label} onChange={function (e) { w.updateSubtitle(i, { label: e.target.value }); }} placeholder='Subtitle label' />
            <input ref={function (el) { rowFiles.current[i] = el; }} type='file' accept='.srt,.vtt,.ass,.ssa,text/vtt,text/srt' style={{ display: 'none' }} onChange={function (e) { replaceSub(i, e.target.files?.[0]); e.target.value = ''; }} />
            <button onClick={function () { rowFiles.current[i]?.click(); }} style={seg} title='Replace file'><Upload size={11} /></button>
            <span style={fname}>{nameOf(s.url)}</span>
            <button onClick={function () { w.removeSubtitle(i); }} style={seg} title='Remove'><Trash2 size={11} /></button>
          </div>
        );
      })}

      {probeSubs.length === 0 && w.sidecarSubs.length === 0 && (
        <div style={empty}>No subtitle tracks yet - embedded ones from the file appear here, or add your own file below.</div>
      )}

      {adding ? (
        <div style={rowAdd}>
          <input style={inputLang} value={nLang} onChange={function (e) { setNLang(e.target.value); }} placeholder='en' title='Language code' />
          <input style={inputSm} value={nLabel} onChange={function (e) { setNLabel(e.target.value); }} placeholder='Subtitle label' />
          <input ref={addFileRef} type='file' accept='.srt,.vtt,.ass,.ssa,text/vtt,text/srt' style={{ display: 'none' }} />
          <button onClick={function () { addFileRef.current?.click(); }} style={seg}>
            {busy ? <Loader2 size={11} /> : <Upload size={11} />} {busy ? 'Uploading' : 'File'}
          </button>
          <button onClick={function () { void uploadAndAdd(nLang.trim(), nLabel.trim()); }} disabled={busy} style={segPrimary}>Add</button>
          <button onClick={function () { setAdding(false); }} style={seg}>Cancel</button>
        </div>
      ) : (
        <button onClick={function () { setAdding(true); }} style={segPrimary}>
          <Plus size={11} /> Add subtitle file
        </button>
      )}
      {err && <div style={errBox}>{err}</div>}
    </div>
  );
}


