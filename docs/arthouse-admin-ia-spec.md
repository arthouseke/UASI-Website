# Admin Information Architecture Spec

Route: `/admin`. Isolated surface — see
`arthouse-admin-route-separation-spec.md` for access rules, and
`arthouse-admin-permissions-spec.md` for the per-item permission model
this nav is built on. Every item below corresponds to exactly one
`permission_key`; categories are navigation grouping only, not permission
boundaries.

## Overview

**`overview.dashboard`**

- Platform Dashboard — aggregate metrics only, never an individual
  creator's numbers:
  - Submission approval rate
  - Upload volume (this week/month)
  - Total payouts (this month, pulled from the month-end batch — see
    `arthouse-studio-full-spec.md` §9)
  - Daily active users
- This is the one page whose permission isn't implied by holding others —
  an admin with e.g. `money.payouts` doesn't automatically see the
  platform-wide dashboard unless `overview.dashboard` is separately
  granted.

## Content

**`content.hero_landing`**
- Controls the Subscriber homepage hero — the featured-film rotation
  (poster, editorial pull-quote, Watch Now / Read Essay actions).

**`content.homepage_sections`**
- Controls which curated rows appear on the Subscriber homepage
  (Continue Watching, Filmmaker Highlight, Collection Sneak Peek) and
  their order.

**`content.collections`**
- CRUD for curated collections (e.g. French New Wave, Neon-Noir) — poster
  art, film list, featured/curated tagging.

**`content.films`**
- Platform-wide film catalog: metadata, removal, status overrides.
  **Upload is a primary action here, not its own permission or nav
  item** — same fix as Studio's Films page. Uses the same shared
  `FilmWizard` in admin mode (see upload flow UX spec) — the only
  behavioral difference from creator mode is that Publish sets
  `published` directly instead of `submitted` + a review-queue entry.

**`content.first_draft`**
- Editorial CMS for the blog/essay content ("The First Draft") — the
  source for the Discover page's "From The First Draft" row and for
  hero pull-quotes in `content.hero_landing`.

## Trust & Standards

**`trust.standards`**
- The published, versioned submission criteria — still doesn't exist as
  actual written content (open item, decisions log), but this is where it
  will live once written, with version history rather than a single
  overwritable document.

**`trust.submissions`**
- The approval queue. Each entry corresponds to a film with
  `status = 'submitted'` (creator-mode publish, per upload flow spec).
  Reviewing here is where "Standards, Not Gatekeepers" becomes concrete:
  approve → film publishes; flag an issue → film enters **Needs
  Attention** on the creator's Films page, and this is where the
  specific, technical, timestamped reason gets written (matches the
  "Static — audio peaks exceed the loudness standard on 3 scenes" example
  from the Studio Films spec — that reason is authored here, not
  invented by the UI).

**`trust.trust_safety`**
- Post-publish moderation: abuse reports, takedown requests, copyright
  claims. Distinct from Submissions, which is a one-time bar at upload —
  this handles a film after it's already live.

## People

**`people.creators`**
- Creator directory and profiles. Aggregate earnings visibility for
  support purposes; account status management.

**`people.users`**
- Subscriber account lookups for support — password resets, subscription
  status, refund lookups.

## Money

**`money.payouts`** — placeholder, sketch only, full design deferred

- Purpose: where the month-end authoritative payout batch
  (`arthouse-studio-full-spec.md` §9) becomes visible to a human — per-creator totals,
  whether the pool covered obligations in full, and if the coverage
  mechanic fired, the exact percentage and why.
- Not designed further in this pass — intentionally left light until the
  rest of Admin's shape is settled.

## Team & Access — `super_admin`-exclusive, not a `permission_key`

- Roster of admins and their granted permissions; grant/revoke UI.
- Per permissions spec §6, this capability is never itself grantable —
  it's inherent to the `super_admin` flag. Its own nav slot, not nested
  under People — People is creator/subscriber support, not platform staff
  management.

## Cross-references

- Permission model, `super_admin` bypass, data model: `arthouse-admin-permissions-spec.md`
- Route guards, step-up re-auth, invisibility-from-other-surfaces rules: `arthouse-admin-route-separation-spec.md`
- Payout batch logic feeding the Overview dashboard and Money/Payouts: `arthouse-studio-full-spec.md` §9
- Shared `FilmWizard` behavior for `content.films` uploads: `arthouse-upload-flow-ux-spec.md`
