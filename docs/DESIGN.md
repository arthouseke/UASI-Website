# Arthouse Design System

Platform: Arthouse — independent film distribution and streaming.
This document governs all UI decisions. If a choice conflicts with existing
habits or prior screens, this document wins.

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

- **One ambient exception.** The public landing hero's aurora backdrop (§ 6)
  may carry the aurora's spectral color stops beyond the six-role palette,
  because those stops live only behind and around content — never on type,
  chrome, buttons, or states. Every other surface and all UI roles stay
  within the six colors above.

Rule: if a color is needed somewhere outside its role, fix it with size,
weight, or spacing — not with a new use of that color.

## 4. Typography

| Role | Font | Weight | Usage | Restriction |
|---|---|---|---|---|
| Display | Syne | 700–800 | Headlines, hero, section titles, collection titles | Never body copy |
| Body | Hanken Grotesk | 400–500 | Descriptions, metadata, navigation, forms, buttons | 600 only for inline emphasis |
| Utility | IBM Plex Mono | 400–500 | Numbers, timestamps, status, earnings, frame data | Never decorative |
| Tag / Credit | Big Shoulders | 600 | Small labels, credits, tags | Max 14px, never a headline |

**Caption faces (viewer-owned, not chrome).** The player lets the viewer set
subtitle size, background and face, and offers **Montserrat** or
**JetBrains Mono** for the last of those, labelled **Font 1** / **Font 2** in
the menu — a viewer is choosing a shape to read by, not a brand. This is the one
documented departure from the four families above: reading running dialogue —
at whatever size the viewer needs and whatever contrast the scene happens to
give — is a different job from the product's typography, and it is the viewer's
choice, not ours. Both are self-hosted, one weight (500), latin subset. They are
loaded for captions only and never used in chrome, headings, labels or controls.

