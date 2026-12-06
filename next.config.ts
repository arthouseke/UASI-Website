import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// HTTPS-only hardening (HSTS + upgrade-insecure-requests) is for production,
// behind a real TLS reverse proxy. It must NOT be sent in dev, or a plain-HTTP
// LAN/local server gets force-upgraded to https and fails (ERR_SSL_PROTOCOL_ERROR).
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  {
    key: "Content-Security-Policy",
    value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" + (isProd ? "; upgrade-insecure-requests" : ""),
  },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.100.*'],
  // Pin the Turbopack workspace root to this directory. Without it, Turbopack
  // infers the root by walking up the tree looking for a lockfile and finds a
  // stray `C:\Users\Erick\package-lock.json`, so it warns that it "ignored
  // package-lock.json ... outside the current Git repository" and resolves
  // modules from the wrong root. process.cwd() is the app dir for every
  // package.json script (dev/build/start).
  turbopack: {
    root: process.cwd(),
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
