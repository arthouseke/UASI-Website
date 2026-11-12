'use client';

import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { alpha, palette } from '@/lib/tokens';
import {
  CAPTION_FONT_FAMILY,
  captionPx,
  type CaptionPrefs,
} from '@/lib/captionPrefs';

const STYLE_ID = 'ah-caption-style';

/**
 * Resolve a `next/font` custom property to its actual family list.
 *
 * `next/font` self-hosts under a generated family name and exposes it through a
 * CSS custom property, so a literal `"Montserrat"` would match nothing we ship.
 * Reading the value once and substituting it means the injected rules contain no
 * `var()` at all — which matters because `::cue` is the one selector where custom
 * property support is not worth betting a viewer-facing control on.
 */
function fontStack(prefs: CaptionPrefs): string {
  const { variable, literal } = CAPTION_FONT_FAMILY[prefs.font];
  let resolved = '';
  try {
    resolved = window.getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  } catch {
    /* no document yet, or a sandboxed context — fall through to the literal */
  }
  return `${resolved || `"${literal}"`}, ui-sans-serif, system-ui, sans-serif`;
}

function stylesheet(prefs: CaptionPrefs, px: number): string {
  const stack = fontStack(prefs);
  const boxed = prefs.background === 'box';
  const background = boxed ? alpha(palette.void, 0.72) : 'transparent';
  // With no box, legibility has to come from somewhere: a tight Void shadow
  // instead of a scrim, which is what QuickTime does with "no background".
  const shadow = boxed
    ? 'none'
    : `0 1px 3px ${alpha(palette.void, 0.95)}, 0 0 8px ${alpha(palette.void, 0.8)}`;

  return `
/* ── Path A: native cues (::cue) ────────────────────────────────────────────
   This is the live path for every caption this product currently ships.
   Shaka's default text displayer is NativeTextDisplayer unless a video
   container is registered, so both the packaged in-band HLS subtitles and the
   wizard's sidecar VTTs become real VTTCue objects and the browser paints them.
   ::cue is then the only lever there is. */
video::cue {
  /* The font shorthand is the declaration WebVTT actually specifies for cues
     (colour, background, font, line-height, shadow); the longhands below are
     what Blink honours. Both carry the same values so neither path can miss. */
  font: 500 ${px}px/1.35 ${stack};
  font-family: ${stack};
  font-size: ${px}px;
  font-weight: 500;
  line-height: 1.35;
  color: ${palette.newsprint};
  background-color: ${background};
  text-shadow: ${shadow};
}

/* ── Path B: Shaka's own renderer (.shaka-text-container) ───────────────────
   Only used when a video container is registered and Shaka switches to
   UITextDisplayer. Covered here so the control cannot silently stop working if
   that ever changes — and !important because that renderer writes colour,
   background and size as inline styles on each cue element, which no plain rule
   can beat. The font size it would otherwise use is a fraction of the viewport
   (its region maths multiply by 5.33), not of the picture. */
.ah-player .shaka-text-container {
  font-family: ${stack};
  line-height: 1.35;
  pointer-events: none;
}

.ah-player .shaka-text-container div,
.ah-player .shaka-text-container span {
  font-family: ${stack} !important;
  font-size: ${px}px !important;
  font-weight: 500 !important;
  line-height: 1.35 !important;
  color: ${palette.newsprint} !important;
}

.ah-player .shaka-text-container span {
  background-color: ${background} !important;
  text-shadow: ${shadow} !important;
  padding: ${boxed ? '0.06em 0.34em' : '0'} !important;
  border-radius: 2px;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
`;
}

/**
 * Apply caption preferences to both caption renderers.
 *
 * One `<style>` element in the document head carries every value, so the two
 * paths can never drift apart. It is left mounted on unmount: it is global CSS,
 * harmless without a caption, and removing it would blank the rules for any
 * other player on the page.
 *
 * The size is recomputed from the video element's rendered height, so entering
 * fullscreen or opening the chapters column genuinely resizes the words instead
 * of leaving them at a viewport-derived size.
 */
export function useCaptionStyle(
  videoRef: RefObject<HTMLVideoElement | null>,
  prefs: CaptionPrefs,
): void {
  const [videoHeight, setVideoHeight] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const read = () => setVideoHeight(video.clientHeight || 0);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(read);
    observer.observe(video);
    return () => observer.disconnect();
  }, [videoRef]);

  useEffect(() => {
    const px = captionPx(videoHeight, prefs.size);
    let tag = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!tag) {
      tag = document.createElement('style');
      tag.id = STYLE_ID;
      document.head.appendChild(tag);
    }
    tag.textContent = stylesheet(prefs, px);
  }, [videoHeight, prefs]);
}
