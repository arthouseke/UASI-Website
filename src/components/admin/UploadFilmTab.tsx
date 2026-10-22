'use client';

import { useState } from 'react';
import FilmWizard from '@/components/wizard/FilmWizard';
import { token, font, alpha, radius } from '@/lib/tokens';
import { useIsMobile, type FilmLite } from './adminEditors';

export default function UploadFilmTab({ films }: { films: FilmLite[] }) {
  const [resetKey, setResetKey] = useState(0);
  const isMobile = useIsMobile();
  const originals = films.filter(f => f.arthouse);

  return (
    <div>
      <FilmWizard key={resetKey} mode="admin" onPublished={() => setTimeout(() => setResetKey(k => k + 1), 500)} />
      {originals.length > 0 && (
        <div style={{ marginTop: 40 }}>
          <div style={{ fontSize: 11, letterSpacing: '0.14em', color: token.muted, textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>Previously Published</div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
            {originals.map(film => (
              <div key={film.id} style={{ background: token.surface, border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md, padding: '16px' }}>
                <div style={{ display: 'flex', gap: 12 }}>
                  <div style={{ width: 48, height: 64, overflow: 'hidden', borderRadius: radius.md, flexShrink: 0, background: token.bg }}>
                    {film.portrait && <img src={film.portrait} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>{film.title}</div>
                    <div style={{ fontSize: 11, color: token.muted }}>{[film.year, film.director].filter(Boolean).join(' · ')}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
