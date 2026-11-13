import type { Metadata } from "next";
import {
  Syne,
  Hanken_Grotesk,
  IBM_Plex_Mono,
  Montserrat,
  JetBrains_Mono,
  Big_Shoulders } from "next/font/google";
import { siteUrl } from "@/lib/site";
import "./globals.css";
import { cn } from "@/lib/utils";

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

/**
 * Caption faces — viewer-owned, never used in chrome.
 *
 * The one documented departure from DESIGN.md's four-family table: the player
 * offers two caption faces for subtitles because the viewer is reading running
 * dialogue at whatever size and contrast the scene allows, and that is a
 * different job from the product's typography. One weight each, latin subset,
 * so the cost is two small self-hosted files.
 *
 * They are labelled "Font 1" / "Font 2" in the player — the viewer is choosing
 * a shape to read by, not a brand.
 */
const captionMontserrat = Montserrat({
  variable: "--font-caption-montserrat",
  subsets: ["latin"],
  weight: ["500"],
});

const captionJetbrains = JetBrains_Mono({
  variable: "--font-caption-jetbrains",
  subsets: ["latin"],
  weight: ["500"],
});

const bigShoulders = Big_Shoulders({
  variable: "--font-big-shoulders",
  subsets: ["latin"],
  weight: ["600"],
  // Two-part silence for Next 16's font warning:
  // 1) `fallback` (explicit) makes Turbopack's Rust font pipeline take the
  //    Manual path — it never looks up this family in its precomputed
  //    font-metrics map, so it can't warn "Failed to find font override
  //    values". Big Shoulders is absent from that map (only the Display/Text
  //    variants are), so an automatic fallback was never possible anyway.
  // 2) `adjustFontFallback: false` keeps the webpack/JS loader from attempting
  //    the same CLS-fallback computation.
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Arthouse — Curated Independent Film",
    template: "%s — Arthouse",
  },
  description:
    "A streaming platform for independent film — curated by people, not algorithms.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    siteName: "Arthouse",
    title: "Arthouse — Curated Independent Film",
    description:
      "A streaming platform for independent film — curated by people, not algorithms.",
    url: "/",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Arthouse — Curated Independent Film",
    description:
      "A streaming platform for independent film — curated by people, not algorithms.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn("h-full", hanken.variable, syne.variable, plexMono.variable, bigShoulders.variable, captionMontserrat.variable, captionJetbrains.variable, "font-sans", "dark")}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
