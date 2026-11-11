/**
 * Object-key resolution for film media.
 *
 * `films.video_url` / `dash_url` / `movie_file_url` hold **full public r2.dev
 * URLs** for every film packaged before the bucket went private. New rows hold
 * bare object keys. One resolver accepts both shapes, which is what makes the
 * migration reversible: if a delivery change goes wrong, the old URLs are still
 * readable from the same column.
 */

export interface MediaRef {
  /** cmaf/<filmId>/<jobId>/… — null when the value is not a packaged ladder. */
  filmId: number | null;
  jobId: string | null;
  /** Object key, always without a leading slash or query string. */
  key: string;
}

/**
 * `https://pub-x.r2.dev/cmaf/636/49/master.m3u8` → cmaf/636/49/master.m3u8
 * `cmaf/636/49/master.m3u8`                     → same
 * `sources/636/source.mkv`                      → key only, no film/job pair
 */
export function parseMediaRef(value: string | null | undefined): MediaRef | null {
  if (!value) return null;

  let path = value.trim();
  if (!path) return null;

  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return null;
    }
  }

  path = path.replace(/^\/+/, '').split('?')[0].split('#')[0];
  if (!path) return null;

  const ladder = /^cmaf\/(\d+)\/([^/]+)\/(.+)$/.exec(path);
  if (ladder) {
    return { filmId: Number(ladder[1]), jobId: ladder[2], key: path };
  }

  return { filmId: null, jobId: null, key: path };
}

/** True for a packaged playlist (the only thing that can seed playback). */
export function isManifestKey(key: string): boolean {
  return /\.(m3u8|mpd)$/i.test(key);
}

/** The ladder a film's playback actually points at, if any. */
export function resolveLadder(value: string | null | undefined): MediaRef | null {
  const ref = parseMediaRef(value);
  if (!ref || ref.filmId === null || !ref.jobId) return null;
  if (!isManifestKey(ref.key)) return null;
  return ref;
}
