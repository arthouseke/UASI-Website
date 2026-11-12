/**
 * Viewer caption preferences — the QuickTime-style control set: size,
 * background, font.
 *
 * Why this is not just a stylesheet tweak: the product can render captions
 * through **two** paths that share nothing.
 *
 * 1. **Native (the live one).** Shaka's default text displayer is
 *    `NativeTextDisplayer` unless a video container is registered, so both the
 *    packaged in-band HLS subtitles (`#EXT-X-MEDIA:TYPE=SUBTITLES`) and the
 *    wizard's sidecar VTTs end up as real `VTTCue`s. The browser paints them
 *    and `video::cue` is the only lever.
 * 2. **Shaka's own `UITextDisplayer`**, which only takes over once a video
 *    container is registered. It draws `<div class="shaka-text-container">`
 *    beside the video with inline styles, where `video::cue` never applies.
 *
 * Both adapters read the values here, so the menu, the injected stylesheet and
 * the player cannot disagree about what "Large" means.
 */

export type CaptionSize = 'small' | 'medium' | 'large';
export type CaptionBackground = 'box' | 'none';
export type CaptionFont = 'montserrat' | 'roboto';

export interface CaptionPrefs {
  size: CaptionSize;
  /** `box` = a Void scrim behind the words, `none` = bare text with a shadow. */
  background: CaptionBackground;
  font: CaptionFont;
}

export const CAPTION_PREFS_KEY = 'ah_cues';

/** A box is the honest default: captions land on white skies as often as night. */
export const DEFAULT_CAPTION_PREFS: CaptionPrefs = {
  size: 'medium',
  background: 'box',
  font: 'montserrat',
};

/**
 * Caption size as a fraction of the **picture** height, not the viewport.
 *
 * This is the actual bug behind "captions are too huge". Blink sizes cues from
 * `5.33vh` — the viewport — so a 0.92em cue on a 900px-tall window still
 * rendered around 45px inside a much smaller picture. A fraction of the video's
 * own height is what QuickTime does: the words scale with the window.
 */
export const CAPTION_SIZE_SCALE: Record<CaptionSize, number> = {
  small: 0.026,
  medium: 0.034,
  large: 0.044,
};

/** Floor and ceiling keep a 240px inline player readable and a 4K fullscreen sane. */
export const CAPTION_PX_MIN = 13;
export const CAPTION_PX_MAX = 42;

export const CAPTION_SIZE_LABEL: Record<CaptionSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};

export const CAPTION_BACKGROUND_LABEL: Record<CaptionBackground, string> = {
  box: 'Box',
  none: 'None',
};

export const CAPTION_FONT_LABEL: Record<CaptionFont, string> = {
  montserrat: 'Montserrat',
  roboto: 'Roboto',
};

/**
 * Font families, by the CSS custom property `next/font` exposes and the literal
 * family as a fallback.
 *
 * The custom property is resolved to its *value* before it is written into the
 * injected stylesheet (see `useCaptionStyle`): `next/font` self-hosts under a
 * generated family name, and `var()` inside `::cue` is not something to bet a
 * viewer-facing control on.
 */
export const CAPTION_FONT_FAMILY: Record<CaptionFont, { variable: string; literal: string }> = {
  montserrat: { variable: '--font-caption-montserrat', literal: 'Montserrat' },
  roboto: { variable: '--font-caption-roboto', literal: 'Roboto' },
};

export const CAPTION_FONT_OPTIONS: CaptionFont[] = ['montserrat', 'roboto'];

/** One line for the Settings row: `Medium · Box · Montserrat`. */
export function captionSummary(prefs: CaptionPrefs): string {
  return `${CAPTION_SIZE_LABEL[prefs.size]} · ${CAPTION_BACKGROUND_LABEL[prefs.background]} · ${CAPTION_FONT_LABEL[prefs.font]}`;
}

/** Rendered px for a picture of `videoHeight`, clamped to the readable range. */
export function captionPx(videoHeight: number, size: CaptionSize): number {
  // Before the first measurement, assume a modest stage rather than 0.
  const base = videoHeight > 0 ? videoHeight : 540;
  const raw = base * CAPTION_SIZE_SCALE[size];
  return Math.round(Math.min(CAPTION_PX_MAX, Math.max(CAPTION_PX_MIN, raw)));
}

function isSize(value: unknown): value is CaptionSize {
  return value === 'small' || value === 'medium' || value === 'large';
}

function isBackground(value: unknown): value is CaptionBackground {
  return value === 'box' || value === 'none';
}

function isFont(value: unknown): value is CaptionFont {
  return value === 'montserrat' || value === 'roboto';
}

/**
 * Read the stored prefs. Every field is validated independently, so a stale or
 * hand-edited value degrades that one field to its default instead of throwing
 * the viewer's other two choices away.
 */
export function loadCaptionPrefs(): CaptionPrefs {
  if (typeof window === 'undefined') return DEFAULT_CAPTION_PREFS;
  let raw: unknown = null;
  try {
    const text = window.localStorage.getItem(CAPTION_PREFS_KEY);
    raw = text ? JSON.parse(text) : null;
  } catch {
    return DEFAULT_CAPTION_PREFS;
  }
  if (!raw || typeof raw !== 'object') return DEFAULT_CAPTION_PREFS;
  const stored = raw as Record<string, unknown>;
  return {
    size: isSize(stored.size) ? stored.size : DEFAULT_CAPTION_PREFS.size,
    background: isBackground(stored.background) ? stored.background : DEFAULT_CAPTION_PREFS.background,
    font: isFont(stored.font) ? stored.font : DEFAULT_CAPTION_PREFS.font,
  };
}

export function saveCaptionPrefs(prefs: CaptionPrefs): void {
  try {
    window.localStorage.setItem(CAPTION_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* private mode / quota — the current session still honours the choice */
  }
}
