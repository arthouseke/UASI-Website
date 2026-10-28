# Upload Flow — Refined UX Spec

Refines the wizard shell and progress system against the as-built pipeline
in `UPLOAD_FLOW_SPEC.md`. This is a UX/behavior spec, not a visual mockup —
pairs with Section 8 of `arthouse-studio-full-spec.md`, which now points
here for detail.

## 1. Save & Cancel — available on every tab

- Both actions present at every stage of the wizard, not gated to specific
  tabs or upload phases.
- **Save:** explicitly persists the current tab's fields on click, rather
  than relying only on autosave/blur behavior. Gives the creator a clear
  confirmation moment ("Saved" toast or similar) instead of trusting an
  invisible background process.
- **Cancel — behavior changes based on encode state, and the button
  relabels accordingly so the same label never means two different
  things:**
  - **Before the encode finishes:** button reads **"Cancel Upload"** —
    aborts the in-flight upload/encode and deletes the draft row, exactly
    as today's behavior for new uploads.
  - **After the encode finishes:** button reads **"Exit to Draft"** —
    non-destructive. The film row and its finished encode both persist;
    the creator can resume the wizard later from the Films page. Nothing
    already processed is thrown away.
  - **Consequence for Films (Section 4 of the studio spec):** a film
    exited this way needs a status the Films page doesn't currently have.
    It isn't Processing (encoding is done), isn't Live (never published),
    and isn't Needs Attention (nothing's wrong) — it needs a **Draft**
    state, with a "Resume" action instead of the stats columns. Films
    filter tabs need a fourth option alongside All/Live/Processing/Needs
    attention.

## 2. Progress & status — simplified language for creators

The current system surfaces internal pipeline stage names directly (e.g.
"Downloading source"), which are accurate but not written for a creator
audience. Collapse the real 6-stage/many-status pipeline into four
creator-facing phases:

| Creator sees | Covers (real backend statuses) |
|---|---|
| **Uploading** | Client multipart upload + `queued`, `probing` — anything before encoding actually starts |
| **Processing** | `queued_for_encode`, `encoding` (Standard/HQ/Audio, shown as one combined %, not three separate bars), `packaging` |
| **Finalizing** | `promoting`, `queued_for_promotion` |
| **Ready** | `promoted` |

Failure states map to plain language, not raw status names:
- Any `failed_probe`/`failed_stage1-4`/`failed_budget_overshoot`/
  `rejected_budget` → **"Processing failed"** + Retry, without naming
  which internal stage failed.
- `pending_manual_review` → **"Under review — file needs approval before
  it can continue"** (creator-visible, but only admin can act on it).
- `failed_promotion` → **"Almost ready — retrying"** (automatic, matches
  existing retry-publish behavior).

**Proposed, not yet confirmed:** show this simplified 4-phase view in
creator mode, and keep the full technical detail (`EncodeProcessList`
per-track %, exact failed stage) visible in admin mode. Admins are the
ones actually troubleshooting a failed encode and need to know if it's
the HEVC pass or the audio pass specifically; creators don't. This also
answers part of the still-open "do fields differ by mode" question from
the studio spec — at minimum, verbosity does.

## 3. Tab navigation — vertical, left-hand, 6 steps

The wizard is structured as a 6-step journey (not 9 tabs). The rail navigation
adapts to group related concerns into heavier, self-contained steps.

**Current structure:** Source → Details → Media → Cast & Crew (People) →
Distribution → Preview.

- **Source:** Upload + probe readout + encode progress
- **Details:** One TMDB-shaped record page — a poster/facts pane beside the form
  (see 3d). Identity, Synopsis, Release facts (runtime **read-only**, derived from
  the probe — see 3b), Recognition and **Classification** (genres / moods / themes;
  the former separate `ClassifyStep` is folded in here, not a second card).
- **Media:** Poster (clean + marketing variants), frame captures, trailer, extras —
  laid out as Poster / Stills + Trailer / Extras bands (see 3e)
- **People (Cast & Crew):** One roster surface — cast in billing order + crew, both
  wired to the People library (see 3c)
- **Distribution:** Model, pricing, **territory** (worldwide / only-in / everywhere-except,
  see 3f), release scheduling, and the shared **go-live** answer (3g)
- **Preview:** The same go-live answer (3g) + playback verification + a readiness
  checklist before publish

