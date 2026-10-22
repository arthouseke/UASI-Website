'use client';

import HeroSlidesEditor from './HeroSlidesEditor';
import HomepageRowsEditor from './HomepageRowsEditor';
import type { FilmLite } from './adminEditors';

export default function HomepageEditor({ films }: { films: FilmLite[] }) {
  return (
    <div>
      <HeroSlidesEditor films={films} />
      <div style={{ margin: '40px 0 24px', borderTop: '1px solid rgba(255,255,255,0.06)' }} />
      <HomepageRowsEditor films={films} />
    </div>
  );
}
