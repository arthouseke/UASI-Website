import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Arthouse',
    short_name: 'Arthouse',
    description:
      'A streaming platform for independent film. Every film is chosen by a person.',
    start_url: '/',
    display: 'standalone',
    background_color: '#050505',
    theme_color: '#E8362F',
    icons: [
      { src: '/assets/icons/Icon White.png', sizes: 'any', type: 'image/png' },
      { src: '/assets/icons/Icon Black.png', sizes: 'any', type: 'image/png' },
      { src: '/assets/icons/Logo.png', sizes: 'any', type: 'image/png' },
      { src: '/assets/icons/WORDMARK.png', sizes: 'any', type: 'image/png' },
    ],
  };
}