States: **locked** (Preview only, until `videoReady`), **available**
(unlocked, essential field not yet filled), **active** (current tab),
**complete** (essential field filled — see Section 4).

Complete state uses **Blue**, consistent with the existing rule that
Blue is the confirmation/apparatus color — a completed tab is a system
  confirming something is done, not the artist speaking (Red) or a rare
  ceremonial moment (Gold). No new color introduced.

The rail and the Preview checklist read the same readiness definition
(`draftReadiness` in `useFilmDraft`), so a step can never look complete in
the rail while the publish gate still counts it as missing.

**Shell (as built):** content is capped at **1560px** and centred (the former
1180px cap, plus the 960px wrapper the studio page used to add, left the Details
and Media two-pane layouts cramped). Desktop keeps the sticky left rail
(**240px**); below the mobile breakpoint the same steps render as a horizontally
scrolling chip row above the content. Exactly one footer action bar carries the
hierarchy — the primary action (Continue / Publish / Submit), `Save` as the
secondary, and the quiet escape (`Cancel upload` pre-encode, `Exit to draft`
after). A single `aria-live` save state sits in that bar, so "did it save" is
answered in one place instead of per step.

The wizard's content column is only ~1,200px at a 1440px viewport after the rail
and page gutters, and much less on a laptop, so every two-up band checks the
breakpoint rather than assuming desktop: Details stacks its poster/facts pane
(and its label/control rows) below the desktop breakpoint, and Media stacks its
Stills/Trailer band at tablet as well as mobile.

### 3a. Source tab absorbs Metadata — read-only, not a form

Metadata was never a set of fields for the creator to fill in — it's a
readout of what Stage 0's probe already extracted from the uploaded file
(`film_assets` source row per the as-built spec). It belongs inside
Source, appearing once probing completes, not as its own step:

- Resolution
- Runtime
- Audio tracks (count, if more than one)
- Audio format per track (mono / stereo / 5.1)
- Embedded subtitles (if present)
- Video bit depth
- Bitrate
- Worth adding, pending confirmation: HDR status (SDR/HDR10/HLG — Stage 2
  encodes differently based on this) and file size/container format.

No essential field of its own — Source's existing gate (video uploaded,
processing started) already covers it.

**No source on file.** A draft that has never had a master uploaded must not
pretend to be processing. The Source card reads `No source on file` /
"Upload a master to enable playback.", the stage rail is hidden entirely (there
is no job to report), and the drop zone is the only action offered. The same
honesty applies to the admin's edit view: "Current source" appears only when a
source row actually exists.

### 3b. Runtime is derived data, never a field

Runtime is a property of the file, not a creative decision. The probe measures
`film_assets.runtime_seconds`; the wizard converts it for humans
(`formatRuntime`) and shows it **read-only** in Details with its provenance
("From source" / "No probe yet" / "Waiting for the source"). Stage 5 writes the
whole-minute value to `films.runtime` at promotion, so the public runtime and the
wizard readout can never drift and nobody has to retype a duration they cannot
know.

## 3c. First-class People — pick or create, once

Cast and crew are credits against the shared `people` table, not free text:

- Typing in a name field searches the People library live (`role="combobox"` +
  `role="listbox"/"option"`, ArrowUp/ArrowDown/Enter/Escape). Picking a result
  links the credit by `person_id` and shows a linked check on the avatar.
- Typing a name that matches nothing shows "New person — added to People on
  save": the person is created once, on save, never silently.
- Matching is case-insensitive and idempotent — saving "steven spielberg"
  resolves to the existing Steven Spielberg instead of creating a duplicate.
- Rows carry an optional `person_id`; name matching stays the fallback so legacy
  credits keep working.
- Saves are serialized (one request in flight, newest roster wins) and the step
  shows its own state — `Auto-saves` → `Saving` → `Saved`, or an inline error
  that also blocks Save/Publish rather than letting a silent failure ship.
- Only the **first** crew row defaults to the canonical `Director` role; every
  later row starts blank, so a producer or editor never arrives pre-labelled
  "Director".
