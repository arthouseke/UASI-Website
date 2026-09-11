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

- **3 slides currently live**, each an individually curated pick (not
  algorithmic): eyebrow label states why it's showing — "Featured Film,"
  "This Week's Selection," etc. — never unlabeled.
- **A 4th slide — Continue Watching — is pending**, blocked on
  watch-history tracking existing at all. Will lead the rotation once
  built (continuity content goes first), matching the earlier decision
  that Slide 1 should be personalized, editorial picks after.
- **Auto-rotates every ~10s, pauses on hover/focus.** Confirmed
  real-build behavior — diverges from this project's general
  "no-auto-motion-on-high-frequency-screens" instinct, and that's fine:
  pause-on-interaction is what actually matters, not whether it moves at
  all.
- **Background: static frame, soft cross-fade** between slides (no Ken
  Burns push, no typewriter). Each slide holds ~10s before the next.
  `prefers-reduced-motion` = no auto-advance.
- **Secondary button is conditional** — only appears when the slide has
  something to link to (e.g. "Read Essay" only on a slide with an
  editorial piece behind it). A slide without one shows the primary
  button alone; never force a second button for layout symmetry.
- **Buttons use the notched-corner shape**, now the system-standard
  button shape, not a one-off.
- Metadata row (year, genre) separated by a small Riso Red divider line
  rather than a bullet or slash — reused deliberately in Filmmaker
  Highlight's role/location row for visual consistency across sections.
- Editorial pull-quotes use real typographic quote marks, attributed
  ("— Arthouse Editorial").

### Hero motion — settled: simple cross-fade (no push, no typewriter)

The hero is a single static frame cross-fading to the next on a ~10s hold —
no Ken Burns push, no typewriter reveal. Text is static and always present in
the DOM; the only motion is the background opacity cross-fade between slides,
gated by `prefers-reduced-motion` (no auto-advance) and paused on hover/focus.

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

## Continue Watching — not yet built

Pending the same watch-history dependency as the hero's 4th slide. When
built: cards show a progress-fill bar (Protest Blue, matches the
apparatus/measurement color role) and remaining time in IBM Plex Mono.
Same static-card treatment as everywhere else — no hover motion.

## Footer

Deliberately quiet — wordmark at low opacity, tagline ("Inspire.
Entertain. Provoke.") at very low opacity, legal links faded further
still. Hierarchy achieved through opacity steps on Paper, not by
switching to a separate muted color token.

## What this page does not have, and why that's correct

- **No rack-focus "dig deeper" reveal anywhere on this page.** That
  pattern is tied to genuinely hidden/conditional information (Revenue's
  proration explainer) — Homepage has no equivalent held-back-information
  moment. Its absence here isn't a gap to fill, just a pattern that
  belongs to a different context.
