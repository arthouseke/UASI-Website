import { ImageResponse } from 'next/og';
import { token, alpha, palette } from '@/lib/tokens';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: `linear-gradient(135deg, ${token.bg} 0%, ${token.surface} 55%, ${palette.risoDeep} 100%)`,
          color: token.text,
          padding: 72,
        }}
      >
        <div style={{ display: 'flex', fontSize: 28, letterSpacing: '0.24em', color: token.accent, fontWeight: 700 }}>
          ARTHOUSE
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 20, color: alpha(token.text, 0.5), letterSpacing: '0.18em', marginBottom: 20 }}>
            CURATED INDEPENDENT CINEMA
          </div>
          <div style={{ display: 'flex', fontSize: 72, fontWeight: 800, lineHeight: 1.05 }}>
            Films that deserve
            <br />
            your full attention.
          </div>
        </div>
        <div style={{ display: 'flex', fontSize: 20, color: alpha(token.text, 0.4), letterSpacing: '0.1em' }}>
          Curated by people, not algorithms.
        </div>
      </div>
    ),
    size
  );
}