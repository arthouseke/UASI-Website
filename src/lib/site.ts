const FALLBACK = 'http://localhost:3000';

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || FALLBACK).replace(/\/+$/, '');
}

export function toAbsolute(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith('/') ? path : `/${path}`}`;
}
