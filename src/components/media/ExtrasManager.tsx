'use client';

import { useRef, useState } from 'react';
import { Plus, Trash2, Loader2, Link2, Upload, Film } from 'lucide-react';
import { EXTRA_KINDS, newExtraId, uploadFilmImage, uploadFilmVideo } from '@/lib/media';
import type { ExtraItem, ExtraKind } from '@/lib/media';
import { ACCENT, BORDER, MUTED, lbl, inp, smallBtn } from './styles';
import { token, alpha, control, font, radius } from '@/lib/tokens';

interface Props {
  extras: ExtraItem[];
  onChange: (extras: ExtraItem[]) => void;
  folder: string;
  filmId: number;
}

export default function ExtrasManager({ extras, onChange, folder, filmId }: Props) {
  const [busyIdx, setBusyIdx] = useState<number | null>(null);
  const [busyThumb, setBusyThumb] = useState<number | null>(null);
  const [err, setErr] = useState('');

  const fileRefs = useRef<(HTMLInputElement | null)[]>([]);
  const thumbRefs = useRef<(HTMLInputElement | null)[]>([]);

  const patchItem = (i: number, patch: Partial<ExtraItem>) => {
    const next = extras.map((item, idx) => (idx === i ? { ...item, ...patch } : item));
    onChange(next);
  };

  const removeItem = (i: number) => onChange(extras.filter((_, idx) => idx !== i));

  const addItem = () => {
    onChange([...extras, { id: newExtraId(), kind: 'bts', label: '', url: '', source: 'upload' }]);
  };

  const uploadVideo = async (i: number, file: File) => {
    setBusyIdx(i);
    setErr('');
    const { url, error } = await uploadFilmVideo(filmId, file);
    setBusyIdx(null);
    if (error || !url) { setErr(error || 'Video upload failed'); return; }
    patchItem(i, { url, source: 'upload', hlsUrl: null });
  };

  const uploadThumb = async (i: number, file: File) => {
    setBusyThumb(i);
    setErr('');
    const { url, error } = await uploadFilmImage(file, `${folder}/extras`, `thumb-${i}`);
    setBusyThumb(null);
    if (error || !url) { setErr(error || 'Thumbnail upload failed'); return; }
    patchItem(i, { thumbnail: url });
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
        <label style={lbl}>Extras</label>
        <span style={{ fontSize: 10, color: alpha(token.text, 0.3) }}>Behind the scenes, documentaries, interviews…</span>
      </div>

      {extras.length === 0 && (
        <div style={{ border: `1px dashed ${BORDER}`, padding: 20, textAlign: 'center', color: alpha(token.text, 0.35), fontSize: 11 }}>
          No extras yet. Add behind-the-scenes footage, a documentary, an interview or a featurette.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {extras.map((item, i) => (
          <div key={item.id} style={{ border: `1px solid ${BORDER}`, background: token.surface, padding: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 12, marginBottom: 10 }}>
              <div>
                <label style={lbl}>Type</label>
                <select
                  value={item.kind}
                  onChange={(e) => patchItem(i, { kind: e.target.value as ExtraKind })}
                  style={{ ...inp, cursor: 'pointer' }}
                >
                  {EXTRA_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
              </div>
              <div>
                <label style={lbl}>Label</label>
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) => patchItem(i, { label: e.target.value })}
                  placeholder="e.g. On-set interviews, Making of…"
                  style={inp}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
              <button onClick={() => patchItem(i, { source: 'upload' })} style={{ ...segBtn(item.source === 'upload') }}>
                <Upload size={11} /> Upload
              </button>
              <button onClick={() => patchItem(i, { source: 'link' })} style={{ ...segBtn(item.source === 'link') }}>
                <Link2 size={11} /> Link
              </button>
              <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Film size={11} color={MUTED} />
                <span style={{ fontSize: 10, color: MUTED }}>{item.source === 'upload' ? 'Uploaded video' : 'YouTube / Vimeo / mp4 URL'}</span>
              </span>
            </div>

            {item.source === 'link' ? (
              <input
                type="text"
                value={item.url}
                onChange={(e) => patchItem(i, { url: e.target.value })}
                placeholder="https://youtube.com/… or https://…/clip.mp4"
                style={inp}
              />
            ) : (
              <div>
                <input
                  ref={(el) => { fileRefs.current[i] = el; }}
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,video/m4v"
                  style={{ display: 'none' }}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadVideo(i, f); e.target.value = ''; }}
                />
                <button
                  onClick={() => fileRefs.current[i]?.click()}
                  disabled={busyIdx === i}
                  style={{ ...smallBtn, width: '100%', justifyContent: 'center', padding: '10px 12px', borderStyle: 'dashed' }}
                >
                  {busyIdx === i ? <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} /> : <Upload size={11} />}
                  {item.url ? 'Replace video' : 'Upload video'}
                </button>
                {item.url && (
                  <div style={{ marginTop: 8, fontSize: 10, color: alpha(token.text, 0.45), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.url}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  ref={(el) => { thumbRefs.current[i] = el; }}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadThumb(i, f); e.target.value = ''; }}
                />
                <div
                  onClick={() => thumbRefs.current[i]?.click()}
                  style={{ width: 56, height: 32, border: `1px dashed ${BORDER}`, cursor: 'pointer', overflow: 'hidden', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', background: alpha(token.text, 0.02) }}
                >
                  {busyThumb === i ? (
                    <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} color={ACCENT} />
                  ) : item.thumbnail ? (
                    <img src={item.thumbnail} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: 8, color: alpha(token.text, 0.35), letterSpacing: '0.05em', textTransform: 'uppercase' }}>Thumb</span>
                  )}
                </div>
                {item.thumbnail && (
                  <button onClick={() => patchItem(i, { thumbnail: null })} style={{ ...smallBtn, padding: '4px 8px' }}>Remove</button>
                )}
              </div>
              <button
                onClick={() => removeItem(i)}
                style={{ marginLeft: 'auto', ...smallBtn, color: control.danger, borderColor: control.danger }}
              >
                <Trash2 size={11} /> Remove
              </button>
            </div>
          </div>
        ))}
      </div>

      {err && <div style={{ marginTop: 10, fontSize: 10, color: control.danger }}>{err}</div>}

      <button onClick={addItem} style={{ ...smallBtn, marginTop: 12 }}>
        <Plus size={11} /> Add extra
      </button>
      <div style={{ marginTop: 8, fontSize: 10, color: alpha(token.text, 0.3) }}>
        Uploaded extras play in our player; links embed the source. Thumbnails are full-resolution uploads.
      </div>
    </div>
  );
}

function segBtn(active: boolean): React.CSSProperties {
  return {
    display: 'inline-flex', alignItems: 'center', gap: 6,
    background: active ? ACCENT : alpha(token.text, 0.04),
    border: `1px solid ${active ? ACCENT : BORDER}`,
    color: active ? token.text : alpha(token.text, 0.7),
    padding: '7px 12px', fontSize: 10, fontFamily: font.body,
    fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase',
    cursor: 'pointer', borderRadius: radius.md,
  };
}