# Public Landing Page Spec

Pre-signup marketing page. Different job from Homepage (the logged-in
"welcome back" experience) — this page's only job is converting a
visitor into a signup, as fast and clearly as possible. Someone already
logged in should never see this page at all; redirect straight to
Homepage.

## Why Netflix, specifically, here

Netflix's in-product browsing experience is everything this brand exists
to reject — algorithmic, infinite-scroll, generic. Its pre-signup landing
page is a different discipline entirely: say one clear thing, cut every
word that doesn't help someone decide to click. That specific skill
doesn't conflict with brand identity — it's a UX pattern, not a visual
style. This is the one page where "don't imitate Netflix" doesn't apply,
because this page's job isn't browsing.

## Structure — one page, one toggle

A toggle at the top switches between two modes: **Watch** / **Create**.
Toggling swaps the hero headline, supporting line, value props, and CTA.
The shell (nav, footer) stays constant across both.

### Watch mode
- Headline: short, direct value statement — not manifesto-length copy.
- Price line: KSh 750/month.
- CTA: Start Watching.
- 3 value-prop lines, maximum, one sentence each:
  - Independent and international film, curated — not algorithmic.
  - New films weekly, standards-reviewed, not gatekept.
  - Cancel anytime.

### Create mode
- Headline: **"No Permission Required."** — the manifesto's own line.
  Already exactly the right length and voice for this; don't write a new
  one when this already exists and is stronger than anything invented
  for a landing page specifically.
- CTA: Join as a Creator.
- 3 value-prop lines, maximum:
  - Equal pay per view — no follower minimum.
  - No review queue blocking your upload.
  - Real standards, transparent payouts.

## What's deliberately cut

No feature-tour section. No long "about us" block. No testimonials
section unless there's something concrete and real to show — an invented
placeholder quote would be worse than no section at all. If a sentence
doesn't help someone decide to click, it doesn't belong on this page;
that's what The First Draft and the actual product are for.

## Open question

Exact toggle mechanic (tab pair, pill switch, etc.) is a visual design
decision, not covered here — this document is structure and content
only, per the current working mode.
