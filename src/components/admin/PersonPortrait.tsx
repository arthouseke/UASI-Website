'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { uploadFilmImage, validateImageFile } from '@/lib/media';
import { alpha, control, font, radius, token } from '@/lib/tokens';

interface PersonPortraitProps {
  value: string;
  onChange: (url: string) => void;
  folder: string;
}

export function PersonPortrait({ value, onChange, folder }: PersonPortraitProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const validation = validateImageFile(file);
    if (validation) { setError(validation); return; }
    setError('');
    setUploading(true);
    const result = await uploadFilmImage(file, folder);
    if (result.error) setError(result.error);
    else onChange(result.url);
    setUploading(false);
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void pick(e.dataTransfer.files?.[0]); }}
        style={{
          width: '100%',
          maxWidth: 260,
          aspectRatio: '2 / 3',
          background: value ? token.bg : control.fieldBg,
          border: `1px dashed ${dragging || !value ? alpha(token.apparatus, 0.6) : control.fieldBorder}`,
          borderRadius: radius.md,
          overflow: 'hidden',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {value ? (
          <img src={value} alt="Portrait preview" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            style={{ background: 'none', border: 'none', color: token.muted, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, cursor: 'pointer', fontFamily: font.body, fontSize: 11, padding: 20, minHeight: 44 }}
          >
            <ImagePlus size={22} />
            Upload portrait
          </button>
        )}
        {uploading && (
          <div style={{ position: 'absolute', inset: 0, background: alpha(token.bg, 0.78), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: token.text, fontSize: 11, fontFamily: font.mono }}>
            <Loader2 size={15} style={{ animation: 'ah-spin 0.8s linear infinite' }} /> Uploading
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} style={buttonStyle}>
          {value ? 'Replace' : 'Choose image'}
        </button>
        {value && (
          <button type="button" onClick={() => onChange('')} disabled={uploading} style={{ ...buttonStyle, color: control.danger }}>
            <Trash2 size={12} /> Remove
          </button>
        )}
      </div>
      <div style={{ marginTop: 6, fontSize: 10, color: token.muted, fontFamily: font.body }}>2:3 portrait, up to 25MB. PNG, JPG, WEBP, GIF or AVIF.</div>
      {error && <div role="alert" style={{ marginTop: 6, fontSize: 11, color: control.danger, fontFamily: font.body }}>{error}</div>}
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.currentTarget.value = ''; }} />
    </div>
  );
}

const buttonStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  minHeight: 28,
  padding: '5px 9px',
  background: 'transparent',
  border: `1px solid ${control.fieldBorder}`,
  borderRadius: radius.md,
  color: token.muted,
  fontFamily: font.body,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  cursor: 'pointer',
};
