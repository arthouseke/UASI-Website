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
  md: "8px"
  lg: "12px"
  xl: "16px"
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
    rounded: "{rounded.md}"
    padding: "10px 24px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.smoke}"
    rounded: "{rounded.md}"
    padding: "10px 24px"
  button-gold:
    backgroundColor: "{colors.matatu}"
    textColor: "{colors.void}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  tag-chip:
    backgroundColor: "rgba(155,160,172,0.10)"
    textColor: "rgba(237,230,214,0.6)"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
  input:
    backgroundColor: "rgba(155,160,172,0.06)"
    textColor: "{colors.newsprint}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
---

# Design System: Arthouse

> **Canonical source: `docs/DESIGN.md`.** This root file mirrors it for tooling
> (the impeccable skill reads `DESIGN.md` here). If the two ever disagree,
> `docs/DESIGN.md` wins — sync this file to it, never the other way around.

Platform: Arthouse — independent film distribution and streaming. This document
governs all UI decisions. If a choice conflicts with existing habits or prior
screens, this document wins.

## 1. Principles

- No dashboard/SaaS patterns. Large imagery, generous whitespace, deliberate
  pacing.
- Operational surfaces are the sanctioned exception: the **Admin console** and
  Studio analytics may use dashboard grammar (KPI cards, a chart, tables) — on
  the six-color palette, mono for figures, and the system's soft radius. The
  Subscriber/Creator product surfaces keep the large-image, no-consoles rule.
- Each admin owns an **admin profile** (identity, email, gate password, and a
  personal step-up access PIN) — every change audited with the admin as the
  actor, so per-admin attribution is real.
- Curated framing over infinite/algorithmic-feeling grids.
- Typography is a primary design element — large headlines, minimal decoration,
  hierarchy through size and weight.
- Don't fill space by default. Whitespace is intentional, not leftover.
- Accessibility is a hard requirement, not optional polish. See Section 8.
- Motion follows film/camera mechanics, not software or glitch conventions. See
  Section 6.

## 2. Style Reference

- Structural base: **Swiss International Style** — grid, alignment, hierarchy
  through position and size. No decoration for its own sake.
- Texture/imagery: **Brutalist** — raw, authored, unpolished where polish would
  dilute intent. Applies to imagery and poster art, not to UI chrome (cards,
  buttons, nav stay clean and structured).
- Do not imitate Netflix, Prime Video, or Disney+.
- Do not reference other platforms or brands (e.g. Criterion, A24) as a style
  target.

## 3. Color System

| Name | Hex | Role | Rules |
|---|---|---|---|
| Void | `#050505` | Base surface | Backgrounds, shells, persistent chrome |
| Newsprint | `#EDE6D6` | Reading surface | Primary text, articles. Never pure white |
| Riso Red | `#E8362F` | Primary / action | Wordmark, primary buttons, featured content, badges. Never a background tint. Never paired with Gold in the same element |
| Protest Blue | `#2D5FE8` | System / confirmation | Focus states, selection, status indicators (approved / live / paid). Never used for headings or labels. Every focus state in the product is this color |
| Matatu Gold | `#F2A93B` | Rare accent | One use per screen max (award, premiere, featured seal). Always full saturation — reduce frequency, not hue |
| Smoke | `#9BA0AC` | Borders / secondary text on Void | ~8:1 contrast on Void. Do not substitute a muted gray that falls below the Section 8 minimums |

- **One ambient exception.** The public landing hero's aurora backdrop (§6) may
  carry the aurora's spectral color stops beyond the six-role palette, because
  those stops live only behind and around content — never on type, chrome,
  buttons, or states. Every other surface and all UI roles stay within the six
  colors above.

Rule: if a color is needed somewhere outside its role, fix it with size, weight,
or spacing — not with a new use of that color.

## 4. Typography

