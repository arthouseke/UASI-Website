import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFilmMetaById } from '@/lib/films-server';
import { getDeliverySpecs } from '@/lib/delivery';
import { toAbsolute } from '@/lib/site';
import FilmDetailClient from './client-page';

/** Serialize JSON-LD for safe embedding in a <script> tag — escapes the
 *  characters that would let user content break out of the tag. */
function safeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const film = await getFilmMetaById(parseInt(slug, 10));
  if (!film) return { title: 'Film Not Found' };

  const description =
    film.synopsis?.slice(0, 160) ||
    `Watch ${film.title} (${film.year}), directed by ${film.director}, on Arthouse.`;
  const image = toAbsolute(film.heroUrl || film.posterUrl || '');

  return {
    title: film.title,
    description,
    alternates: {
      canonical: `/film/${film.id}`,
    },
    openGraph: {
      type: 'video.movie',
      title: film.title,
      description,
      url: `/film/${film.id}`,
      images: [{ url: image, alt: film.title }],
      releaseDate: film.year,
      tags: film.genres,
    },
    twitter: {
      card: 'summary_large_image',
      title: film.title,
      description,
      images: [image],
    },
  };
}

export default async function FilmDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const film = await getFilmMetaById(parseInt(slug, 10));
  if (!film) notFound();

  // Real delivery facts (resolution ladder, audio layouts, subs, HDR) come from
  // the film's own master playlist. `films.resolution` / `films.audio` are
  // catalogue metadata the transcoder never writes, so they are only a fallback.
  const delivery = await getDeliverySpecs(film.videoUrl, film.id);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Movie',
    name: film.title,
    description: film.synopsis || undefined,
    genre: film.genres,
    image: toAbsolute(film.heroUrl || film.posterUrl || ''),
    datePublished: film.publishedAt || film.year,
    director: film.director ? { '@type': 'Person', name: film.director } : undefined,
    url: toAbsolute(`/film/${film.id}`),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <FilmDetailClient delivery={delivery} />
    </>
  );
}