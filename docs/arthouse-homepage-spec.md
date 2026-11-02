# Homepage Spec

Route: `/` (Subscriber surface). Job: continuity — "welcome back, pick up
where you left off." Distinct from Discover, whose job is pushing toward
unfamiliar content. Where a Discover row needs a curatorial reason to
exist, a Homepage row needs a *continuity* reason to exist.

Source of truth is the real, live build (`dashboard-export.html`), not
the earlier standalone mockup — this document describes what's actually
there plus what's still pending.

## Navigation

Transparent at rest, increases in opacity on scroll. Implementation lives
in a local component not captured in the static export — documented here
so the behavior is specified even though the code isn't inline in this
file. Nav items: Home (active), Discover, Search, The First Draft.

## Hero

- **3 curated slides live**, each an individually curated pick (not
  algorithmic): eyebrow label states why it's showing — "Featured Film,"
  "This Week's Selection," etc. — never unlabeled.
- **The Continue Watching slide leads the rotation when the viewer has one**,
  built from `/api/watch-history` in progress (0 < progress < 100), most recent
  first. Continuity content goes first; the curated picks follow. When nothing is
  in progress the hero is the curated slides alone — no placeholder slide.
  - Its image follows the same landscape chain the curated slides use:
    `landscapePromo || landscapeArtwork || hero || portrait`. A hero is a
    landscape frame; the poster belongs in the rail below it. (Both landscape
    columns are NULL on every published film today, so this resolves to
    `hero_url` — which is what the curated slides already use.)
  - The mono line above the title is `1h 12m left` from `remainingLabel()`
    (`src/lib/resume.ts`), falling back to `CONTINUE FROM 45%` when the runtime
    is unknown.
  - Its synopsis renders under the title, clamped to three lines, exactly like
    the curated slides' notes.
- **Auto-rotates every ~10s, pauses on hover/focus.** Confirmed
  real-build behavior — diverges from this project's general
  "no-auto-motion-on-high-frequency-screens" instinct, and that's fine:
  pause-on-interaction is what actually matters, not whether it moves at
  all.
- **Background: static frame, soft cross-fade** between slides (no Ken
  Burns push, no typewriter). Each slide holds ~10s before the next.
  `prefers-reduced-motion` = no auto-advance, slides remain static.
- **Secondary button is conditional** — only appears when the slide has
  something to link to (e.g. "Read Essay" only on a slide with an
  editorial piece behind it). A slide without one shows the primary
  button alone; never force a second button for layout symmetry.
- **Buttons use 8px radius (md)**, the system-standard control radius.
- Metadata row (year, genre) separated by a small Riso Red divider line
  rather than a bullet or slash — reused deliberately in Filmmaker
  Highlight's role/location row for visual consistency across sections.
- Editorial pull-quotes use real typographic quote marks, attributed
  ("— Arthouse Editorial").

### Hero motion — settled: simple cross-fade only

The hero displays one static frame at a time, cross-fading to the next on a ~10s
hold. No Ken Burns push animation, no typewriter reveal. Text is static and always
present in the DOM (accessible to screen readers immediately); the only motion is
the background image opacity cross-fade between slides, gated by
`prefers-reduced-motion` (no auto-advance, slides remain static) and paused on
hover/focus. This matches DESIGN.md §6 canonical hero behavior.

## From the Vault

Multi-collection browse row — large 300×400 poster cards, one per
**collection** (French New Wave, Neon-Noir, etc.), not per film.

- **Static — no hover treatment**, per the system-wide card rule.
- **No seal mark on these cards.** The seal means "this film met the
  standard" — it doesn't map onto a card representing an entire
  collection. Don't add one here; it would be meaningless on this
  specific card type.
- "Browse the full library" links to Discover below the row.

## Filmmaker Highlight

New this pass. Portrait + name + role/location (red-divider metadata,
matching the hero) + a specific, concrete bio detail — not generic
"passionate storyteller" copy — plus a "View full profile" link.

**This is where the seal mark actually lives on this page.** Two small
film cards from the filmmaker's own catalog, static, seal shown only
where earned — e.g. a film currently sitting in Needs Attention on the
Films page correctly shows no seal here. The mark stays meaningful
because it's conditional, not decorative on every card it touches.

## Continue Watching — built

Backed by `/api/watch-history` (written only by playback, never by the browser
— see `RECOMMENDATIONS.md` § 7). Cards show the portrait, title and year, plus a
progress-fill bar (Protest Blue, the apparatus/measurement role) and the
remaining time in IBM Plex Mono from `remainingLabel()`. Same static-card
treatment as everywhere else — no hover motion. The row renders only when
something is genuinely in progress; finishing a film removes it rather than
leaving a completed card behind.

## Footer

Deliberately quiet — wordmark at low opacity, tagline ("Inspire.
Entertain. Provoke.") at very low opacity, legal links faded further
still. Hierarchy achieved through opacity steps on Newsprint (the reading
surface color), not by switching to a separate muted color token.

## What this page does not have, and why that's correct

- **No rack-focus blur-to-sharp reveals anywhere on this page.** That
  pattern is banned platform-wide per DESIGN.md §6. Click-to-expand
  interactions (like Revenue's proration explainer) use opacity/scale
  transitions, never blur. Homepage has no equivalent conditional-reveal
  moment anyway — its absence here isn't a gap to fill, just a pattern
  that doesn't apply to this context.

## Companion page: Discover

Home is the page for a member who already knows what they want to watch next.
Discover (`/browse`) is the page for a member who does not, and it has its own
contract: a front door chosen by an admin, a personal door built from the
editorial engine, four code-owned ways in, the admin's editorial rows, and one
film at a time - every row finite, every row ending in place, and zero links
into `/search`. See `docs/DISCOVER_SPEC.md`.
