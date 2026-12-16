/**
 * Arthouse design tokens — the runtime translation of docs/DESIGN.md.
 *
 * The committed system (docs/DESIGN.md, src/app/globals.css :root) has named
 * colors + voices; the components were displically inline-styling raw hexes.
 * This module is the single source of truth for code: consume it (and the
 * `alpha()` helper) instead of hard-coding hex / rgba literals.
 *
 * Palette + roles (never re-reasoned per element):
 *   void      #050505  base surface / shell
 *   newsprint #EDE6D6  reading surface, primary text
 *   riso      #E8362F  the artist: wordmark, primary actions, featured
 *   protest   #2D5FE8  the apparatus: focus, selection, status, active nav
 *   matatu    #F2A93B  ceremonial — one use per screen, full saturation
 *   smoke     #9BA0AC  borders + secondary text on void (~8:1)
 */

export const palette = {
  void: "#050505",
  newsprint: "#EDE6D6",
  riso: "#E8362F",
  protest: "#2D5FE8",
  matatu: "#F2A93B",
  smoke: "#9BA0AC",
  /** Deep Riso shade — art gradients only (OG cards, trailer thumbs, hover-shade). */
  risoDeep: "#8A0021",
} as const;

/** Semantic surfaces + text, mapped to the palette. */
export const token = {
  /** Base surface / persistent chrome. */
  bg: palette.void,
  /** Raised card surface (the convergence-pass `#1a1a1a` token). */
  surface: "#1a1a1a",
  /** Reading surface — article / paper world. */
  paper: palette.newsprint,
  /** Primary text on void. */
  text: palette.newsprint,
  /** Secondary text on void (~8:1). */
  muted: palette.smoke,
  /** Primary/action — buttons, wordmark, featured. Never a bg tint. */
  accent: palette.riso,
  /** Focus, selection, status, active nav. Never labels/headings. */
  apparatus: palette.protest,
  /** Ceremonial, one use per screen. */
  gold: palette.matatu,
  /** Hairline border on raised cards. */
  hairline: "rgba(255,255,255,0.08)",
  /** Structural rule on void. */
  line: "rgba(155,160,172,0.18)",
  /** Fixed site header fill once scrolled (Void at 90%). */
  headerBg: "rgba(5,5,5,0.9)",
} as const;

