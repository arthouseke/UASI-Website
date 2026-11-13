/**
 * Viewer caption preferences — the QuickTime-style control set: size,
 * background, position, font.
 *
 * Why this is not just a stylesheet tweak: the product can render captions
 * through **two** paths that share nothing.
 *
 * 1. **Shaka's `UITextDisplayer` (the live one).** The player registers the
 *    stage element as Shaka's video container (`player.setVideoContainer`), so
 *    both the packaged in-band HLS subtitles and our sidecar VTTs are painted as
 *    ordinary DOM inside `div.shaka-text-container`. That is what makes a
 *    position control possible at all: the browser's native cue box can't be
 *    moved reliably, a flex container can.
 * 2. **Native `video::cue`.** Still the fallback when Shaka isn't driving the
 *    element (a plain `video.src` source), where `::cue` is the only lever.
 *
 * Both adapters read the values here, so the menu, the injected stylesheet and
 * the player cannot disagree about what "Large" means.
 */

export type CaptionSize = 'small' | 'medium' | 'large';
export type CaptionBackground = 'box' | 'none';
export type CaptionFont = 'montserrat' | 'jetbrains';
/**
 * `bottom` is the chrome-aware one: the words lift above the control island
 * whenever it is on screen. `top` is the fixed alternative for viewers who want
 * the picture's action left clear.
 */
export type CaptionPosition = 'bottom' | 'top';

export interface CaptionPrefs {
  size: CaptionSize;
  /** `box` = a Void scrim behind the words, `none` = bare text with a shadow. */
  background: CaptionBackground;
  position: CaptionPosition;
  font: CaptionFont;
}

export const CAPTION_PREFS_KEY = 'ah_cues';

