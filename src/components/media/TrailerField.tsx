'use client';

import { useRef, useState } from 'react';
import { Loader2, Link2, Upload, Trash2 } from 'lucide-react';
import { uploadFilmVideo } from '@/lib/media';
import { ACCENT, BORDER, MUTED, lbl, inp } from './styles';
import { token, alpha, control, font, radius } from '@/lib/tokens';

interface Props {
  value?: string | null;
  onChange: (url: string) => void;
  filmId: number;
}

export default function TrailerField({ value, onChange, filmId }: Props) {
  const looksLink = !!value && /(youtube\.com|youtu\.be|vimeo\.com)/i.test(value);
  const [mode, setMode] = useState<'upload' | 'link'>(value ? (looksLink ? 'link' : 'upload') : 'link');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErr('');
    const { url, error } = await uploadFilmVideo(filmId, file);
    setBusy(false);
    if (error || !url) { setErr(error || 'Upload failed'); return; }
    onChange(url);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
        <label style={lbl}>Trailer</label>
        {value && (
          <button
            onClick={() => onChange('')}
            style={{ background: 'none', border: 'none', color: control.danger, cursor: 'pointer', fontSize: 10, fontFamily: font.body, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <Trash2 size={11} /> Remove
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button onClick={() => setMode('upload')} style={{ ...seg(mode === 'upload') }}><Upload size={11} /> Upload</button>
        <button onClick={() => setMode('link')} style={{ ...seg(mode === 'link') }}><Link2 size={11} /> Link</button>
      </div>

      {mode === 'link' ? (
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://youtube.com/… or https://…/trailer.mp4"
          style={inp}
        />
      ) : (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/m4v"
            style={{ display: 'none' }}
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }}
          />
          <button
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            style={{ ...seg(true), width: '100%', justifyContent: 'center', padding: '10px 12px', borderStyle: 'dashed' }}
          >
            {busy ? <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} /> : <Upload size={11} />}
            {value ? 'Replace trailer' : 'Upload trailer'}
          </button>
          {value && !looksLink && (
            <div style={{ marginTop: 8, fontSize: 10, color: MUTED, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</div>
          )}
        </>
      )}

      {err && <div style={{ marginTop: 6, fontSize: 10, color: control.danger }}>{err}</div>}
    </div>
  );
}

function seg(active: boolean): React.CSSProperties {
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