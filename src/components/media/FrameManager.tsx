'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Loader2, ChevronLeft, ChevronRight, X, Star } from 'lucide-react';
import { uploadFilmImage, MAX_FRAMES } from '@/lib/media';
import { ACCENT, BORDER, lbl, formatBytes } from './styles';
import { token, alpha, control } from '@/lib/tokens';

interface Props {
  frames: string[];
  activeFrameIndex: number;
  onChange: (frames: string[], activeFrameIndex: number) => void;
  folder: string;
}

export default function FrameManager({ frames, activeFrameIndex, onChange, folder }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [picked, setPicked] = useState<File[]>([]);

  const start = async (files: File[]) => {
    if (files.length === 0) return;
    const room = MAX_FRAMES - frames.length;
    const batch = files.slice(0, room);
    setPicked(batch);
    setBusy(true);
    setErr('');
    const uploaded: string[] = [];
    for (const file of batch) {
      const { url, error } = await uploadFilmImage(file, `${folder}/frames`);
      if (error || !url) { setErr(error || 'Upload failed'); break; }
      uploaded.push(url);
    }
    setBusy(false);
    setPicked([]);
    if (uploaded.length > 0) onChange([...frames, ...uploaded].slice(0, MAX_FRAMES), activeFrameIndex);
  };

  const remove = (i: number) => {
    const next = frames.filter((_, idx) => idx !== i);
    const active = i === activeFrameIndex ? 0 : i < activeFrameIndex ? activeFrameIndex - 1 : activeFrameIndex;
    onChange(next, Math.min(active, Math.max(next.length - 1, 0)));
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= frames.length) return;
    const next = [...frames];
    [next[i], next[j]] = [next[j], next[i]];
    const active = activeFrameIndex === i ? j : activeFrameIndex === j ? i : activeFrameIndex;
    onChange(next, active);
  };

  const setActive = (i: number) => onChange(frames, i);

  const addMany = async (files: File[]) => {
    if (frames.length >= MAX_FRAMES) { setErr(`Maximum of ${MAX_FRAMES} frames`); return; }
    await start(files);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
        <label style={lbl}>Frames</label>
        <span style={{ fontSize: 10, color: alpha(token.text, 0.3) }}>{frames.length}/{MAX_FRAMES}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
        {frames.map((src, i) => {
          const isActive = i === activeFrameIndex;
          return (
            <div key={`${src}-${i}`} style={{ position: 'relative', border: `1px solid ${isActive ? alpha(token.apparatus, 0.7) : BORDER}`, background: token.surface, padding: 4 }}>
              <div
                onClick={() => setActive(i)}
                title={isActive ? 'Active frame' : 'Set as active frame'}
                style={{ position: 'relative', aspectRatio: '16/9', overflow: 'hidden', cursor: 'pointer' }}
              >
                <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', filter: isActive ? 'none' : 'brightness(0.7)' }} />
                {isActive && (
                  <div style={{ position: 'absolute', top: 6, left: 6, display: 'flex', alignItems: 'center', gap: 4, background: ACCENT, color: token.bg, padding: '2px 6px', fontSize: 8, letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 700 }}>
                    <Star size={9} /> Active
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
                <div style={{ display: 'flex', gap: 2 }}>
                  <button onClick={() => move(i, -1)} disabled={i === 0} style={ghost}><ChevronLeft size={12} /></button>
                  <button onClick={() => move(i, 1)} disabled={i === frames.length - 1} style={ghost}><ChevronRight size={12} /></button>
                </div>
                <button onClick={() => remove(i)} style={{ ...ghost, color: control.danger }}><X size={12} /></button>
              </div>
            </div>
          );
        })}

        {frames.length < MAX_FRAMES && (
          <div
            onClick={() => inputRef.current?.click()}
            style={{ border: `2px dashed ${BORDER}`, aspectRatio: '16/9', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', gap: 6, background: alpha(token.text, 0.02) }}
          >
            {busy ? (
              <Loader2 size={18} color={ACCENT} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <ImagePlus size={18} color={alpha(token.muted, 0.5)} />
            )}
            <div style={{ fontSize: 9, color: alpha(token.text, 0.35), letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {busy ? `Uploading ${picked.length}` : 'Add frames'}
            </div>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => { addMany(Array.from(e.target.files || [])); e.target.value = ''; }}
      />

      {err && <div style={{ marginTop: 8, fontSize: 10, color: control.danger }}>{err}</div>}
      <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: alpha(token.text, 0.3) }}>
        {picked.length > 0 && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Loader2 size={10} style={{ animation: 'spin 1s linear infinite' }} /> {picked.length} file{picked.length > 1 ? 's' : ''} · max {formatBytes(Math.max(...picked.map(f => f.size), 0))}</span>}
        <span>Select multiple stills at once · click a frame to make it the active hero</span>
      </div>
      <div style={{ marginTop: 6 }}><span style={{ fontSize: 10, color: alpha(token.text, 0.3) }}>The active frame drives the film hero across the site. Frames are full-resolution uploads.</span></div>
    </div>
  );
}

const ghost: React.CSSProperties = { background: 'none', border: 'none', color: alpha(token.text, 0.6), cursor: 'pointer', padding: 2, display: 'flex', alignItems: 'center' };