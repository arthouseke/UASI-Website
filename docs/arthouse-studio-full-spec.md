# Arthouse Studio — Full Design Spec

Covers the Creator-facing surface ("Studio"). Route: `/studio`. Isolated layout,
no shared chrome with Subscriber or Admin — see arthouse-admin-route-separation-spec.md
for the access/routing rules. Visual tokens (color, type, motion) are defined in
DESIGN.md and are not repeated here — this document is page-by-page content and
behavior, plus the full payout calculation.

**Scope is absolute:** every Studio page and every Studio API is scoped to the
authenticated caller's `creator_id`. Being an admin does not widen Studio — an
admin who opens `/studio` sees only films they personally created, on Overview,
Films, Analytics, Revenue and Settings alike. Platform-wide numbers live in
Admin, never here.

## 1. Navigation

Top nav, in order: **Overview · Films · Analytics · Revenue · Settings**,
plus a "← Back to browsing" link on the far right that returns to the
Subscriber surface. No other links. No internal tab-switchers duplicating
these destinations inside any page.

## 2. Global patterns used across every page

- **Cards:** flat hairline panel (8px radius), border lightens on hover/focus/touch
  from Smoke 0.18 → 0.4 opacity. Standard component, not redefined per page.
- **Status color:** Blue = Live/confirmed, and *only* that. No warning or
  error color exists in this system. "Processing" and "Needs attention"
  are communicated by label text and a glyph (● / ◐), never by inventing a
  new semantic color.
- **Numbers:** always IBM Plex Mono, no exceptions, on every page.
- **Motion:** none of these five pages auto-play motion on load or scroll.
  These are high-frequency return screens — interaction bursts only (300–500ms),
  no idle motion.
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

Purpose: full catalog. Upload is a primary action here, not a separate nav
destination.

