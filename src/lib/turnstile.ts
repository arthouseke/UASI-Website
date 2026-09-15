// Cloudflare Turnstile is host-bound — Cloudflare only verifies the widget for
// the configured hostnames, so on localhost/LAN it errors. Default: only enable
// in production. To keep the widget on during local dev against a
// localhost-compatible (or test-mode) site key, set NEXT_PUBLIC_TURNSTILE_ENABLED=1.
export const TURNSTILE_SITE_KEY =
  process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_TURNSTILE_ENABLED === '1'
    ? (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '')
    : '';