import type { Metadata } from "next";
import { Inter, Syne } from "next/font/google";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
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
    <html lang="en" className={`${inter.variable} ${syne.variable} h-full`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