- A crew row with a name but no role shows an inline warning ("Pick a role —
  credits without one aren't saved") because the cast/crew API rebuilds the
  roster and drops roleless rows.

## 3d. Details is a record page, not a form grid

The old Details step was a grid of labelled boxes plus a second stacked card of
tags, which read as a settings panel. It is now shaped like the film record
editors people already know (TMDB being the reference): a **poster/facts pane**
on the left (2:3 poster or a dashed empty state, "Add/Change in Media", an *At a
glance* fact list, and the go-live line) beside a **form column** of hairline
label→control rows grouped into five named sections — Identity, Synopsis (with a
character count), Release facts, Recognition, Classification. Admin-only
Curatorial (rating, film type, filmmaker notes, Arthouse Original) is the sixth.

Rows are a 180px label column plus the control. The row is deliberately *not* a
wrapping `<label>`: tag inputs and checkboxes contain their own buttons, so
nesting interactive elements inside a label makes clicks ambiguous — controls
carry an explicit `aria-label` matching the visible text instead.

## 3e. Media bands

Media keeps its three managers exactly as they were and only restructures the
step: a **Posters** band (capped at 880px so three 2:3 tiles don't stretch),
then **Stills** beside **Trailer** (2fr / 1fr on desktop, stacked at tablet and
below), then **Extras** full width. Pairing the stills with the trailer keeps
related work together instead of stranding each block across the full width.

## 3f. Territory — three intentions, not one list

`films.distribution_countries` could only ever say "these countries and no
others", which left the common "everywhere except X" unexpressible. The list is
now qualified by `films.distribution_countries_mode` (`'include'` | `'exclude'`,
migration `00048`), and the step offers three cards:

- **Worldwide** — every country (empty list, mode `include`)
- **Only in…** — publish to the listed countries (mode `include`)
- **Everywhere except…** — everyone but the listed countries (mode `exclude`)

An empty list still means worldwide in either mode, which keeps every seeded
film valid (all 287 existing rows read `include`). Because "no countries" cannot
carry the chosen card by itself, the step remembers the intent locally until a
country lands in the list, and it always states the outcome in a sentence
("Available only in Kenya."), falling back to an honest
"No countries listed, so this still means worldwide." rather than claiming a
restriction that does not exist. Territory is recorded metadata only: nothing in
the product geo-gates playback yet, and the step says so rather than implying a
gate.

The country control only exists when it can do something. **Worldwide** hides the
list, the picker and its sentence entirely — there is nothing to list, and an
empty box under "every country" reads like a missing field. **Only in…** and
**Everywhere except…** render the picker. The old one-click example chips
(Kenya, Nigeria, South Africa, …) are gone: they implied a shortlist of valid
territories and pushed four countries at someone whose film belongs elsewhere.
Countries are now a **searchable canonical picker** (`CountryPicker`, modelled on
the crew-role combobox): type to filter the 249-entry ISO 3166-1 list, arrow keys
or click to add, `+`/`−` prefixes on the chips to read as add/remove. Free text is
normalised against the list (`normalizeCountryText`) so "kenya", "KENYA" and
"Kenya " all resolve to the canonical `Kenya`; anything unrecognised is refused
instead of being stored as a typo.

## 3g. Go-live messaging — one helper, two places

"Direct to streaming" is a distribution model, not a promise about timing: a
creator's fresh film still goes through review, an already-published film changes
in place, and a scheduled film stays hidden until its time. The wizard never said
any of this, so `goLiveSummary()` in `useFilmDraft` now derives the answer once —
mirroring `finalize()`'s status logic — and both **Distribution** (where the
choice is made) and **Preview** (where the button is pressed) render it, so the
two cannot disagree. It returns a headline, a plain-language detail including the
formatted local date/time where relevant, and the action label it describes.

Cases covered: already live (changes appear immediately, stream stays up),
premiere window (opens on the premiere date, joins the library on the streaming
date), scheduled (hidden until a date, then automatic), unreleased (approved but
invisible), admin publish now, and creator submission (nothing public yet; then
whatever the release setting says). Preview shows it first, above the player,
with `Button: <label>` so the outcome and the control are named together.

## 3h. Dates and countries — one control each

Four date fields existed as raw `datetime-local` / `type="date"` inputs
(premiere date, streaming date, release date, date of birth). Native pickers
ignore the design system, render differently in every browser, and give no way
to say "now" or to jump months. All four now use the same control:

- **`DateTimeField`** (`src/components/ui/DateTimeField.tsx`) — a segmented
  date + time input plus a calendar trigger. `mode="datetime"` yields
  `YYYY-MM-DDTHH:mm`, `mode="date"` yields `YYYY-MM-DD`, so the stored contract
  and every consumer (`finalize()`, `toLocalInput()`, `toUTCISO()`,
  `goLiveSummary()`) are unchanged. `DateField` is the same component with the
  time segments removed (date of birth).
- **Time precision is preserved everywhere.** Picking a day from the calendar
  keeps whatever time the field already held — the only time a new field lands
  on midnight is when it was empty, and that midnight stays editable. Nothing
  silently collapses a premiere to 00:00.
- **The popover** carries month navigation, the weekday header, the grid, and a
  footer with one quick action plus `Done`: `Now` (date-time fields) sets today at
  the current minute, `Today` (date-only fields) sets today's date. Cells are
  34×34, month nav is 28×28, the trigger and footer buttons clear 24×24. Escape
  closes and focus returns to the calendar trigger (React Aria would otherwise
  drop it on `<body>`, losing a keyboard user's place).
- **Outside-month cells** are `aria-disabled`, so their digit is not rendered at
  all: the grid keeps the gap, not a 1.9:1 number that would read as text and
  fail contrast. In-month days stay full Newsprint, because a dimmed-but-
  selectable day would still have to clear 4.5:1.
- **Theme, not transplant.** `npx untitledui@latest add date-picker` was used for
  its calendar/cell structure only; the theme it injects was reverted, and the
  calendar is re-skinned onto Arthouse tokens in `globals.css` (`.ah-date*`,
  `.ah-cal*`): Void/Smoke field, `radius.md` (8px) controls, Protest Blue
  focus-within ring, Riso selected day with Void text, IBM Plex Mono figures.
  All React Aria knowledge is contained in these two files.

Verified measurements on the popover surface (`#1a1a1a`): day text 14:1, month
title 14:1, weekday header 6.64:1, month nav 6.64:1, `Now` 14:1, `Done`
Void-on-Riso 4.85:1, selected day Riso/Void 4.85:1, field label 7.78:1,
segments 6.37:1, literal separators 7.36:1 — zero failures, zero sub-24px
targets.

## 4. Essential field per tab — gates Publish/Submit

Every tab needs one required field; Publish/Submit stays disabled until
all are filled (extends the current finalize gate, which today only
checks title + poster + `videoReady`). Proposed fields below — several
are genuine guesses and need your confirmation, flagged by confidence:

| # | Step | Essential field (as built) | Confidence |
|---|---|---|---|
| 1 | Source | Video uploaded and encoded (`videoReady`); edit mode counts the existing encode. Runtime/metadata readout has no field of its own — see 3a/3b | High — already the real gate today |
| 2 | Details | A title **and** at least one genre (Classification is a section of Details, see 3d) | High |
| 3 | Media | Clean Poster uploaded (see Section 5) | High |
| 4 | Cast & Crew | A Director credit **and** (at least one cast member **or** the "no formal cast" toggle) | Confirmed |
| 5 | Distribution | A distribution model chosen (always satisfied — a model is pre-selected). Territory is recorded metadata but never a gate | High — maps to `films.availability` |
| 6 | Preview | Not its own field — gated by all of the above + `videoReady` | — |

Extras and the trailer are exempt from the rule: they are value-adds, not gates.

## 5. Visuals tab — poster restructure

Replaces the current 4-poster requirement with three purposeful assets:

- **Clean Poster** (required, this tab's essential field) — title and key
  art only, no marketing copy, no billing block, no tagline. E.g. "The
  Shining poster" — the theatrical-one-sheet version, not the ad version.
- **Marketing Poster — Portrait** — full marketing treatment (tagline,
  credits, review quotes if any), portrait orientation.
- **Marketing Poster — Landscape** — same marketing treatment, wide
  orientation, for hero banners and horizontal placements.

Only the Clean Poster is required to publish. The two marketing variants
are recommended but not blocking — flag if that's wrong and marketing
assets should be required too.

## 6. Open questions — need answers before this is buildable

- ~~**Films page needs a fourth status: Draft.**~~ **Resolved** — the Draft
  filter + a "Resume" action that reopens the wizard at the saved draft ship in
  Studio → Films (Phase 9). Cancel pre-encode deletes the draft; after the
  encode the action becomes **Exit to draft**, which keeps the row and the
  finished encode.
- **Metadata readout completeness** — Section 3a lists the fields you
  named directly; HDR status and file size/container shipped as part of the
  readout, so this is closed unless something else is missing.
