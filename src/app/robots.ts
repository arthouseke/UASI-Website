import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/auth',
        '/login',
        '/signup',
        '/dashboard',
        '/watch',
        '/watchlist',
        '/profile',
        '/admin',
        '/studio',
        '/become-a-creator',
        '/first-draft',
      ],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}