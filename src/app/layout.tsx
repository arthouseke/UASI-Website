import type { Metadata } from "next";
import {
  Syne,
  Hanken_Grotesk,
  IBM_Plex_Mono,
  Big_Shoulders,
} from "next/font/google";
import { siteUrl } from "@/lib/site";
import "./globals.css";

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

const bigShoulders = Big_Shoulders({
  variable: "--font-big-shoulders",
  subsets: ["latin"],
  weight: ["600"],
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
      className={`${hanken.variable} ${syne.variable} ${plexMono.variable} ${bigShoulders.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