| Role | Font | Weight | Usage | Restriction |
|---|---|---|---|---|
| Display | Syne | 700–800 | Headlines, hero, section titles, collection titles | Never body copy |
| Body | Hanken Grotesk | 400–500 | Descriptions, metadata, navigation, forms, buttons | 600 only for inline emphasis |
| Utility | IBM Plex Mono | 400–500 | Numbers, timestamps, status, earnings, frame data | Never decorative |
| Tag / Credit | Big Shoulders | 600 | Small labels, credits, tags | Max 14px, never a headline |

**Hierarchy:** Display (Syne 700–800, uppercase, tight tracking) leads — hero,
section and collection titles. Body (Hanken 400–500) does the reading. Plex Mono
and Big Shoulders are the apparatus voice — timestamps, status, frame data,
micro-labels you glance at, never read as prose.

**The Syne-Never-Body Rule.** Syne is a display face. If a string is body copy,
it is Hanken. There is no middle ground.

## 5. Grid

- 12-column grid, large margins, consistent spacing, strong alignment.
- Structure holds by default. Break it deliberately with type or image overlap
  only when intentional — never as an accident of layout.

## 6. Motion

- **Hybrid motion — auto-motion favored.** The default is not static. Cinematic
  and ambient surfaces are expected to carry one authored auto-motion (a slow
  push, an ambient gradient drift, a gentle Ken Burns) that makes the screen feel
  alive; utility chrome (buttons, lists, forms, nav) stays near-static, with a
  300–500ms interaction burst and nothing on idle. The hybrid default always
  degrades to calm for anyone who asks (`prefers-reduced-motion`) and any
  auto-motion pauses on hover/focus.
- Interaction bursts last roughly 300–500ms, then return to static.
- Motion budget: hero/primary elements (wordmark, featured reveals) get the full
  effect. Frequent small components (buttons in a list, cards in a grid) get a
  reduced-intensity version. Full-intensity motion at high frequency reads as
  noise, not emphasis.
- **No rack-focus (blur-to-sharp).** Blur is not a design mechanism in this
  system and is never used for reveals, transitions, or entry. Reveals and
  advances use cross-fade, and cinematic pushes use scale (Ken Burns / dolly),
  not blur. Do not use redaction bars or censorship-style visuals.
- **No AF-bracket corners, ever.** Protest Blue is apparatus (focus, selection,
  status, active nav) — never painted onto card corners as a hover/selection
  frame. Cards confirm interaction with a hairline border + outline/`focus-visible`
  only. Do not reintroduce `ah-bracket-card` or any corner-bracket signature.
- **Each surface owns its own motion language.** Motion is authored per page, not
  copied from a shared template. Under the hybrid default, authored auto-motion
  is welcome wherever it serves the surface's purpose. Canonical granted moments:
  - **Public landing hero (the aurora)** — the cinematic invitation. A slow,
    seamless ambient drift of the aurora field (the `smoothBg` gradient loop),
    the one surface allowed to carry the aurora's spectral color stops (§3
    ambient exception). The Watch/Create content sits at full rest on top, seated
    on a Void scrim for contrast; only the backdrop moves.
  - **Home hero** (the returning-member backplate) — a slow Ken Burns push-in on
    the featured film that auto-advances by soft cross-fade among the featured +
    up to two nearby curated stills (~6.5s hold).
  - **Auth rail** — a directional slow Ken Burns on the curated poster still,
    advancing by soft cross-fade when the user changes it; the form panel enters
    on a clean rise + fade. No auto-cycle.
  - **Dashboard hero** — one static frame at a time (no Ken Burns push, no
    typewriter), advancing by a soft cross-fade with a longer ~10s hold. The mono
    counter + clickable segments stay interaction-only; the Resume / progress
    rail are unchanged.
- Every auto-moment must respect `prefers-reduced-motion` (field frozen, slides
  static, no auto-advance) and must pause on hover or focus. Each surface keeps
  its own moment; none is copied onto another. Utility chrome — buttons, lists,
  forms, nav — stays at rest with a 300–500ms interaction burst only.

