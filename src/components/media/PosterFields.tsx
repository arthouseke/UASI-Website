'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { uploadFilmImage } from '@/lib/media';
import { ACCENT, MUTED, BORDER, lbl, dropzone } from './styles';

export type PosterKey = 'poster_url' | 'landscape_poster_url' | 'poster_promo_url' | 'landscape_promo_url';

interface PosterFieldDef {
  key: PosterKey;
  label: string;
  hint: string;
  ratio: string;
  required?: boolean;
}

const FIELDS: PosterFieldDef[] = [
  { key: 'poster_url', label: 'Main Poster', hint: 'Artwork + title · required', ratio: '2 / 3', required: true },
  { key: 'landscape_poster_url', label: 'Landscape Artwork', hint: '16:9 artwork, no text', ratio: '16 / 9' },
  { key: 'poster_promo_url', label: 'Portrait Promo', hint: '2:3 with credits', ratio: '2 / 3' },
  { key: 'landscape_promo_url', label: 'Landscape Promo', hint: '16:9 with credits', ratio: '16 / 9' },
];

function Tile({ def, value, folder, onChange }: { def: PosterFieldDef; value?: string | null; folder: string; onChange: (url: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const start = async (file: File | undefined | null) => {
    if (!file) return;
    setBusy(true);
    setErr('');
    const { url, error } = await uploadFilmImage(file, `${folder}/posters`, def.key.replace('_url', ''));
    setBusy(false);
    if (error || !url) { setErr(error || 'Upload failed'); return; }
    onChange(url);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
        <label style={lbl}>
          {def.label} {def.required && <span style={{ color: ACCENT }}>*</span>}
        </label>
        {value && (
          <button
            onClick={(e) => { e.stopPropagation(); onChange(''); }}
            style={{ background: 'none', border: 'none', color: 'rgba(224,85,85,0.8)', cursor: 'pointer', fontSize: 10, fontFamily: "'Hanken Grotesk', sans-serif", letterSpacing: '0.08em', textTransform: 'uppercase' }}
          >
            Remove
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={(e) => { start(e.target.files?.[0]); e.target.value = ''; }}
      />
      <div
        onClick={() => inputRef.current?.click()}
        style={{ ...dropzone, aspectRatio: def.ratio, borderColor: value ? 'rgba(155,160,172,0.55)' : def.required ? 'rgba(155,160,172,0.45)' : BORDER }}
      >
        {value ? (
          <img src={value} alt={def.label} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ padding: 12 }}>
            {busy ? (
              <Loader2 size={20} color={ACCENT} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <ImagePlus size={20} color="rgba(155,160,172,0.5)" style={{ marginBottom: 8 }} />
            )}
            <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.45)' }}>Click to upload</div>
            <div style={{ fontSize: 9, color: 'rgba(237,230,214,0.25)', marginTop: 4 }}>{def.hint}</div>
          </div>
        )}
      </div>
      {err && <div style={{ marginTop: 6, fontSize: 10, color: '#e05555' }}>{err}</div>}
    </div>
  );
}

export interface PosterFieldsValue {
  poster_url?: string | null;
  landscape_poster_url?: string | null;
  poster_promo_url?: string | null;
  landscape_promo_url?: string | null;
}

interface Props {
  values: PosterFieldsValue;
  onChange: (key: PosterKey, url: string) => void;
  folder: string;
}

export default function PosterFields({ values, onChange, folder }: Props) {
  const missingRequired = !values.poster_url;
  return (
    <div>
      {missingRequired && (
        <div style={{ marginBottom: 12, fontSize: 11, color: 'rgba(243,156,18,0.9)', background: 'rgba(243,156,18,0.08)', border: '1px solid rgba(243,156,18,0.2)', padding: '8px 12px' }}>
          The main poster (artwork + title) is required before submitting.
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        {FIELDS.map((def) => (
          <Tile key={def.key} def={def} value={values[def.key]} folder={folder} onChange={(url) => onChange(def.key, url)} />
        ))}
      </div>
      <div style={{ marginTop: 8, fontSize: 10, color: MUTED }}>
        Images are uploaded at full resolution — we never downscale. Persisted immediately when you change the active frame or a field below.
      </div>
    </div>
  );
}