/** A box is the honest default: captions land on white skies as often as night. */
export const DEFAULT_CAPTION_PREFS: CaptionPrefs = {
  size: 'medium',
  background: 'box',
  position: 'bottom',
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

export const CAPTION_POSITION_LABEL: Record<CaptionPosition, string> = {
  bottom: 'Bottom',
  top: 'Top',
};

export const CAPTION_POSITION_OPTIONS: CaptionPosition[] = ['bottom', 'top'];

/**
 * The two faces are "Font 1" / "Font 2" in the UI. A viewer is picking a shape
 * to read by, and a typeface credit in a control is a brand reference they did
 * not ask for.
 */
export const CAPTION_FONT_LABEL: Record<CaptionFont, string> = {
  montserrat: 'Font 1',
  jetbrains: 'Font 2',
};

/**
 * Font families, by the CSS custom property `next/font` exposes, the literal
 * family as a fallback, and the generic stack behind it.
 *
 * The custom property is resolved to its *value* before it is written into the
 * injected stylesheet (see `useCaptionStyle`): `next/font` self-hosts under a
 * generated family name, and `var()` inside `::cue` is not something to bet a
 * viewer-facing control on.
 */
export const CAPTION_FONT_FAMILY: Record<CaptionFont, { variable: string; literal: string; fallback: string }> = {
  montserrat: {
    variable: '--font-caption-montserrat',
    literal: 'Montserrat',
    fallback: 'ui-sans-serif, system-ui, sans-serif',
  },
  jetbrains: {
    variable: '--font-caption-jetbrains',
    literal: 'JetBrains Mono',
    fallback: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  },
};

export const CAPTION_FONT_OPTIONS: CaptionFont[] = ['montserrat', 'jetbrains'];

/**
 * Vertical geometry, all as fractions of the **picture** height.
 *
 * `bottom` is chrome-aware: at rest the words sit a few percent up from the
 * bottom edge (the native cue box is lower than that, which is exactly the
 * complaint this fixes), and they lift clear of the control island whenever it
 * is on screen. `top` parks them at the head of the picture instead.
 */
export const CAPTION_BOTTOM_INSET_SCALE = 0.04;
export const CAPTION_TOP_INSET_SCALE = 0.03;
export const CAPTION_INSET_MIN = 10;
export const CAPTION_INSET_MAX = 48;
/** Clearance between the island's top edge and the last line of words. */
export const CAPTION_ISLAND_GAP = 10;
/** A top-centred status notice sits in the same band; clear it when it is up. */
export const CAPTION_NOTICE_CLEARANCE = 44;

/** One line for the Settings row: `Medium · Box · Font 1 · Bottom`. */
export function captionSummary(prefs: CaptionPrefs): string {
  return [
    CAPTION_SIZE_LABEL[prefs.size],
    CAPTION_BACKGROUND_LABEL[prefs.background],
    CAPTION_FONT_LABEL[prefs.font],
    CAPTION_POSITION_LABEL[prefs.position],
  ].join(' · ');
}

/** Rendered px for a picture of `videoHeight`, clamped to the readable range. */
export function captionPx(videoHeight: number, size: CaptionSize): number {
  // Before the first measurement, assume a modest stage rather than 0.
  const base = videoHeight > 0 ? videoHeight : 540;
  const raw = base * CAPTION_SIZE_SCALE[size];
  return Math.round(Math.min(CAPTION_PX_MAX, Math.max(CAPTION_PX_MIN, raw)));
}

/**
 * The picture inside the video element's box.
 *
 * The element is `object-fit: contain`, so its client height is the *box*, not
 * the frame: a 2.39:1 film in a 16:9 stage has black matte above and below. Both
 * the caption size and the caption inset are meant to be measured against the
 * picture, so a letterboxed film does not push the words down into the matte —
 * which is the original "too low" complaint wearing a different hat.
 *
 * Before metadata (`videoWidth` unknown) this is the identity, so the first
 * frame behaves exactly as it did.
 */
export function pictureBox(
  elementWidth: number,
  elementHeight: number,
  videoWidth: number,
  videoHeight: number,
): { width: number; height: number; matte: number } {
  const w = Math.max(0, elementWidth);
  const h = Math.max(0, elementHeight);
  if (!videoWidth || !videoHeight || !w || !h) return { width: w, height: h, matte: 0 };
  const aspect = videoWidth / videoHeight;
  const width = Math.min(w, h * aspect);
  const height = width / aspect;
  return { width, height, matte: Math.max(0, (h - height) / 2) };
}

/**
 * The gap between the edge the words sit on and the words themselves, in px.
 *
 * `islandHeight` is 0 when the control island is off screen (in fullscreen it
 * auto-hides, inline it is permanent), which is the whole point: the captions
 * follow the chrome instead of being told to sit above something that isn't
 * there.
 */
export function captionInset(
  videoHeight: number,
  prefs: CaptionPrefs,
  islandHeight: number,
  noticeVisible: boolean,
): number {
  const base = videoHeight > 0 ? videoHeight : 540;
  if (prefs.position === 'top') {
    const top = clampInset(base * CAPTION_TOP_INSET_SCALE);
    return noticeVisible ? top + CAPTION_NOTICE_CLEARANCE : top;
  }
  if (islandHeight > 0) return Math.round(islandHeight + CAPTION_ISLAND_GAP);
  return clampInset(base * CAPTION_BOTTOM_INSET_SCALE);
}

function clampInset(value: number): number {
  return Math.round(Math.min(CAPTION_INSET_MAX, Math.max(CAPTION_INSET_MIN, value)));
}

function isSize(value: unknown): value is CaptionSize {
  return value === 'small' || value === 'medium' || value === 'large';
}

function isBackground(value: unknown): value is CaptionBackground {
  return value === 'box' || value === 'none';
}

function isPosition(value: unknown): value is CaptionPosition {
  return value === 'bottom' || value === 'top';
}

/**
 * `roboto` was the second face before JetBrains Mono replaced it. A viewer who
 * picked it keeps a second face rather than silently snapping back to Font 1.
 */
function readFont(value: unknown): CaptionFont {
  if (value === 'montserrat' || value === 'jetbrains') return value;
  if (value === 'roboto') return 'jetbrains';
  return DEFAULT_CAPTION_PREFS.font;
}

/**
 * Read the stored prefs. Every field is validated independently, so a stale or
 * hand-edited value degrades that one field to its default instead of throwing
 * the viewer's other choices away.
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
    position: isPosition(stored.position) ? stored.position : DEFAULT_CAPTION_PREFS.position,
    font: readFont(stored.font),
  };
}

export function saveCaptionPrefs(prefs: CaptionPrefs): void {
  try {
    window.localStorage.setItem(CAPTION_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* private mode / quota — the current session still honours the choice */
  }
}