## 7. Imagery

- Authored photography or illustration only. No stock imagery.
- Reference textures: riso print, protest posters, matatu graffiti/livery.
- No generic movie-poster-wall treatments.

## 8. Accessibility — hard requirements

- Text contrast minimum: 4.5:1 for body text, 3:1 for large text (≥24px, or ≥19px
  bold), measured against the actual background it sits on.
- Every hover-triggered UI state must have an identical keyboard-focus
  (`:focus-visible`) and touch equivalent. Hover-only interaction is not
  acceptable.
- If a palette color fails these thresholds in a given context, change its role
  or usage — do not lower the standard.

## 9. Components

**Cards**

- Flat. No heavy shadows. Corners are deliberately soft on the system's rounded
  scale (`radius` in `src/lib/tokens.ts`): cards, panels, controls, inputs and
  buttons use `md` (8px); `lg`/`xl` are reserved for large containers, `pill` for
  tiny status tags, circles for people/status. Hardness is reserved for full-bleed
  structural chrome — header, nav, full-width sections.
- Full contrast at rest — cards never hold content back behind desaturation,
  dimming, or blur to reveal it on hover/focus/touch. No Blue corner brackets
  (that signature is banned §6). Just a hairline border at rest; interaction is
  confirmed by the global `:focus-visible` outline + a border-lighten if the page
  needs it.
- Approved/featured items may carry the seal mark (Section 10) small, in one
  corner. Never across the full thumbnail.

**Buttons**

- Primary: Riso Red fill, no gradient. Reduced-intensity motion response on
  interaction (see Section 6 motion budget). Text/marks on a filled control are
  **Void**, never Newsprint.
- Secondary: outline only, Smoke border shifting to Blue on hover/focus. Never
  filled.
- Corner radius: `md` (8px) — soft, never pill-shaped (pills are reserved for
  tiny status tags).
- Status indicators: Protest Blue, IBM Plex Mono. Never green, never a red/green
  convention.

**Navigation**

- Minimal, persistent, text-led. No oversized icons. Desktop nav is plain text
  labels (no icons, no index numbers): Home · Discover · Search · The First
  Draft. (Watchlist lives on the Profile page as "My List".)
- Active state: thin Blue underline. No other idle animation or highlight.
- Home (the returning-member dashboard) is the first item and the wordmark also
  links there.
- Header behavior: on the Home route the header is **transparent at scroll top**
  with no blur, so the dashboard hero bleeds under the wordmark and nav, then a
  solid Void header (blur 8px + Smoke hairline) materializes on scroll. Every
  other route renders the solid Void header at all times. No scroll motion
  animation; the background crossfades only.

## 10. Logo / Mark

- Wordmark: "ARTHOUSE" Syne, uppercase, tight tracking. No shadows, gradients,
  stretching, or condensing.
- Seal: irregular oval containing the wordmark, dashed inner ring, rotated
  off-axis. Marks approved/standards-met content only. Do not recolor outside
  Newsprint/Void. Do not use as a general decorative element.

## Do's and Don'ts

### Do

- **Do** use the 2px Protest focus outline on everything interactive — hover must
  equal `:focus-visible` equal touch.
- **Do** keep surfaces Void with Newsprint text, and leave generous whitespace.
- **Do** let the single gold moment carry a screen.
- **Do** make screens feel like a curated program — imagery-led, deliberate pace.

### Don't

- **Don't** use pure white, heavy shadows at rest, or SaaS-tool dashboard patterns.
- **Don't** pair Riso with Matatu in the same element, or use red/green as status.
- **Don't** loop idle animations on utility chrome. Authored auto-motion belongs
  only to the granted cinematic moments (§6) and must honor `prefers-reduced-motion`.
- **Don't** aim for "premium streaming" polish — it must read as a curated
  gallery, not a commodity product.
