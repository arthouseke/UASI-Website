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
export const radius = { sharp: 2, pill: 999 } as const;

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
  /** Placeholder + faint helper text. */
  placeholder: "rgba(237,230,214,0.35)",
  /** Helper text. */
  helper: "rgba(237,230,214,0.45)",
  /** Error voice (kept as the system's error ramp). */
  danger: "#E05555",
  dangerBg: "rgba(224,85,85,0.08)",
  dangerBorder: "rgba(224,85,85,0.2)",
  /** Track / rail fills. */
  track: "rgba(255,255,255,0.1)",
  /** On-state fill (switches, sliders, progress). */
  on: palette.riso,
  /** Control chrome. */
  chrome: "rgba(255,255,255,0.1)",
} as const;