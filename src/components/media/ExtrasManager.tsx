'use client';

import { useRef, useState } from 'react';
import { Plus, Trash2, Loader2, Link2, Upload, Film } from 'lucide-react';
import { EXTRA_KINDS, newExtraId, uploadFilmImage, uploadFilmVideo } from '@/lib/media';
import type { ExtraItem, ExtraKind } from '@/lib/media';
import { token, alpha, control, font, radius } from '@/lib/tokens';

/**
 * Extras manager — the wizard's half of the Extras surface.
 *
 * The behaviour was always right (upload or link, type, label, thumbnail); the
 * presentation was the part nobody had looked at. It had been styled from the
 * legacy `media/styles.tsx` set: 10px labels at `rgba(Newsprint,0.35)` ≈ 2.6:1,
 * helper text at 0.3, and 9px buttons with 6px padding — all below the § 8
 * floor. This file now owns its own token-based styles, so it can be fixed
 * without dragging the poster/frame/trailer editors along with it.
 */

interface Props {
  extras: ExtraItem[];
  onChange: (extras: ExtraItem[]) => void;
  folder: string;
  filmId: number;
}

const label: React.CSSProperties = {
  display: 'block',
  marginBottom: 6,
  fontFamily: font.mono,
  fontSize: 10,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  fontWeight: 600,
  color: token.muted,
};

const field: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  background: control.fieldBg,
  border: `1px solid ${control.fieldBorder}`,
  borderRadius: radius.md,
  color: token.text,
  fontFamily: font.body,
  fontSize: 13,
};

const smallBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  minHeight: 28,
  padding: '7px 11px',
  background: control.fieldBg,
  border: `1px solid ${control.fieldBorder}`,
  borderRadius: radius.md,
  color: token.text,
  fontFamily: font.body,
  fontSize: 10,
  fontWeight: 600,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  cursor: 'pointer',
};

function segBtn(active: boolean): React.CSSProperties {
  return {
    ...smallBtn,
    background: active ? control.on : control.fieldBg,
    borderColor: active ? control.on : control.fieldBorder,
    color: active ? control.onText : token.muted,
  };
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
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, marginBottom: 8 }}>
        <span style={label}>Extras</span>
        <span style={{ fontFamily: font.body, fontSize: 11, color: token.muted }}>
          Behind the scenes, documentaries, interviews&hellip;
        </span>
      </div>

      {extras.length === 0 && (
        <div
          style={{
            border: `1px dashed ${control.fieldBorder}`,
            borderRadius: radius.md,
            padding: 22,
            textAlign: 'center',
            fontFamily: font.body,
            fontSize: 12,
            lineHeight: 1.6,
            color: token.muted,
          }}
        >
          No extras yet. Add behind-the-scenes footage, a documentary, an interview or a featurette.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {extras.map((item, i) => (
          <div
            key={item.id}
            style={{
              border: `1px solid ${token.hairline}`,
              borderRadius: radius.md,
              background: token.surface,
              padding: 14,
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 12, marginBottom: 10 }}>
              <div>
                <label style={label} htmlFor={`extra-kind-${item.id}`}>Type</label>
                <select
                  id={`extra-kind-${item.id}`}
                  value={item.kind}
                  onChange={(e) => patchItem(i, { kind: e.target.value as ExtraKind })}
                  style={{ ...field, cursor: 'pointer' }}
                >
                  {EXTRA_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
              </div>
              <div>
                <label style={label} htmlFor={`extra-label-${item.id}`}>Label</label>
                <input
                  id={`extra-label-${item.id}`}
                  type="text"
                  value={item.label}
                  onChange={(e) => patchItem(i, { label: e.target.value })}
                  placeholder="e.g. On-set interviews, Making of…"
                  style={field}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => patchItem(i, { source: 'upload' })} style={segBtn(item.source === 'upload')}>
                <Upload size={11} aria-hidden="true" /> Upload
              </button>
              <button type="button" onClick={() => patchItem(i, { source: 'link' })} style={segBtn(item.source === 'link')}>
                <Link2 size={11} aria-hidden="true" /> Link
              </button>
              <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Film size={11} color={token.muted} aria-hidden="true" />
                <span style={{ fontFamily: font.body, fontSize: 11, color: token.muted }}>
                  {item.source === 'upload' ? 'Uploaded video' : 'YouTube / Vimeo / mp4 URL'}
                </span>
              </span>
            </div>

            {item.source === 'link' ? (
              <input
                type="text"
                value={item.url}
                onChange={(e) => patchItem(i, { url: e.target.value })}
                placeholder="https://youtube.com/… or https://…/clip.mp4"
                aria-label={`Extra ${i + 1} link`}
                style={field}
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
                  type="button"
                  onClick={() => fileRefs.current[i]?.click()}
                  disabled={busyIdx === i}
                  style={{
                    ...smallBtn,
                    width: '100%',
                    minHeight: 38,
                    borderStyle: 'dashed',
                    color: busyIdx === i ? token.muted : token.text,
                  }}
                >
                  {busyIdx === i ? <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true" /> : <Upload size={11} aria-hidden="true" />}
                  {item.url ? 'Replace video' : 'Upload video'}
                </button>
                {item.url && (
                  <div
                    style={{
                      marginTop: 8,
                      fontFamily: font.mono,
                      fontSize: 10,
                      color: token.muted,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.url}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  ref={(el) => { thumbRefs.current[i] = el; }}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadThumb(i, f); e.target.value = ''; }}
                />
                <button
                  type="button"
                  onClick={() => thumbRefs.current[i]?.click()}
                  aria-label={item.thumbnail ? `Replace thumbnail for extra ${i + 1}` : `Add thumbnail for extra ${i + 1}`}
                  style={{
                    width: 56,
                    height: 34,
                    padding: 0,
                    border: `1px dashed ${control.fieldBorder}`,
                    borderRadius: radius.md,
                    background: alpha(token.text, 0.02),
                    cursor: 'pointer',
                    overflow: 'hidden',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {busyThumb === i ? (
                    <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} color={token.accent} aria-hidden="true" />
                  ) : item.thumbnail ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={item.thumbnail} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.muted }}>
                      Thumb
                    </span>
                  )}
                </button>
                {item.thumbnail && (
                  <button type="button" onClick={() => patchItem(i, { thumbnail: null })} style={smallBtn}>
                    Remove thumb
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeItem(i)}
                style={{
                  ...smallBtn,
                  marginLeft: 'auto',
                  // The destructive signal lives in the border, fill and icon —
                  // not the label. Error red on its own tint is 4.14:1 and this
                  // label is 10px, so the words stay Newsprint.
                  color: token.text,
                  borderColor: control.dangerBorder,
                  background: control.dangerBg,
                }}
              >
                <Trash2 size={11} color={control.danger} aria-hidden="true" /> Remove
              </button>
            </div>
          </div>
        ))}
      </div>

      {err && (
        <div role="alert" style={{ marginTop: 10, fontFamily: font.body, fontSize: 11, color: control.danger }}>
          {err}
        </div>
      )}

      <button type="button" onClick={addItem} style={{ ...smallBtn, marginTop: 12 }}>
        <Plus size={11} aria-hidden="true" /> Add extra
      </button>
      <div style={{ marginTop: 8, fontFamily: font.body, fontSize: 11, lineHeight: 1.6, color: token.muted }}>
        Uploaded extras play in our player; links embed the source. Thumbnails are full-resolution uploads.
      </div>
    </div>
  );
}
