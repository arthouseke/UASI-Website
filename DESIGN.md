---
name: Arthouse
description: Curated analogue cinema — Swiss structure, brutalist imagery, gallery-grade film delivery.
colors:
  void: "#050505"
  newsprint: "#EDE6D6"
  riso: "#E8362F"
  protest: "#2D5FE8"
  matatu: "#F2A93B"
  smoke: "#9BA0AC"
typography:
  display:
    fontFamily: "var(--font-syne), ui-sans-serif, system-ui, sans-serif"
    fontWeight: 800
    letterSpacing: "-0.02em"
    textTransform: "uppercase"
  body:
    fontFamily: "var(--font-hanken), ui-sans-serif, system-ui, sans-serif"
    fontWeight: 400
  mono:
    fontFamily: "var(--font-plex-mono), ui-monospace, SFMono-Regular, Menlo, monospace"
    fontWeight: 400
  tag:
    fontFamily: "var(--font-big-shoulders), ui-sans-serif, system-ui, sans-serif"
    fontWeight: 600
rounded:
  sharp: "2px"
  pill: "999px"
spacing:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.riso}"
    textColor: "{colors.void}"
    rounded: "{rounded.sharp}"
    padding: "10px 24px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.smoke}"
    rounded: "{rounded.sharp}"
    padding: "10px 24px"
  button-gold:
    backgroundColor: "{colors.matatu}"
    textColor: "{colors.void}"
    rounded: "{rounded.sharp}"
    padding: "8px 16px"
  tag-chip:
    backgroundColor: "rgba(255,255,255,0.04)"
    textColor: "rgba(237,230,214,0.6)"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
  input:
    backgroundColor: "rgba(255,255,255,0.04)"
    textColor: "{colors.newsprint}"
    rounded: "{rounded.sharp}"
    padding: "8px 12px"
---

# Design System: Arthouse

## Overview

**Creative North Star: "The Gatekeeper's Projection Booth"**

Arthouse is curated analogue cinema: the union of Swiss editorial structure and
brutalist filmmaker-authored imagery, presented at projection-room gravity. Every
screen behaves like a curated film program rather than a software dashboard —
large headlines, generous deliberate whitespace, and imagery given room to
breathe over chrome, toolbars, and data-walled grids. The point of view is
editorial and quiet: the interface curates, it never shouts like a streaming
competitor, and it never borrows another product's visual language.

The system is *structure-dominant*. Typography leads (Syne display, editorial and
tight-tracked); color is rationed like a print budget (a single gold moment per
screen, red for action, blue purely as apparatus). Motion is filmic — static by
default, ~300–500ms interaction bursts, with exactly one approved auto-animated
surface (the returning-member hero). No rack-focus (blur-to-sharp) reveals and
no Blue corner ("AF") brackets anywhere — see Motion and Shapes below.

**Key Characteristics:**
- Swiss International grid and alignment; nothing decorated for decoration's sake.
- Brutalist, authored imagery and posters; clean, structured UI chrome.
- Typography is the primary design element; hierarchy via size and weight.
- Whitespace is intentional, not leftover. Never fill space by default.
- Accessibility is a hard, non-negotiable requirement.
- Motion follows camera mechanics, not software conventions.

## Colors

A near-monochrome void palette carrying a few ceremonial, role-locked accents.
Neutrals do the weight of the work; Riso Red, Protest Blue, and Matatu Gold are
each spent sparingly and never share the same element.

