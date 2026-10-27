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
- **Details:** Title, synopsis, year + genres/keywords (ClassifyStep). Runtime is shown
  **read-only** here, derived from the probe (see 3b) — it is never typed.
- **Media:** Poster (clean + marketing variants), frame captures, trailer, extras
- **People (Cast & Crew):** One roster surface — cast in billing order + crew, both
  wired to the People library (see 3c)
- **Distribution:** Model, pricing, countries, release scheduling
- **Preview:** Playback verification + a readiness checklist before publish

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

**Shell (as built):** content is capped at 1180px and centred. Desktop keeps the
sticky left rail (220px); below the mobile breakpoint the same steps render as a
horizontally scrolling chip row above the content. Exactly one footer action bar
carries the hierarchy — the primary action (Continue / Publish / Submit), `Save`
as the secondary, and the quiet escape (`Cancel upload` pre-encode, `Exit to
draft` after). A single `aria-live` save state sits in that bar, so "did it save"
is answered in one place instead of per step.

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

## 4. Essential field per tab — gates Publish/Submit

Every tab needs one required field; Publish/Submit stays disabled until
all are filled (extends the current finalize gate, which today only
checks title + poster + `videoReady`). Proposed fields below — several
are genuine guesses and need your confirmation, flagged by confidence:

| # | Step | Essential field (as built) | Confidence |
|---|---|---|---|
| 1 | Source | Video uploaded and encoded (`videoReady`); edit mode counts the existing encode. Runtime/metadata readout has no field of its own — see 3a/3b | High — already the real gate today |
| 2 | Details | A title **and** at least one genre (ClassifyStep is folded in) | High |
| 3 | Media | Clean Poster uploaded (see Section 5) | High |
| 4 | Cast & Crew | A Director credit **and** (at least one cast member **or** the "no formal cast" toggle) | Confirmed |
| 5 | Distribution | A distribution model chosen (always satisfied — a model is pre-selected) | High — maps to `films.availability` |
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
