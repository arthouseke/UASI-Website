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
- **Details:** Title, synopsis, year, runtime + Genres/keywords (ClassifyStep)
- **Media:** Poster (clean + marketing variants), frame captures, trailer, extras
- **People (Cast & Crew):** Combined cast + crew editors in one step
- **Distribution:** Model, pricing, countries, release scheduling
- **Preview:** Final playback verification before publish

States: **locked** (Preview only, until `videoReady`), **available**
(unlocked, essential field not yet filled), **active** (current tab),
**complete** (essential field filled — see Section 4).

Complete state uses **Blue**, consistent with the existing rule that
Blue is the confirmation/apparatus color — a completed tab is a system
  confirming something is done, not the artist speaking (Red) or a rare
  ceremonial moment (Gold). No new color introduced.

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

## 4. Essential field per tab — gates Publish/Submit

Every tab needs one required field; Publish/Submit stays disabled until
all are filled (extends the current finalize gate, which today only
checks title + poster + `videoReady`). Proposed fields below — several
are genuine guesses and need your confirmation, flagged by confidence:

| # | Tab | Proposed essential field | Confidence |
|---|---|---|---|
| 1 | Source | Video uploaded, processing started (metadata readout has no field of its own — see 3a) | High — already the real gate today |
| 2 | Details | Title | High — already required today |
| 3 | Visuals | Clean Poster uploaded (see Section 5) | High |
| 4 | Genres | At least one genre selected | High |
| 5 | Cast | At least one credited cast member, **or** a "no formal cast" toggle for documentaries/cast-less films | Confirmed |
| 6 | Crew | Director name | High — virtually every film has one |
| 7 | Distribution | A distribution model chosen | High — already maps to `films.availability` |
| 8 | Extras | None — this is the one tab exempt from Section 4's rule | Confirmed |
| 9 | Preview | Not its own field — gated by all of the above + `videoReady` | — |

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

- **Films page needs a fourth status: Draft.** Direct consequence of the
  Cancel behavior in Section 1 — a film with a finished encode but an
  unfinished wizard has nowhere to live in the current Live/
  Processing/Needs-attention set. Needs its own row treatment (a
  "Resume" action in place of performance stats) and its own filter tab.
- **Metadata readout completeness** — Section 3a lists the fields you
  named directly; HDR status and file size/container are suggested
  additions, not yet confirmed.
