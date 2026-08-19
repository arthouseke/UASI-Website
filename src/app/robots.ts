import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/auth',
        '/dashboard',
        '/watch',
        '/watchlist',
        '/profile',
        '/admin',
        '/creator',
        '/become-a-creator',
        '/first-draft',
      ],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}