### Primary
- **Riso Red** (#E8362F): The one true accent — wordmark, primary actions,
  featured content, badges. Never a background tint; never paired with Matatu
  Gold in the same element.

### Secondary
- **Protest Blue** (#2D5FE8): The apparatus. Focus outlines, selection,
  corner-bracket confirms, and every status indicator. Never used for headings
  or labels. It is the system's confirmation voice and nothing else.

### Tertiary
- **Matatu Gold** (#F2A93B): The ceremonial accent. One use per screen maximum —
  an award, a premiere, a featured seal. Always full saturation; reduce frequency
  when restraint is needed, never desaturate.

### Neutral
- **Void** (#050505): The base surface. All backgrounds, shells, persistent
  chrome. The darkroom the films are projected in.
- **Newsprint** (#EDE6D6): The reading surface. Primary text and articles. Never
  replace it with pure white.
- **Smoke** (#9BA0AC): Borders and secondary text on Void. Roughly 8:1 contrast.
  Never substitute a gray that drops below the a11y minimum.

### Named Rules
- **The Rarity Rule.** The primary accent is rationed. If a color is needed
  outside its role, fix the problem with size, weight, or spacing — not with a
  second use of that accent.
- **The Gold-Once Rule.** Matatu Gold is spendable exactly once per screen. A
  second gold element is a design bug.

## Typography

**Display Font:** Syne (ui-sans-serif fallback)
**Body Font:** Hanken Grotesk (ui-sans-serif fallback)
**Label/Mono Font:** IBM Plex Mono (ui-monospace fallback) — data and status only.
**Tag/Credit Font:** Big Shoulders Display, 600 weight, max 14px — tags, credits.

**Character:** The pairing is editorial conviction: Syne's tight-tracked uppercase
## Layout

12-column grid with large margins, consistent gutters, and strong left-alignment.
The structure holds by default; layout is broken on deliberate overlap (type or
image overlapping) only by intent, never by accident of dimensions. Poster cards
keep a 2:3 portrait crop; sections separate with generous negative space — the
grid never fills space by default. A spacing rhythm at 8, 12, 16, 24 and 40px is
the common denominator for paddings and gaps across cards and screens.

The header behaves differently on the Home route (transparent at scroll-top so
the hero bleeds under the wordmark and nav, then a solid Void header with an 8px
blur and Smoke hairline materializes on scroll) versus every other route (solid
Void always). The nav itself is the same text-led row in both states.

## Elevation & Depth

Arthouse is **flat by default** — no ambient shadows announce resting surfaces.
Depth is driven by the film, not the chrome: cards are a flat 1px-bordered panel
that either sit quietly or lift only in reaction to interaction. Elevation is an
*interactive state*, not a persistent attribute.

On hover/touch/focus a card may gain a tighter 1.5px border or a soft black lift
shadow, and the poster may scale or nudge up ~4px. That lift is a confirmation
cue, not ambient decoration. **No Blue "AF" corner brackets are ever drawn on
cards** — Protest Blue stays apparatus (focus ring, selection, status, active
nav), never a card-corner frame, and no card content is dimmed or blurred at
rest to sharpen on hover.

### Named Rules
**The Flat-By-Default Rule.** No panel casts a shadow at rest. Elevation exists
only as an interactive confirmation of selection or touchability.

## Shapes

Form language is **brutalist-subtle**: no app-icon manicured rounding. The
system prefers hard, right-angle corners. Where rounding appears it is a
restrained 2px (inputs, cards, ghost buttons) or 999px pill "chip" tags. Surfaces
repeatedly use 1px hairlines on Void. Selection and interactivity are confirmed
by the global `:focus-visible` outline and border-lighten — never by drawing
2px crosshair corner brackets on a card (the `ah-bracket-card` signature is
banned; it is not to be reintroduced).

### Named Rules
**The No-Soft-Foundry Rule.** Curved corners are exceptional and subtle. Card-like
surfaces start at 2px; pills are for tags only.

## Components

### Buttons
- **Shape:** sharply square, 2px radius.
- **Primary:** Riso fill, Void text, uppercase Hanken 10–11px with wide tracking,
  padding 10px 24px; reduced-intensity motion response on interaction.
- **Hover / Focus:** primary gains a Red glow (`0 0 20px rgba(232,54,47,0.35)`),
  secondary shifts its Smoke border to Blue; every state has a matching
  `:focus-visible` (2px Protest outline, 2–3px offset).
- **Secondary / Ghost:** outline only — 1px Smoke border, Smoke text, never filled.

### Chips
- **Style:** 999px pill, translucent light-on-Void background, uppercase mono
  text with wide tracking.
- **State:** selected flips to a subtle Protest-Blue tint or border.

### Cards / Containers
- **Corner Style:** 2px radius.
- **Background:** translucent white on Void (rgba(255,255,255,0.02–0.04)).
- **Border:** 1px solid rgba(255,255,255,0.06).
- **Shadow Strategy:** none at rest (see Elevation); on interaction a 1.5px Blue
  border + soft black shadow.
- **Internal Padding:** 12–16px; large stat panels 24px.

### Inputs / Fields
- **Style:** translucent fill (rgba(255,255,255,0.04)), 1px light border
  (rgba(255,255,255,0.06–0.09)), 2px radius, 8px 12px padding, Hanken 12–13px,
  Newsprint text on Void.
- **Focus:** 2px Protest outline with 2–3px offset — the single system focus
  state, used on every focusable element.

### Navigation
- **Style:** minimal, persistent, text-led, no oversized icons. Desktop nav is
  plain text: Home · Discover · Search · Watchlist · The First Draft. Active item
  carries a thin Protest-Blue underline (no other idle animation or highlight).

### Poster / Film Card (signature)
- **Corner Style:** 2px (or sharp).
- **Crop:** 2:3 portrait, `overflow: hidden`; default border 1px faint; on
  hover/focus a 1.5px Protest border + soft black shadow, image nudges up 4px.
- **Behavior:** whole card is a `role="link"` keyboard-focusable tile; corner
  brackets cue on hover ≡ `:focus-visible` ≡ touch. Continue-watching adds a thin
  Blue progress bar along the card base.

## Do's and Don'ts

### Do:
- **Do** use the 2px Protest focus outline on everything interactive — hover
  must equal `:focus-visible` equal touch.
- **Do** keep surfaces Void with Newsprint text, and leave generous whitespace.
- **Do** let the single gold moment carry a screen.
- **Do** make screens feel like a curated program — imagery-led, deliberate pace.

### Don't:
- **Don't** use pure white, heavy shadows at rest, or SaaS-tool dashboard
  patterns.
- **Don't** pair Riso with Matatu in the same element, or use red/green as status.
- **Don't** loop idle animations; the only approved auto-motion is the dashboard
  hero (honors prefers-reduced-motion). Everything else is static and bursty.
- **Don't** aim for "premium streaming" polish — it must read as a curated
  gallery, not a commodity product.
headline reads as poster typography; Hanken's quiet body does the reading; Plex
Mono and Big Shoulders are the apparatus voice — timestamps, status, frame data,
micro-labels you glance at, never read as prose.

### Hierarchy
- **Display** (Syne, 700–800, up to ~56px, uppercase, tight tracking): headlines,
  hero, section and collection titles. Never body copy.
- **Headline/Title** (Syne, 700–800, ~22–24px): section headings in rail/sidebar
  and the film-editing wizard.
- **Body** (Hanken Grotesk, 400–500): descriptions, metadata, navigation, form
  labels and buttons. 600 only for inline emphasis.
- **Label/Data** (IBM Plex Mono, 400–500, 9–10px, uppercase, wide tracking):
  timestamps, earnings, frame data, status.
- **Tag/Credit** (Big Shoulders, 600, max 14px): credit labels, taxonomy tags.

### Named Rules
**The Syne-Never-Body Rule.** Syne is a display face. If a string is body copy,
it is Hanken. There is no middle ground.