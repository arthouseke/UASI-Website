import { ImageResponse } from 'next/og';
import { getFilmMetaById } from '@/lib/films-server';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpengraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const film = await getFilmMetaById(parseInt(slug, 10));
  const title = film?.title ?? '';
  const year = film?.year ?? '';
  const genres = film?.genres.slice(0, 3).join(' · ') ?? '';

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
          <div style={{ display: 'flex', fontSize: 22, color: 'rgba(237,230,214,0.55)', letterSpacing: '0.14em', marginBottom: 20 }}>
            {[year, genres].filter(Boolean).join('  ·  ')}
          </div>
          <div style={{ display: 'flex', fontSize: 64, fontWeight: 800, lineHeight: 1.05 }}>
            {title}
          </div>
        </div>
        <div style={{ display: 'flex', fontSize: 20, color: 'rgba(237,230,214,0.4)', letterSpacing: '0.1em' }}>
          Curated independent cinema
        </div>
      </div>
    ),
    size
  );
}