# Arthouse Studio — Full Design Spec

> Covers the Creator-facing surface ("Studio"). Route: `/studio`. Isolated layout,
> no shared chrome with Subscriber or Admin — see arthouse-admin-route-separation-spec.md
> for the access/routing rules. Visual tokens (color, type, motion) are defined in
> DESIGN.md and are not repeated here — this document is page-by-page content and
> behavior, plus the full payout calculation.

**Scope is absolute:** every Studio page and every Studio API is scoped to the
authenticated caller's `creator_id`. Being an admin does not widen Studio — an
admin who opens `/studio` sees only films they personally created, on Overview,
Films, Analytics, Revenue and Settings alike. Platform-wide numbers live in
Admin, never here.

## 1. Navigation

The Studio shell is the **Admin console's shell**, not a second-flavour top nav:
a collapsible left sidebar (220px ↔ 64px icon rail, preference persisted on
`ah_sidebar_collapsed`), nav grouped under Riso uppercase category headers, a
56px header carrying the collapse toggle and the current section name, and a
bottom account row (portrait, email, "Creator", account, sign out). The desktop
shell is exactly one viewport tall — a frame, not a document that grows — so the
rail never scrolls with the page and the account row stays at one fixed point at
its foot no matter how long the page is. Only the nav list scrolls, and only when
the viewport cannot hold it. Below 768px it becomes a sticky 60px bar with a
drawer. One route per destination. A creator is also a member, so the header
keeps a "Back to browsing" exit to the Subscriber surface.

Groups, in order:

- **Workbench** — Overview (`/studio/overview`) · Films (`/studio/films`)
- **Performance** — Analytics (`/studio/analytics`) · Revenue (`/studio/revenue`)
- **Account** — Settings (`/studio/settings`)

`/studio` redirects to `/studio/overview`. Upload is not a nav item (Admin does
the same): it is an action on Films — `/studio/films/new` for a new film and
`/studio/films/<id>/edit` to reopen one. Both routes read as **Films** in the
rail (prefix-aware active state) and name themselves in the sticky header
("Upload film" / "Edit film"). The mapping lives in one place,
`src/lib/studioNav.ts`. No internal tab-switchers duplicating these destinations
inside any page.

## 2. Global patterns used across every page

- **Cards:** flat hairline panels, full contrast at rest. No Blue AF-bracket
  corners, no dim/blur-to-sharp reveal (banned system-wide per
  docs/DESIGN.md §6/§9) — standard component, not redefined per page.
- **Status color:** Blue = Live/confirmed, and *only* that. No warning or
  error color exists in this system. "Processing" and "Needs attention"
  are communicated by label text and a glyph (● / ◐), never by inventing a
  new semantic color.
- **Numbers:** always IBM Plex Mono, no exceptions, on every page.
- **Motion:** none of these five pages auto-play motion on load or scroll.
  These are high-frequency return screens — the judder/burst effects
  belong to hero/wordmark moments elsewhere, not here. Standard card
  hover (border-lighten / lift) applies; no bracket reveal.
- **Terminology:** "qualifying view" means exactly one thing everywhere it
  appears (Analytics, Revenue, Films) — a view at ≥30% completion. Never
  substitute "view," "watch," or "play" for it; those are different,
  looser terms used only for raw play counts.

## 3. Overview — designed

Purpose: a real snapshot, not a wrapper around the other four pages. Every
section either stands on its own or links out with a "see all" — never
both at once.

- Greeting + estimated-payout figure this month, links to Revenue.
- Stat strip: qualifying views, avg. completion, films live, films that
  met the standard.
- Recent activity feed (plain text log — view milestones, processing
  completions, purchase counts).
- "Your films" — 2–3 card preview, links to Films. Not a smaller Films
  page, just a teaser.
- Quick actions: Upload a film (primary), View analytics (secondary).

## 4. Films — designed

Purpose: the creator's own catalogue, at the same operational parity as Admin's
Films tab. Upload is a primary action here, not a separate nav destination.

- Page head: "Upload a film" button, top right.
- Toolbar: deferred search over title / slug / ID, and a sort control
  (Recently added · Recently updated · Title A–Z · Z–A · Year newest / oldest ·
  Status).
- Status chips **with live counts**, mirroring Admin's grammar:
  All / Draft / Submitted / Approved / Published / Rejected, plus a
  **Needs attention** toggle. A creator sees the states they can act on, not
  admin-only vocabulary.
- 15 per page with a `1–15 of N` readout and previous/next controls.
- One row per film: thumbnail (+ seal if standards met), title, year, upload
  date, status, the one sentence that explains what this film is waiting on,
  total qualifying views, avg. completion, this month's earnings.
- Row actions: **Resume** (draft/rejected → the wizard, which resubmits for
  review), **Edit** (everything else), **View film** (only when the public page
  would actually resolve — published *and* past its release time), and
  **Delete** behind a confirmation modal.
- Empty states are distinct: "No films yet" (nothing uploaded) versus "No films
  match these filters" (filters too narrow).