- Page head: "Upload a film" button, top right.
- Filter tabs (in-page only, same list, never a different page's content):
  All / Live / Processing / Needs attention.
- Film list, one row per film: thumbnail (+ seal if standards met), title,
  upload date, status, total qualifying views, avg. completion, this
  month's earnings.
- **Status states:**
  - *Live* — Blue dot, full stats shown.
  - *Processing* — neutral, stats dashed, reassurance copy ("you can edit
    details now, they attach once it's done").
  - *Needs attention* — neutral (not red/alarm-colored), always paired
    with a specific, technical, fixable reason and timestamps — never a
    vague "needs revision." This is where "Standards, Not Gatekeepers" is
    tested at the UI level.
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
- **Click-to-expand coverage explainer** — a collapsible section explains the
  coverage/proration mechanic specifically, since that's the part that's
  genuinely conditional and worth digging into, unlike the rate itself.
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

Five sections, in order: Profile · Payout details · Account security ·
Notifications · Creator Agreement. The page uses the shared Studio
`PageHeader`, a responsive two-column card grid (single column below desktop),
and one explicit **Save changes** action. It has real loading, retry and
per-section error states. Field values are sanitized and validated server-side
in `PUT /api/studio/settings`.

### Profile
- Portrait (avatar upload to the `avatars` Supabase bucket, reused from the
  Subscriber profile — simple direct upload, no crop modal in Studio), name
  (`profiles.display_name`, required, max 120), bio (`profiles.bio`, max 500).
- Field labels are programmatically associated with their inputs.
- **Link to public creator page** — rendered honestly as "Coming soon" until
  the public creator page exists (dependency: no public creator route yet).
  `profiles.avatar_url` already exists, so no new portrait column.

### Payout details
- Method toggle: **M-Pesa** (`mpesa_phone`) or **Bank transfer**
  (`bank_name`, `bank_account_name`, `bank_account_number`).
  `profiles.payout_method` is `'mpesa' | 'bank'`.
- M-Pesa numbers require at least 9 digits; bank fields are trimmed and capped.
- **KRA PIN** (`profiles.kra_pin`) — stored for tax withholding. The actual
  withholding policy is still open in the decisions log; the field exists now,
  but the policy does not settle with it.
- Account numbers and KRA PINs are encrypted at rest by the settings API.

### Account security
- Creator and Subscriber are **the same login** (`is_creator` is a flag on one
  account, not separate credentials) and share one password and set of
  sessions.
- The section links to `/profile?account=security` on the Subscriber surface,
  where password change, session management and sign-out-everywhere already
  live. It does not duplicate those controls or invent a Studio-only session
  model.
- Creator 2FA remains explicitly **coming soon**; it is not advertised as
  available.

### Notifications
- Three categories, email/SMS toggle each, persisted to
  `profiles.notification_prefs` (JSONB): payout processed, standards review
  result, platform updates. Email defaults on, SMS defaults off.
- Switches are visibly and programmatically labeled (`role="switch"`).

### Creator Agreement
- **"Not yet available"** — the document doesn't exist yet. Depends on the
  still-open "core legal documents" item in the decisions log. No fake
  acceptance state.

### Schema (`00035_studio_settings.sql`)
Adds `profiles.bank_name`, `bank_account_name`, `bank_account_number`,
`kra_pin` (all TEXT, nullable) and `notification_prefs` (JSONB, NOT NULL
DEFAULT '{}').

## 8. Upload flow — as-built system exists, visual redesign still needed

Not a nav item — reachable only via the "Upload a film" button on
Overview or Films. As-built engineering documentation now exists
(`UPLOAD_FLOW_SPEC.md`) and supersedes the guessed scope previously in
this section. Summary of what's actually true:

- **One shared `FilmWizard` component**, not separate creator/admin
  flows — routed by a `mode` prop. The only behavioral difference at
  Publish: creator mode sets `films.status = 'submitted'` (+ a
  `submissions` row for review); admin mode sets `published` directly.
  **Open question, not yet confirmed:** do all fields render identically
  in both modes, or are some fields (e.g. release scheduling) admin-only?
  The as-built doc doesn't say — needs a decision before visual design
  can branch on `mode`.
- **6-step wizard** (consolidated, Metadata merged into Source, related
  steps grouped — see `arthouse-upload-flow-ux-spec.md` §3): Source →
  Details (includes Genres) → Media (includes Visuals + Extras) →
  Cast & Crew (People) → Distribution → Preview. Steps unlock once a
  draft exists; Preview additionally requires the encode to have reached
  `promoted` status.
- **Distribution tab is the direct link to the locked revenue model** —
  it writes `films.availability` (`subscription`/`rental`/`free`,
  mapped from the distribution model chosen: subscription→subscription,
  premiere|rental→rental, else free). Premiere titles carry their own
  `premiere_date → streaming_date` window, separate from generic
  `release_at` — the field structure the "Premiere window" open item
  needs already exists; only the actual duration policy is still unset.
- **A real progress/status system already exists** and needs visual
  design, not invention from scratch: `ProgressStrip` (sticky across all
  tabs while ingesting — client upload maps to 0–15%, server processing
  15–100%), `EncodeProcessList` (per-stage row, states already named in
  the engineering spec using this design system's own color vocabulary —
  Riso while running, Newsprint on completion, Smoke while waiting, Riso
  on failure), and a `SourceStep` step rail (Queued → Analyzing →
  Encoding → Packaging → Ready) with named failure/review states, each
  with a specific required action: Retry transcode, Retry publish,
  Approve Downgrade (admin-gated), Cancel Upload.
- This as-built doc is explicitly scoped as "no redesign" — the actual
  visual treatment of all of the above, in Arthouse's tokens and motion
  language, is still an open task and the real remaining gap here.
- **UX refinements now specified separately** in
  `arthouse-upload-flow-ux-spec.md`: save/cancel available at every stage,
  simplified creator-facing progress language (vs. full technical detail
  in admin mode), vertical left-hand tab nav with per-tab completion
  gating, and the Visuals tab poster restructure (Clean Poster + Marketing
  Poster Portrait/Landscape, replacing the current 4-poster requirement).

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

- Settings and Upload flow: scope proposed here, neither confirmed nor
  visually designed yet.
- Proration trigger %, Premiere pricing/window length: still unconfirmed,
  tracked in the business decisions log.
- Per-scene retention analytics: real feature, deliberately out of scope
  for this pass.
