'use client';

import { useEffect, useRef, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { token, alpha, control, font, radius } from '@/lib/tokens';

export type PlaybackKind = 'youtube' | 'vimeo' | 'video';

export function detectPlaybackKind(url: string): PlaybackKind {
  if (/youtube\.com|youtu\.be/i.test(url)) return 'youtube';
  if (/vimeo\.com/i.test(url)) return 'vimeo';
  return 'video';
}

export function youtubeEmbedUrl(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? `https://www.youtube.com/embed/${m[1]}?rel=0&autoplay=1` : null;
}

export function vimeoEmbedUrl(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return m ? `https://player.vimeo.com/video/${m[1]}?autoplay=1` : null;
}

interface Props {
  url: string;
  title: string;
  onClose: () => void;
}

export default function MediaPlayerModal({ url, title, onClose }: Props) {
  const kind = detectPlaybackKind(url);
  const embed = kind === 'youtube' ? youtubeEmbedUrl(url) : kind === 'vimeo' ? vimeoEmbedUrl(url) : null;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 200, background: alpha(token.bg, 0.85), backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} role="dialog" aria-modal="true">
      <div onClick={e => e.stopPropagation()} style={{ width: 'min(920px, 100%)', background: token.surface, border: `1px solid ${control.chrome}`, borderRadius: radius.md, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: `1px solid ${alpha(token.text, 0.07)}` }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: token.text, fontFamily: font.body }}>{title}</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: alpha(token.text, 0.6) }} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div style={{ position: 'relative', aspectRatio: '16/9', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {kind === 'video' || !embed ? (
            <video
              ref={videoRef}
              src={url}
              controls
              autoPlay
              playsInline
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              onError={() => setErr('This video could not be played.')}
            />
          ) : (
            <iframe
              src={embed || undefined}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }}
            />
          )}
          {err && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, color: alpha(token.text, 0.7), fontSize: 12 }}>
              <AlertTriangle size={18} color={control.danger} />
              {err}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}