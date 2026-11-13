'use client';

import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { alpha, palette } from '@/lib/tokens';
import {
  CAPTION_FONT_FAMILY,
  captionInset,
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
  const { variable, literal, fallback } = CAPTION_FONT_FAMILY[prefs.font];
  let resolved = '';
  try {
    resolved = window.getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  } catch {
    /* no document yet, or a sandboxed context — fall through to the literal */
  }
  return `${resolved || `"${literal}"`}, ${fallback}`;
}

function stylesheet(prefs: CaptionPrefs, px: number, inset: number): string {
  const stack = fontStack(prefs);
  const boxed = prefs.background === 'box';
  const background = boxed ? alpha(palette.void, 0.72) : 'transparent';
  // With no box, legibility has to come from somewhere: a tight Void shadow
  // instead of a scrim, which is what QuickTime does with "no background".
  const shadow = boxed
    ? 'none'
    : `0 1px 3px ${alpha(palette.void, 0.95)}, 0 0 8px ${alpha(palette.void, 0.8)}`;

  // The container is a full-stage flex column, so "where the captions sit" is
  // one pair of values: which edge the column packs against, and how much
  // padding that edge carries. Bottom is chrome-aware (the inset grows to clear
  // the control island); top is fixed.
  const atTop = prefs.position === 'top';
  const justify = atTop ? 'flex-start' : 'flex-end';
  const padding = atTop ? `${inset}px 6% 0` : `0 6% ${inset}px`;

  return `
/* ── Path A: Shaka's own renderer (.shaka-text-container) ───────────────────
   This is the live path: the player registers the stage as Shaka's video
   container, so UITextDisplayer paints cues as ordinary DOM inside this div.
   Shaka writes display/flexDirection/alignItems/justifyContent INLINE, hence
   !important — and it writes no positioning at all, which is exactly why the
   placement below is ours to choose. */
.ah-player .shaka-text-container {
  position: absolute !important;
  inset: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: ${justify} !important;
  padding: ${padding} !important;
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

/* One cue == one div, whose line box is the span.shaka-text-wrapper Shaka
   builds inside it. The box treatment belongs there: applied to every nested
   span it would double the horizontal padding. */
.ah-player .shaka-text-container .shaka-text-wrapper {
  background-color: ${background} !important;
  text-shadow: ${shadow} !important;
  padding: ${boxed ? '0.06em 0.34em' : '0'} !important;
  border-radius: 2px;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}

/* ── Path B: native cues (::cue) ────────────────────────────────────────────
   Only reached when Shaka is not driving the element (a plain video.src
   source). ::cue has no usable position lever, so these words keep the
   browser's own placement; the size, face and box still follow the viewer. */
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
 * Geometry is recomputed from the video element's rendered height, so entering
 * fullscreen or opening the chapters column genuinely resizes and re-seats the
 * words instead of leaving them at a viewport-derived size. `islandHeight` is
 * the measured control island (0 while it is off screen), which is what makes
 * the bottom position follow the chrome rather than the frame.
 */
export function useCaptionStyle(
  videoRef: RefObject<HTMLVideoElement | null>,
  prefs: CaptionPrefs,
  islandHeight: number,
  noticeVisible: boolean,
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
    const inset = captionInset(videoHeight, prefs, islandHeight, noticeVisible);
    let tag = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!tag) {
      tag = document.createElement('style');
      tag.id = STYLE_ID;
      document.head.appendChild(tag);
    }
    tag.textContent = stylesheet(prefs, px, inset);
  }, [videoHeight, prefs, islandHeight, noticeVisible]);
}
