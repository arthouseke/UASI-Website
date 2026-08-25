# Arthouse Design System

Platform: Arthouse — independent film distribution and streaming.
This document governs all UI decisions. If a choice conflicts with existing
habits or prior screens, this document wins.

## 1. Principles

- No dashboard/SaaS patterns. Large imagery, generous whitespace, deliberate
  pacing.
- Curated framing over infinite/algorithmic-feeling grids.
- Typography is a primary design element — large headlines, minimal
  decoration, hierarchy through size and weight.
- Don't fill space by default. Whitespace is intentional, not leftover.
- Accessibility is a hard requirement, not optional polish. See Section 8.
- Motion follows film/camera mechanics, not software or glitch conventions.
  See Section 6.

## 2. Style Reference

- Structural base: **Swiss International Style** — grid, alignment,
  hierarchy through position and size. No decoration for its own sake.
- Texture/imagery: **Brutalist** — raw, authored, unpolished where polish
  would dilute intent. Applies to imagery and poster art, not to UI chrome
  (cards, buttons, nav stay clean and structured).
- Do not imitate Netflix, Prime Video, or Disney+.
- Do not reference other platforms or brands (e.g. Criterion, A24) as a
  style target.

## 3. Color System

| Name | Hex | Role | Rules |
|---|---|---|---|
| Void | `#050505` | Base surface | Backgrounds, shells, persistent chrome |
| Newsprint | `#EDE6D6` | Reading surface | Primary text, articles. Never pure white |
| Riso Red | `#E8362F` | Primary / action | Wordmark, primary buttons, featured content, badges. Never a background tint. Never paired with Gold in the same element |
| Protest Blue | `#2D5FE8` | System / confirmation | Focus states, selection, status indicators (approved / live / paid). Never used for headings or labels. Every focus state in the product is this color |
| Matatu Gold | `#F2A93B` | Rare accent | One use per screen max (award, premiere, featured seal). Always full saturation — reduce frequency, not hue |
| Smoke | `#9BA0AC` | Borders / secondary text on Void | ~8:1 contrast on Void. Do not substitute a muted gray that falls below the Section 8 minimums |

Rule: if a color is needed somewhere outside its role, fix it with size,
weight, or spacing — not with a new use of that color.

## 4. Typography

| Role | Font | Weight | Usage | Restriction |
|---|---|---|---|---|
| Display | Syne | 700–800 | Headlines, hero, section titles, collection titles | Never body copy |
| Body | Hanken Grotesk | 400–500 | Descriptions, metadata, navigation, forms, buttons | 600 only for inline emphasis |
| Utility | IBM Plex Mono | 400–500 | Numbers, timestamps, status, earnings, frame data | Never decorative |
| Tag / Credit | Big Shoulders | 600 | Small labels, credits, tags | Max 14px, never a headline |

## 5. Grid

- 12-column grid, large margins, consistent spacing, strong alignment.
- Structure holds by default. Break it deliberately with type or image
  overlap only when intentional — never as an accident of layout.

## 6. Motion

- Default state is static. No looping or idle animation. All animation is
  interactive.
- Interaction bursts last roughly 300–500ms, then return to static.
- Motion budget: hero/primary elements (wordmark, featured reveals) get the
  full effect. Frequent small components (buttons in a list, cards in a
  grid) get a reduced-intensity version. Full-intensity motion at high
  frequency reads as noise, not emphasis.
- Reveal of hidden or held-back information: blur-to-sharp (rack focus).
  Do not use redaction bars or censorship-style visuals.
- **Approved exception — the dashboard hero carousel.** The returning-member
  hero may auto-cycle between up to four slides (the viewer's in-progress film
  first, then the admin-curated picks) as a deliberate cinematic signature:
  ~6.5s hold with a slow push-in (Ken Burns), then a rack-focus blur reveal on
  the incoming slide and a quick Void cut. This is the only surface permitted
  automatic motion. It must respect `prefers-reduced-motion` (static slides,
  no auto-advance) and must pause on hover or focus. Do not copy this carousel
  anywhere else; every other surface stays static by default.

## 7. Imagery

- Authored photography or illustration only. No stock imagery.
- Reference textures: riso print, protest posters, matatu graffiti/livery.
- No generic movie-poster-wall treatments.

## 8. Accessibility — hard requirements

- Text contrast minimum: 4.5:1 for body text, 3:1 for large text (≥24px,
  or ≥19px bold), measured against the actual background it sits on.
- Every hover-triggered UI state must have an identical keyboard-focus
  (`:focus-visible`) and touch equivalent. Hover-only interaction is not
  acceptable.
- If a palette color fails these thresholds in a given context, change its
  role or usage — do not lower the standard.

## 9. Components

**Cards**

- Flat. No heavy shadows. No app-icon-style rounded corners — subtle
  radius only if used at all.
- Default state may appear soft/desaturated; sharpens on hover, focus, or
  touch with Blue corner brackets confirming.
- Approved/featured items may carry the seal mark (Section 10) small, in
  one corner. Never across the full thumbnail.

**Buttons**

- Primary: Riso Red fill, no gradient. Reduced-intensity motion response
  on interaction (see Section 6 motion budget).
- Secondary: outline only, Smoke border shifting to Blue on hover/focus.
  Never filled.
- Status indicators: Protest Blue, IBM Plex Mono. Never green, never a
  red/green convention.

**Navigation**

- Minimal, persistent, text-led. No oversized icons. Desktop nav is plain
  text labels (no icons, no index numbers): Home · Discover · Search ·
  Watchlist · The First Draft.
- Active state: thin Blue underline. No other idle animation or highlight.
- Home (the returning-member dashboard) is the first item and the wordmark
  also links there.
- Header behavior: on the Home route the header is **transparent at scroll top**
  with no blur, so the dashboard hero bleeds under the wordmark and nav, then a
  solid Void header (blur 8px + Smoke hairline) materializes on scroll. Every
  other route renders the solid Void header at all times. No scroll motion
  animation; the background crossfades only.

## 10. Logo / Mark

- Wordmark: "ARTHOUSE" Syne, uppercase, tight tracking. No shadows,
  gradients, stretching, or condensing.
- Seal: irregular oval containing the wordmark, dashed inner ring, rotated
  off-axis. Marks approved/standards-met content only. Do not recolor
  outside Newsprint/Void. Do not use as a general decorative element.