- **Status states:**
  - *Live* — Blue dot, full stats shown.
  - *Processing* — neutral, stats dashed, reassurance copy ("you can edit
    details now, they attach once it's done").
  - *Needs attention* — neutral (not red/alarm-colored), always paired
    with a specific, technical, fixable reason and timestamps — never a
    vague "needs revision." This is where "Standards, Not Gatekeepers" is
    tested at the UI level.
  - *Rejected* — the reviewer's note is shown on the row, so a creator knows
    what to fix before opening the wizard. No note means "Sent back for
    changes."
- **Approval is not optional.** A creator cannot publish. Submitting a new film
  or a draft/rejected edit always writes `status = 'submitted'` plus a
  `submissions` row; the release choice a creator makes only decides what
  happens *after* approval. Approved and published films edited by their owner
  save in place (`Status: Save Changes`), never through review again.
- **Scoping is absolute.** `/api/studio/films` filters `creator_id = caller`
  unconditionally, so an admin opening Studio sees only their own films.
- Search, sort and paging run **in the browser over the whole scoped
  payload**. Server paging was rejected on purpose: the chip counts and the
  per-row aggregates come from the same fold, so paginating the query would
  either compute aggregates for rows nobody is looking at or show counts that
  disagree with the list.
- **Rule:** a film in "Needs attention" stops accruing new qualifying
  views from the moment it's flagged. Earnings already generated before
  the flag are not clawed back. This gates the payout calculation
  directly — see Section 9.


## 5. Analytics — designed

Purpose: engagement and audience behavior, entirely separate from money.

- Date range control: 7 days / This month / All time (in-page only).
- **Completion funnel** — Total Plays → Qualifying Views (≥30%) → Full
  Completions, shown as a stepped bar chart with drop-off % labeled in
  Red between each stage (the one deliberate, meaningful use of Red on
  this page — it's the cost, not the brand color, showing up here).
  Funnel bars themselves are Blue (measurement/apparatus, not the
  artist's voice).
- Insight callout translating the funnel into an actionable read (e.g.
  "65% stay past the point that turns a play into a paid view") rather
  than just restating the raw numbers.
- 7-day trend chart of qualifying views.
- Per-film table: plays, qualifying views, full completions, avg.
  completion.
- **Explicitly out of scope for this pass:** per-scene/timestamp-level
  retention (where in the film people actually stop watching). Real and
  valuable, but needs granular position-tracking infrastructure beyond a
  single completion percentage — a separate, heavier build.

## 6. Revenue — designed

Rebuilt against the flat-rate model. Key changes from the original
pool-share version:

- **The configured published rate is shown plainly in the hero**, not hidden
  behind an interaction — "Your rate: KSh {published_rate} per fully-completed
  view, scaled by % watched. Rounded to the nearest shilling. Views under 30%
  don't qualify." The rate comes from `payout_config` (seeded at KSh 45);
  simplicity is the point of this model, so the core rate should never require
  a hover to discover.
- **The coverage/proration mechanic is explained with a click-to-expand**
  (not a hover/blur reveal — that motion is banned system-wide): since it's
  the part of the model that's genuinely conditional, it's worth digging
  into; the rate itself is never hidden behind an interaction.
- **Stat row is money-only:** published rate, films currently earning,
  qualifying views. "Creator Score" and "Share of pool" are gone
  entirely — those concepts no longer exist in this model.
- **Running total is labeled "Earned so far this month"**, not
  "Estimated" — the rate itself isn't an estimate, the only uncertainty
  is that the month isn't over yet.
- **A proactive coverage-status line** ("Paid at full published rate this
  month — no coverage adjustment active") appears even when nothing's
  wrong — deliberate, so a creator can find out things are normal, not
  only that something's off.
- Film performance table: "score contributed" replaced with "earned this
  month" per film, computed from real per-view sums, not an
  average-completion approximation.
- Carried over as-is: breakdown by revenue type (Streaming / Rental /
  Premiere / Total), seal on films that met the standard, Upload CTA at
  the bottom.

## 7. Settings — built

The Creator account centre, shaped like the Admin account page: responsive
two-column block grid, one explicit save action for identity/payout/notification
fields, and real loading/retry/error states. Blocks, in order: Identity · Payout
details · Notifications (left column, inside the save form) and Account security
· Creator Agreement (right column, actions of their own).

- **Identity:** avatar upload to `avatars`, name (required), bio, and the
  public creator page link rendered honestly as "Coming soon". Labels are
  programmatically associated with their inputs.
- **Payout details:** M-Pesa or bank transfer, plus KRA PIN. M-Pesa requires
  at least 9 digits; bank fields are trimmed and capped. Account numbers and
  KRA PINs are encrypted at rest. Withholding policy remains open.
- **Account security — its own block, not a link out.** Email change sends a
  confirmation link to the new address (nothing moves until it is used);
  password change re-authenticates with the current password first, then
  updates; "Sign out of all devices" ends every session with
  `signOut({ scope: 'global' })`. All three run on the Supabase client with the
  signed-in session — no service-role route, no elevated key, because each is
  something a person may already do to their own account. Errors and outcomes
  are announced in their own `role="alert"` / `role="status"` region so they
  cannot be mistaken for a profile-save result.
- **Not mirrored from Admin, deliberately:** the per-admin gate PIN and TOTP +
  recovery codes. A creator has no `/recover-2fa` equivalent, so creator 2FA
  needs its recovery path designed first and stays explicitly "coming soon".
- **Notifications:** payout processed, standards review result, platform
  updates; email/SMS toggle per category, persisted to
  `profiles.notification_prefs`. Email defaults on, SMS off. Switches are
  visibly and programmatically labeled.
- **Creator Agreement:** "Not yet available" until the legal document exists.
  No fake acceptance state.

Field values are sanitized and validated server-side in
`PUT /api/studio/settings`.

## 8. Upload flow — not yet designed, scope proposed here

Not a nav item — reachable only via the "Upload a film" button on
Overview or Films. Easy to overlook as "already done" because it isn't
one of the five nav destinations, but it's a full multi-step flow with no
design pass yet.

Proposed shape, adapted from the existing Admin upload flow seen in the
current build (Source & Processing / Details / Visuals / Metadata / Cast
/ Crew / Genres & Keywords / Distribution / Extras) but **scoped down to
what a creator controls**, not what Admin controls:
- Creator-controlled: file upload, title, synopsis, cast/crew credits,
  genres/keywords, visuals (poster/stills).
- Admin-controlled, not shown here: standards review outcome,
  distribution/collection placement, featured status.

Same "upload first, edit while it processes" behavior already established
in the Admin CMS should carry over — a creator shouldn't be blocked from
starting an upload by an incomplete metadata form.

## 9. Payout calculation — full spec

### Qualifying view definition
- Counts only at **≥30% completion**. Below that: no record created at
  all, not a zero-payout record.
- Completion is determined server-side from real playback progress
  events. Never trust a client-reported completion value for anything
  that pays money.
- A film in "Needs attention" status (Section 4) does not accrue new
  qualifying views while flagged. Re-enable accrual the moment it's
  cleared. Views already recorded before the flag are untouched.
- Applies to **Streaming only**. Rental and Premiere are fixed-transaction
  splits (75/25, 80/20) settled at purchase — completion doesn't gate or
  scale those.

### Per-view formula
```
completion_pct = min(watched_duration / film_duration, 1.0)

if completion_pct < 0.30 or film.status == "needs_attention":
    # no qualifying view — do not create a payout record
else:
    raw_amount = completion_pct * published_rate   # published_rate = KSh 45
    payout = round_half_up(raw_amount)              # nearest whole KSh
```
Examples: 100% → KSh 45. 70% → 31.50 → **KSh 32**. 30% (floor) → 13.50 →
**KSh 14**. 29% → doesn't qualify, nothing logged.

`published_rate` is a config value, not hardcoded — it changes on a
proposed quarterly review, never retroactively.

### One formula, two call sites
- **Live estimate:** increment a running per-creator, per-month total on
  each qualifying view event. Do not recompute by summing all raw view
  rows on every page load.
- **Month-end authoritative payout:** batch job, recomputes from
  underlying records as source of truth, then checks platform-wide total
  against the Creator Pool (60% of that month's subscription revenue):
  - Total ≤ pool → pay every creator in full.
  - Total > pool but under the proration trigger (proposed 115–120% of
    pool, **exact number still unconfirmed** — keep as config, not a
    constant) → Arthouse absorbs the overage from its 40%, invisible to
    creators.
  - Total exceeds the trigger → every creator's payout = their computed
    total × one platform-wide coverage % (`pool / total_obligation`),
    applied identically to everyone, stated in plain language on Revenue
    (e.g. "coverage: 91% this month").
- **Both call sites must import the same formula function.** A divergence
  between the live estimate and the final payout is a bug, treat it as one
  regardless of how small.

### Data model
- Qualifying view record: creator_id, film_id, completion_pct (store the
  raw percentage, not just the resulting payout), computed payout (whole
  KSh), timestamp.
- A creator's earnings should be queryable as a real per-view ledger, not
  just a monthly summary with no trace of how it was built.
- Track total play starts separately from qualifying views — this is what
  powers the Analytics completion funnel (Section 5).

### Explicitly not in this formula
No points for ratings, reviews, shares, or watchlist adds. If bonus
incentives like these are ever built, they are a separate system with
their own clearly-labeled payouts — never merged into this calculation.

## 10. Open items this spec depends on

- Upload flow: engineering exists and is documented in
  `UPLOAD_FLOW_SPEC.md`; its creator-specific visual pass remains open.
  Settings is built and documented in Section 7.
- Proration trigger %, Premiere pricing/window length: still unconfirmed,
  tracked in the business decisions log.
- Per-scene retention analytics: real feature, deliberately out of scope
  for this pass.