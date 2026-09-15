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

## Structure — one page, one decision

A single, committed conversion moment: the Watch hero is the whole page; the
creator path is one quiet link under the CTA — not an equal decision at the
door.

> **Change from the earlier draft (2026-09-12):** the landing was previously
> spec'd as a Watch/Create **toggle**. The product owner reconsidered — an
> equal switch asks a stranger to decide before they've decided, and the dual
> modes split the line into too many competing elements. This pass supersedes
> the toggle. Decision logged in `docs/PLAN.md`.

### The hero (one thing)
- Headline: "Watch films nobody else is showing." — the direct value statement.
- Price line: KSh 750/month.
- **One** primary CTA: **Start Watching**.
- One quiet secondary link: "For filmmakers →" (to `/create`). No headline
  swap, no toggle.
- Background: the aurora ambient backplate (brought as-is; see DESIGN.md §6).
- Nothing else. No feature-tour, no about block, no value-prop list, no
  testimonials (none exist — never fabricate).

### The creator path
- One click away as the quiet "For filmmakers" link to `/create` (the creator
  onboarding route). Reachable without being a second, equal-weight decision.

## What's deliberately cut

No feature-tour section. No long "about us" block. No value-prop list on the
hero and no toggle — the product and The First Draft carry the proof, not the
conversion page. If a sentence doesn't help someone decide to click, it
doesn't belong here.

## Note

The earlier draft's "open question" (toggle mechanic — tab pair vs. pill) is
moot: the toggle is removed (2026-09-12) in favor of the single committed
hero.