/** Convert a hex token to rgba at opacity `o` (0..1). Kills rgba() sprawl. */
export function alpha(hex: string, o: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${o})`;
}

/** Type faces — display-only Syne, body Hanken, utility Plex Mono, tag Big Shoulders. */
export const font = {
  display: "'Syne', sans-serif",
  body: "'Hanken Grotesk', sans-serif",
  mono: "'IBM Plex Mono', monospace",
  tag: "'Big Shoulders', sans-serif",
} as const;

export const space = { sm: 8, md: 12, lg: 16, xl: 24 } as const;

/**
 * Corner scale (DESIGN.md §9): deliberately soft, on the documented set.
 *   md    8px  default for cards, panels, controls, inputs, buttons
 *   lg   12px  large containers
 *   xl   16px  hero / full-width panels
 *   pill 999px tiny status tags only
 * Circles (people / status avatars) use '50%' — not a radius token.
 */
export const radius = { md: 8, lg: 12, xl: 16, pill: 999 } as const;

/**
 * Responsive breakpoints (mobile-first).
 *
 * These are the thresholds a CSS media query uses: 640, 768, 1024, 1280. Write
 * `min-width` queries against them in a scoped stylesheet rather than reading a
 * width during render (DESIGN.md § 9). `useBreakpoint()` is left for decisions
 * that change behaviour after mount, not layout.
 */
export const breakpoints = { sm: 640, md: 768, lg: 1024, xl: 1280 } as const;

export type Breakpoint = keyof typeof breakpoints;

/** Three-tier breakpoint classification from a window width. */
export function classifyBp(w: number): { isMobile: boolean; isTablet: boolean; isDesktop: boolean; bp: 'sm' | 'md' | 'lg' } {
  if (w < breakpoints.md) return { isMobile: true, isTablet: false, isDesktop: false, bp: 'sm' };
  if (w < breakpoints.lg) return { isMobile: false, isTablet: true, isDesktop: false, bp: 'md' };
  return { isMobile: false, isTablet: false, isDesktop: true, bp: 'lg' };
}

/**
 * Fluid CSS clamp helper — scales a value linearly between minBp and maxBp.
 * Returns a `clamp()` string for use in style objects.
 *
 *   fluid(16, 24, 768, 1024)  →  "clamp(16px, 16px + (24 - 16) * ((100vw - 768px) / (1024 - 768)), 24px)"
 */
export function fluid(
  minSize: number,
  maxSize: number,
  minBp = breakpoints.md,
  maxBp = breakpoints.lg,
): string {
  const slope = (maxSize - minSize) / (maxBp - minBp);
  const intercept = minSize - slope * minBp;
  return `clamp(${minSize}px, ${intercept.toFixed(2)}px + ${(slope * 100).toFixed(2)}vw, ${maxSize}px)`;
}

/**
 * Responsive value picker — choose a value per breakpoint.
 *
 *   r({ base: 24, md: 48, lg: 64 })  →  24 on mobile, 48 on tablet, 64 on desktop
 *   r({ base: '1fr', lg: 'repeat(3, 1fr)' })  →  grid column template
 */
export function r<T>(values: { base: T; md?: T; lg?: T; xl?: T }, bp: ReturnType<typeof classifyBp>): T {
  if (bp.isDesktop && values.lg !== undefined) return values.lg;
  if (bp.isTablet && values.md !== undefined) return values.md;
  return values.base;
}

/**
 * Column-count helper — returns the appropriate number of grid columns
 * for film card grids at the current viewport width.
 */
export function cardCols(w: number): number {
  if (w < 520) return 2;
  if (w < 768) return 3;
  if (w < 1024) return 4;
  if (w < 1280) return 5;
  return 6;
}

/**
 * Player chrome tokens — the cinematic playback surface.
 * These are the "premium" layer that sits above the video. No generic grays.
 */
export const player = {
  /** Island background (VLC-style floating bar). */
  island: "rgba(5,5,5,0.82)",
  /** Island hairline border. */
  border: "rgba(237,230,214,0.06)",
  /** Scrubber track (idle). */
  track: "rgba(237,230,214,0.12)",
  /** Buffered range on the scrubber. */
  buffered: "rgba(237,230,214,0.22)",
  /** Playhead — Riso Red, the player's primary signal. */
  playhead: palette.riso,
  /** Icon color at rest. */
  icon: "rgba(237,230,214,0.65)",
  /** Icon color on hover / active. */
  iconActive: palette.newsprint,
  /** Timestamp mono text (primary read-out). */
  time: palette.newsprint,
  /** Menu dropdown background. */
  menuBg: "rgba(5,5,5,0.96)",
  /** Menu border. */
  menuBorder: "rgba(237,230,214,0.07)",
  /** Menu active item. */
  menuActive: palette.newsprint,
  /** Menu inactive item. */
  menuInactive: palette.smoke,
  /** Menu row fill on hover / keyboard focus. */
  menuRow: "rgba(237,230,214,0.07)",
  /** Menu hairline divider (stronger than the panel border). */
  menuRule: "rgba(237,230,214,0.12)",
  /** Right-hand panel fill (details / chapters) — flat Void, no scrim. */
  panelBg: palette.void,
  /** Right-hand panel hairline edge. */
  panelEdge: "rgba(237,230,214,0.16)",
  /** Center play icon (clean white, no circle). */
  centerPlay: palette.newsprint,
} as const;

/**
 * Shared interactive-control tokens — the "auth island" field baseline.
 * One treatment for every input, textarea, select, slider, checkbox, etc.
 */
export const control = {
  /** Field fill on raised/void surfaces. */
  fieldBg: "rgba(155,160,172,0.06)",
  /** Field border at rest. */
  fieldBorder: "rgba(155,160,172,0.3)",
  /** Field border on focus (Protest Blue — the global focus color). */
  fieldBorderFocus: palette.protest,
  /** Placeholder — clears 4.5:1 on raised cards (No. 9). */
  placeholder: alpha(palette.newsprint, 0.62),
  /** Helper text — Smoke, never a sub-4.5:1 alpha. */
  helper: palette.smoke,
  /** Error voice (kept as the system's error ramp). */
  danger: "#E05555",
  dangerBg: "rgba(224,85,85,0.08)",
  dangerBorder: "rgba(224,85,85,0.2)",
  /** Track / rail fills. */
  track: "rgba(255,255,255,0.1)",
  /** On-state fill (switches, sliders, progress). */
  on: palette.riso,
  /** Text / marks on a filled (Riso / Gold) control — Void, never Newsprint. */
  onText: palette.void,
  /** Control chrome. */
  chrome: "rgba(255,255,255,0.1)",
} as const;