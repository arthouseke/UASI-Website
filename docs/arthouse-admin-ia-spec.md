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

**`content.hero_landing`** — legacy key, folded into Homepage
- Controls the Subscriber homepage hero — the featured-film rotation
  (poster, editorial pull-quote, Watch Now / Read Essay actions).
- **Full slide CRUD, not edit-in-place on a fixed set:** add, remove, and
  reorder slides. Currently 3 live slides; a 4th (Continue Watching) is
  pending watch-history tracking and will be system-generated, not
  curator-authored — the other 3+ remain manually editable here.
- The standalone **Hero & Landing** page and its dead `landing_config`
  editor were removed; hero editing now lives in **Homepage → Hero slides**.
  Existing `content.hero_landing` grants still open `/admin/homepage`, and
  `/admin/hero` redirects there.

**`content.homepage_sections`** — Homepage + Discover
- Controls which curated rows appear on the Subscriber homepage and on the
  Discover page (`/browse`), and their order. The two placements share one
  permission (and one row editor) — editorial rails are one job.
- **Real row-builder, not just reorder/toggle on a fixed set:** a curator
  can create a new row from scratch — title/eyebrow copy, placement, and
  one required choice:
  - **Curated** — curator manually selects and orders what's in the row.
  - **Algorithm-driven** — content selected by some automated logic.
- **System rows** (Collections, New Arrivals, Newcomers, The Continent,
  From The First Draft) keep their automatic content; the admin owns the
  eyebrow, supporting note, visibility and order.
- **Hard rule, not optional styling:** any algorithm-driven row must be
  visibly labeled as such in its eyebrow/heading — never dressed up in
  curatorial voice pretending a human picked it. Same transparency
  principle already running through Standards, Needs Attention, and the
  proration mechanic, applied here: the "why" is never hidden, even when
  the why is "an algorithm decided this." This is a deliberate,
  considered exception to the platform's general anti-algorithmic
  stance — the exception is the labeling requirement, not a quiet
  reversal of it.
- **Explicitly not decided yet:** which specific algorithms are actually
  offered (e.g. "Because You Watched," "Popular This Week"). That's a
  separate decision from the capability existing — don't assume any
  specific algorithm type is settled just because the toggle exists.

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

**`trust.standards`** — placeholder, deferred

- Purpose: published, versioned submission criteria. Doesn't exist as
  actual written content yet (open item, decisions log). Not designed
  further in this pass.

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

**`trust.trust_safety`** — placeholder, deferred

- Purpose: post-publish moderation — abuse reports, takedown requests,
  copyright claims. Distinct from Submissions, which is a one-time bar at
  upload. Not designed further in this pass.

## People

**`people.creators`**
- Creator directory and profiles. Aggregate earnings visibility for
  support purposes; account status management.

**`people.users`** — placeholder, deferred

- Purpose: subscriber account lookups for support — password resets,
  subscription status, refund lookups. Not designed further in this
  pass.

## Money

**`money.payouts`** — implemented (build, `scripts/settle-payouts.mts`)

- Where the month-end authoritative payout batch
  (`arthouse-studio-full-spec.md` §9) becomes visible to a human — config
  readout (rate / pool / trigger), the latest settled period's per-creator
  totals, whether the pool covered obligations in full, and — if the
  coverage mechanic fired — the exact percentage and why, in plain language.
- Empty state points at `scripts/settle-payouts.mts` when no period is
  settled yet.

## Team & Access — `super_admin`-exclusive, not a `permission_key`

- Roster of admins and their granted permissions; grant/revoke UI.
- Per permissions spec §6, this capability is never itself grantable —
  it's inherent to the `super_admin` flag. Its own nav slot, not nested
  under People — People is creator/subscriber support, not platform staff
  management.

## Account & security — self-service, no `permission_key`

- Every admin reaches `/admin/account` from the bottom-left account row.
- Identity/avatar, email, password, personal gate PIN, authenticator (TOTP)
  enrol/verify, one-time recovery codes, global sign-out, and the admin's own
  audit trail.
- Sensitive writes require an AAL2 session once TOTP is enrolled. The client
  intercepts `403 mfa_required`, verifies the six-digit code, and replays the
  original request. Recovery codes are single-use and cannot mint AAL2 — they
  remove the verified factor and force re-enrolment.
- Admin removal is never self-service; another super admin handles it.

## Deferred — placeholder only, not designed this pass

- `trust.standards`
- `trust.trust_safety`
- `people.users`

Everything else above (Overview, all five Content items, Submissions,
Creators, Team & Access, Money/Payouts) is settled at spec level.

## Cross-references

- Permission model, `super_admin` bypass, data model: `arthouse-admin-permissions-spec.md`
- Route guards, step-up re-auth, invisibility-from-other-surfaces rules: `arthouse-admin-route-separation-spec.md`
- Payout batch logic feeding the Overview dashboard and Money/Payouts: `arthouse-studio-full-spec.md` §9
- Shared `FilmWizard` behavior for `content.films` uploads: `arthouse-upload-flow-ux-spec.md`