Placement is **not** a viewer setting. There is one placement, and it is
**chrome-aware**: the words sit a few percent up from the picture's lower edge
and lift clear of the control island whenever the island is on screen, settling
lower again when it leaves. A `Top` alternative was tried and removed — a
position control asks the viewer to manage a problem the player can solve
itself, and the one right answer for dialogue is the bottom of the picture.
Placement is only possible because captions render as DOM inside the player
(Shaka's own text container, registered on the stage) rather than the browser's
native cue box, which cannot be repositioned reliably. Size is derived from the
picture's height, not the viewport, so the words scale with the frame in
fullscreen and when the chapters column narrows the stage.


## 5. Grid

- 12-column grid, large margins, consistent spacing, strong alignment.
- Structure holds by default. Break it deliberately with type or image
  overlap only when intentional — never as an accident of layout.

## 6. Motion

- **Hybrid motion — auto-motion favored.** The default is not static.
  Cinematic and ambient surfaces are expected to carry one authored
  auto-motion (a slow push, an ambient gradient drift, a gentle Ken Burns)
  that makes the screen feel alive; utility chrome (buttons, lists, forms,
  nav) stays near-static, with a 300–500ms interaction burst and nothing on
  idle. The hybrid default always degrades to calm for anyone who asks
  (`prefers-reduced-motion`) and any auto-motion pauses on hover/focus.
- Interaction bursts last roughly 300–500ms, then return to static.
- Motion budget: hero/primary elements (wordmark, featured reveals) get the
  full effect. Frequent small components (buttons in a list, cards in a
  grid) get a reduced-intensity version. Full-intensity motion at high
  frequency reads as noise, not emphasis.
- **No rack-focus (blur-to-sharp).** Blur is not a design mechanism in this
  system and is never used for reveals, transitions, or entry. Reveals and
  advances use cross-fade, and cinematic pushes use scale (Ken Burns / dolly),
  not blur. Do not use redaction bars or censorship-style visuals.
- **No AF-bracket corners, ever.** Protest Blue is apparatus (focus, selection,
  status, active nav) — never painted onto card corners as a hover/selection
  frame. Cards confirm interaction with a hairline border + outline/`focus-visible`
  only. Do not reintroduce `ah-bracket-card` or any corner-bracket signature.
- **Each surface owns its own motion language.** Motion is authored per page,
  not copied from a shared template. Under the hybrid default, authored
  auto-motion is welcome wherever it serves the surface's purpose. Canonical
  granted moments:
  - **Public landing hero (the aurora)** — the cinematic invitation. A slow,
    seamless ambient drift of the aurora field (the `smoothBg` gradient
    loop), the one surface allowed to carry the aurora's spectral color
    stops (§ 3 ambient exception). The Watch/Create content sits at full
    rest on top, seated on a Void scrim for contrast; only the backdrop
    moves.
  - **Home hero** (the returning-member backplate) — a slow Ken Burns
    push-in on the featured film that auto-advances by soft cross-fade among
    the featured + up to two nearby curated stills (~6.5s hold).
  - **Auth rail** — a directional slow Ken Burns on the curated poster still,
    advancing by soft cross-fade when the user changes it; the form panel
    enters on a clean rise + fade. No auto-cycle.
  - **Dashboard hero** — one static frame at a time (no Ken Burns push, no
    typewriter), advancing by a soft cross-fade with a longer ~10s hold.
    The mono counter + clickable segments stay interaction-only; the Resume /
    progress rail are unchanged.
- Every auto-moment must respect `prefers-reduced-motion` (field frozen,
  slides static, no auto-advance) and must pause on hover or focus. Each
  surface keeps its own moment; none is copied onto another. Utility chrome —
  buttons, lists, forms, nav — stays at rest with a 300–500ms interaction
  burst only.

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
- Hit areas are at least 24×24 for pointers and touch (inline links inside a
  sentence are the WCAG 2.5.8 exception). Visually-hidden inputs (choice
  boxes, toggles) project the focus ring onto their visible control.
- The focus ring is never suppressed: a field's own `outline: none` reset
  must not remove the Blue `:focus-visible` ring (`globals.css` enforces it
  for `input`/`textarea`/`select`).

## 9. Components

**Cards**

- Flat. No heavy shadows. Corners are deliberately soft on the system's
  rounded scale (`radius` in `src/lib/tokens.ts`): cards, panels, controls,
  inputs and buttons use `md` (8px); `lg`/`xl` are reserved for large
  containers, `pill` for tiny status tags, circles for people/status.
  Hardness is reserved for full-bleed structural chrome — header, nav,
  full-width sections.
- Full contrast at rest — cards never hold content back behind
  desaturation, dimming, or blur to reveal it on hover/focus/touch.
  No Blue corner brackets (that signature is banned §6). Just a hairline
  border at rest; interaction is confirmed by the global `:focus-visible`
  outline + a border-lighten if the page needs it.
- Approved/featured items may carry the seal mark (Section 10) small, in
  one corner. Never across the full thumbnail.
- **Raised surfaces:** on the `#1a1a1a` card surface, Riso Red (4.15:1) and
  Protest Blue (3.24:1) fail the § 8 text minimum. Small labels, eyebrows,
  statuses and links on a raised card use Newsprint or Smoke; red and blue
  stay graphic there (2px rules, fills, borders, dots). Both are free to be
  text on Void, where they clear 4.5:1.

**Buttons**

- Primary: Riso Red fill, no gradient. Reduced-intensity motion response
  on interaction (see Section 6 motion budget).
- Secondary: outline only, Smoke border shifting to Blue on hover/focus.
  Never filled.
- Corner radius: `md` (8px) — soft, never pill-shaped (pills are reserved
  for tiny status tags).
- Status indicators: Protest Blue, IBM Plex Mono. Never green, never a
  red/green convention.

**Navigation**

- Minimal, persistent, text-led. No oversized icons. Desktop nav is plain
  text labels (no icons, no index numbers): Home · Discover · Search ·
  Watchlist has moved to the Profile page (My List). Desktop nav:
  Home · Discover · Search · The First Draft.
- Active state: thin Blue underline. No other idle animation or highlight.
- Home (the returning-member dashboard) is the first item and the wordmark
  also links there.
- Header behavior: on the Home route the header is **transparent at scroll top**
  with no blur, so the dashboard hero bleeds under the wordmark and nav, then a
  solid Void header (blur 8px + Smoke hairline) materializes on scroll. Every
  other route renders the solid Void header at all times. No scroll motion
  animation; the background crossfades only.
- **Chrome is CSS-driven, not width-read.** Both the wide (wordmark · nav ·
  account) and the narrow (menu · wordmark · spacer) bars are always in the
  markup and one is hidden by a `min-width: 768px` media query. Chrome must not
  branch on a JS viewport read, because the server has no window: any component
  that renders a different tree at 1440 than at 390 throws away the server HTML
  on hydration. Where a page genuinely needs a width, it reads it after mount
  (`useBreakpoint`), so the first client render always equals the server's.
  The two workbenches follow the same rule with one extra constraint: only the
  *chrome* is expressed twice (rail versus bar plus drawer), never the whole
  tree, because swapping the tree would mount `children` twice and the wizard's
  children own an upload. `AdminShell` and `StudioShell` therefore render one
  tree whose rail, 60px bar, drawer and content padding are chosen by the media
  query.
- **The same rule covers page content, not just chrome.** A page must not decide
  its columns, padding, font sizes or element order from a width read either,
  because that is the same server/client disagreement one level down: a phone
  painted the desktop grid and then threw it away. Content layout lives in a
  scoped `<style>` block beside the page (`BROWSE_CSS`, `DASH_CSS`, `FILMS_CSS`,
  `WIZARD_CSS`, …) with `min-width` queries at the tokens above, and one markup
  serves every width. A post-mount read survives only where the difference is
  *behaviour*: how many items a rail mounts, and whether the player draws its
  compact transport. Two shapes are worth naming because they recur: a table
  row that becomes a stacked card uses `grid-template-areas` (one tree, two
  arrangements), and a sidebar that becomes a disclosure keeps a single panel
  whose `display` the media query owns, with only the open/closed state in
  React.
- **Workbenches (Admin · Studio) use a different shell on purpose.** The two
  operational surfaces share one grammar: a collapsible left sidebar (220px ↔
  64px icon rail, preference persisted on `ah_sidebar_collapsed`), nav grouped
  under Riso uppercase category headers, a 56px header carrying the collapse
  toggle and the current section name, a bottom account row (portrait, email,
  scope, account, sign out), content padded `24px clamp(24px, 4vw, 60px)` with
  no width cap, and one route per destination. Studio is the Admin shell with a
  `Studio` eyebrow and a "Back to browsing" exit, because a creator is also a
  member. The Subscriber surface keeps the plain-text top nav above — a member
  browsing films and a person working through a catalogue of their own are
  different jobs.
- **The workbench shell is a frame, not a document.** The desktop shell is
  exactly one viewport tall (`100vh`) and the content column owns the scrolling;
  the rail never scrolls with the page. Only the nav list scrolls, and only when
  the viewport is too short to hold it. The wordmark and the account row sit
  outside that scroller, so the account is always at one fixed point at the foot
  of the rail no matter how long the page is. The account row shows the person's
  uploaded portrait, falling back to a mono initial when they have none (the
  ordinary case — most accounts never upload one). Below the app's 768px
  breakpoint the shell becomes a normal document with a sticky 60px bar and a
  drawer, because a rail has nowhere to go on a phone.

## 10. Logo / Mark

- Wordmark: "ARTHOUSE" Syne, uppercase, tight tracking. No shadows,
  gradients, stretching, or condensing.
- Seal: irregular oval containing the wordmark, dashed inner ring, rotated
  off-axis. Marks approved/standards-met content only. Do not recolor
  outside Newsprint/Void. Do not use as a general decorative element.

## 11. Voice

Copy is written, not generated. The register is spare: a cinema that respects
the reader's time, not a product that sells. Applies to every visible string,
including button labels, helper text, empty states, error messages, toasts and
`aria-label`. A screen reader hears those exactly as a headline is read.

**Rules**

1. **No em dashes.** Rewrite the sentence; never swap the dash for a comma.
   The replacement has to earn its own punctuation. The `—` glyph that marks an
   absent value in a data readout is not prose and stays.
2. **No binary contrasts.** "Not X, it's Y" becomes "Y". If the contrast is
   doing real work, state the two facts in two sentences.
3. **Adverbs go** unless they carry a guarantee. "We never downscale" keeps its
   "never" because it is a promise. "Simply", "just", "really", "actually"
   carry nothing.
4. **Name the actor.** "We" for the platform, "you" for the member. Never "the
   system", "the user", or an agentless passive.
5. **Errors state what happened, then what to do.** Two sentences at most.
   "Could not sign you in. Try again." Not "Something went wrong."
6. **Empty states name the action**, not the absence. "Add your first film."
   Not "No films yet."
7. **Buttons lead with the verb**, in the imperative. "Save changes", not
   "Saving" or "Submit".
8. **Be specific.** A number, a duration, a name. "About two minutes" beats
   "quick". "KSh 750 / month" beats "affordable".
9. **Vary the rhythm.** Three parallel clauses in a row is a tell. If two
   sentences have the same shape, cut one or change the other.
10. **Trust the reader.** Cut the sentence that explains the sentence. No
    recap, no "in other words", no closing summary of what was just said.

**Good**

- "Enter your email and password." (the rule is the instruction)
- "Could not create your account. Try again." (cause, then action)
- "Everything here was chosen by a person." (a claim the product keeps)

**Bad**

- "Add your email and password — both are required." (em dash, then repeats
  itself)
- "Something went wrong. Please try again." (names nothing, "please" is filler)
- "No follower minimum, no payout minimum, no gatekeeper." (three-part rhythm
  standing in for one fact)

**Not copy.** Film synopses, taglines, collection descriptions and article
bodies are editorial content an admin writes in the CMS. They are not held to
these rules in code, and the fix for a bad one belongs in the editor, not in a
component.
