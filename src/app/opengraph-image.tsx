import { ImageResponse } from 'next/og';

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
          background: 'linear-gradient(135deg, #050505 0%, #1a1a1a 55%, #2a0a12 100%)',
          color: '#EDE6D6',
          padding: 72,
        }}
      >
        <div style={{ display: 'flex', fontSize: 28, letterSpacing: '0.24em', color: '#E8362F', fontWeight: 700 }}>
          ARTHOUSE
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 20, color: 'rgba(237,230,214,0.5)', letterSpacing: '0.18em', marginBottom: 20 }}>
            CURATED INDEPENDENT CINEMA
          </div>
          <div style={{ display: 'flex', fontSize: 72, fontWeight: 800, lineHeight: 1.05 }}>
            Films that deserve
            <br />
            your full attention.
          </div>
        </div>
        <div style={{ display: 'flex', fontSize: 20, color: 'rgba(237,230,214,0.4)', letterSpacing: '0.1em' }}>
          Curated by people, not algorithms.
        </div>
      </div>
    ),
    size
  );
}