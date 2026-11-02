'use client';

import Link from 'next/link';
import { RowsEditor } from './HomepageRowsEditor';
import { token, font } from '@/lib/tokens';
import type { FilmLite } from './adminEditors';

export default function DiscoverEditor({ films }: { films: FilmLite[] }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 4, color: token.text }}>Discover</h2>
          <p style={{ margin: 0, fontSize: 13, color: token.muted, maxWidth: 620, lineHeight: 1.55 }}>
            The front door and the editorial rows on /browse, in order. The front door is one film you pick. System rows fill themselves
            from the catalogue — you control their eyebrow, copy and visibility. Two shapes are code-owned and not listed here: the
            &ldquo;In the company of…&rdquo; rail (built from the member&rsquo;s own history) and the ways-in lens (decade, movement,
            country, debut).
          </p>
        </div>
        <Link href="/browse" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', color: token.text, textDecoration: 'underline' }}>
          View /browse
        </Link>
      </div>
      <RowsEditor placement="discover" films={films} heading="Discover Rows" description="Ordered top to bottom on the Discover page." featured />
    </div>
  );
}
