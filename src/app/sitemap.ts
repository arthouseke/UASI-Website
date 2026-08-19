import type { MetadataRoute } from 'next';
import { getPublishedFilmMeta } from '@/lib/films-server';
import { siteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const films = await getPublishedFilmMeta();

  const staticUrls: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/search`, changeFrequency: 'weekly', priority: 0.6 },
  ];

  const filmUrls: MetadataRoute.Sitemap = films.map((f) => ({
    url: `${base}/film/${f.id}`,
    lastModified: f.updatedAt ? new Date(f.updatedAt) : undefined,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  return [...staticUrls, ...filmUrls];
}