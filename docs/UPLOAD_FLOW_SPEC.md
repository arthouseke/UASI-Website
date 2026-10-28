# Arthouse — Upload Flow Spec (as-built)

> **Status:** As-built documentation of the current upload/publish system.
> This spec describes exactly how the system works today — no redesign, no
> forward-looking hardening proposals (those, where relevant, are recorded
> only as historical notes in §9).
>
> **Scope:** Creator/Admin wizard upload → R2 direct multipart → transcode
> pipeline → publish/review → playback delivery. It complements
> `docs/DESIGN.md` (design system) and `docs/PLAN.md` (project plan) and is the
> reference for every route, script, table, and status involved in getting a
> film from a local file to a playable stream.

---

## 1. Purpose & Actors

Arthouse ingests a creator's original film file, transcodes it to a
multi-rung HLS+CMAF ladder, and publishes it to the watch page. The upload
flow is shared between admin and creator surfaces via a single staged wizard
(`FilmWizard`), routed by a `mode` prop.

**Actors**

| Actor | Entry point | Mode | Publish behavior |
|---|---|---|---|
| **Creator** | `/studio` wizard (`mode: 'creator'`) | submit-for-review | Sets `films.status = 'submitted'`, writes a `submissions` row; an admin later reviews/approves. |
| **Admin** | `/admin` wizard (`mode: 'admin'`) | publish-direct | Sets `films.status = 'published'` and `visibility = 'public'` immediately. |
| **Transcode worker** | headless `scripts/worker.mjs` poller | — | Claims jobs, runs the 6-stage pipeline, flips the film live on success. |
| **Viewer** | `/watch/:id` (`VideoPlayer` + Shaka) | — | Consumes `films.video_url` through the `/api/media` proxy. |

The wizard is a **6-step flow**: **Source → Details** (one TMDB-shaped record
page: identity, synopsis, release facts, recognition, and classification —
genres / moods / themes; the former separate classification card is folded in)
**→ Media** (posters, frames, trailer, extras, laid out in Poster / Stills +
Trailer / Extras bands) **→ Cast & Crew → Distribution** (model, territory,
release) **→ Preview** (go-live answer, player, readiness checklist). Steps
unlock as soon as a film draft exists; the Preview step additionally unlocks only
once the encode has promoted (`videoReady === true`).

The content column is capped at **1560px** (`WIZARD_MAX`) with a 240px sticky
rail on desktop; the parent Studio/Admin shells own the page gutters. Two-up
bands stack below the desktop breakpoint because the content column is much
narrower than the viewport at laptop width.

---

## 2. Client Upload Flow (R2 Direct Multipart)

Sources are uploaded **directly from the browser to R2** via presigned-part
multipart upload, bypassing Supabase Storage's per-object size cap. All files
use the multipart API — small files get a single part, large files get many.

### 2.1 File validation (`src/lib/validateVideo.ts`)

| Constraint | Value |
|---|---|
| Allowed extensions | `mkv`, `mov`, `mp4` (Matroska / QuickTime / ISO-BMFF family) |
| Max size | `20GB` (`MAX_VIDEO_BYTES`) |
| Header sniff | Client sniffs `ftyp` (MP4/MOV) / EBML (MKV) magic; non-video headers rejected before upload |
| `VIDEO_ACCEPT` | `video/mp4,video/quicktime,video/x-matroska,.mp4,.mov,.mkv` (file input `accept`) |

### 2.2 Steps (`src/components/wizard/useFilmDraft.ts` → `submitFilm`)

1. **Create the film row** (new uploads): insert
   `films { title: 'Untitled Film', slug: 'untitled-<ts>', status: 'draft',
   visibility: 'private', creator_id }`. This gives the upload a key before
   any bytes move.
2. **`POST /api/upload/start`** (`src/app/api/upload/start/route.ts`):
   - Auth via `requireUploadCaller` (Bearer token; admin any / creator own).
   - Validates ext + size (server-side, same `validateVideo` rules).
   - `CreateMultipartUploadCommand` → `sources/<filmId>/source.<ext>`.
   - Returns `{ uploadId, key, partSize, parts: [{ part, url }] }` — one
     presigned PUT URL per part (≤1GB each, `expiresIn` 24h).
3. **Upload each part** (`src/lib/uploadSource.ts`):
   - `XMLHttpRequest` PUT against each presigned URL, sequential (1 part →
     one PUT; large file → 1GB parts).
   - Progress reported via `onProgress(uploaded, total)`; abort via
     `AbortSignal` → `xhr.abort()`.
   - Collects `{ part, etag }` from each response `ETag` header.
4. **`POST /api/upload/complete`**:
   - `CompleteMultipartUploadCommand` with the part list.
   - On success sets `films.movie_file_url = <public url>` **and**
     `films.source_url = <same url>` (the canonical raw-upload pointer for
     re-encodes). Falls back to `movie_file_url` only if `source_url` column
     is absent.
5. **Enqueue** — see §3.

### 2.3 Cancel / abort

- `POST /api/upload/abort` → `AbortMultipartUploadCommand` (idempotent;
  already-aborted treated as success).
- `useFilmDraft.cancelUpload()`:
  - Aborts the in-flight multipart, resets upload state.
  - **New uploads only**: deletes the draft `films` row (and by cascade the
    source object is later GC'd) so Cancel truly cancels, not just pauses the
    bar. **Edit mode is exempt** — a published film is never deleted here.

---

## 3. Enqueue & Job Lifecycle

### 3.1 `POST /api/transcode/enqueue`

| Step | Detail |
|---|---|
| Auth | Bearer token → `supabase.auth.getUser` |
| Ownership | Admin may enqueue any film; creator only own film (`films.creator_id`). |
| Body | `{ film_id, preset? }` → preset validated to `premium`/`standard`/`compact`, default `premium`. |
| Source resolution | `films.source_url → movie_file_url → video_url` (never the live ladder unless nothing else exists). |
| Insert | `transcode_jobs { film_id, status: 'queued', source_url, requested_preset }`. |

### 3.2 Canonical status list (migration `00032`)

```
queued → probing → queued_for_encode → encoding → packaging → promoting → promoted
```

Sequenced with terminal / branching states:

| Status | Meaning | Terminal |
|---|---|---|
| `queued` | Awaiting worker claim | — |
| `probing` | Stage 0 in progress | — |
| `failed_probe` | Stage 0 failed | ✅ |
| `rejected_budget` | No preset fits remaining budget | ✅ |
| `pending_manual_review` | Downgrade needs admin approval | ✅ (until manually advanced) |
| `queued_for_encode` | Stage 0 done, ready for Stages 1/2/3 | — |
| `encoding` | Stages 1/2/3 running (concurrent) | — |
| `failed_stage1` / `failed_stage2` / `failed_stage3` | Encode failure | ✅ |
| `packaging` | Stage 4 running | — |
| `failed_stage4` | Package failure | ✅ |
| `failed_budget_overshoot` | Actual bytes > budget | ✅ |
| `promoting` / `queued_for_promotion` | Stage 5 running / retry-backoff | — |
| `failed_promotion` | Promotion (pointer flip) failed | ✅ |
| `promoted` | Live (terminal success) | ✅ |

The status API exposes a server-side `TERMINAL` set and an `is_terminal` flag;
the client polls only until `is_terminal`.

### 3.3 Claiming jobs (`claim_transcode_job` RPC, migration `00018`/`00032`)

- Atomic `UPDATE … FROM (SELECT id … FOR UPDATE SKIP LOCKED)` — exactly one
  worker claims one job at a time.
- Claimable states: `queued, queued_for_encode, encoding, packaging,
  promoting, queued_for_promotion`.
- `queued_for_promotion` is gated on `next_retry_at <= NOW()` so promotion
  retries honor real backoff.
- Claiming sets `worker_id` and, for a fresh `queued` job, `status = 'probing'`
  + `started_at`.

---

## 4. The 6-Stage Worker Pipeline

The worker (`scripts/worker.mjs`) polls, claims a job, and runs:

```
Stage 0  probe + budget      → FFprobe metadata + preset selection
Stage 1  standard encode     → 480p/720p H.264
Stage 2  HQ encode           → 1080p/4K HEVC (+1080p VP9 on premium/standard)
Stage 3  audio encode        → AAC stereo (+5.1 where eligible)
Stage 4  package + upload    → Shaka Packager → CMAF → R2 cmaf/<fid>/<jid>/
Stage 5  promote             → DB pointer flip → films.video_url/dash_url
```

### 4.1 Stage 0 — Probe & Budget (`scripts/lib/stage0-probe.mjs`, `budget.mjs`)

- Probe the source with ffprobe; write a `film_assets` **source** row
  (`source_width/height`, `frame_rate`, `runtime_seconds`, `pix_fmt`,
  `source_bit_depth`, color fields, `hdr_format`, `audio_channels/…`).
- **Color-transfer inference:** if `color_transfer` is missing but primaries +
  space both say `bt709`, infer `bt709`; otherwise fail the job (ambiguous
  color). HDR detected from transfer (`smpte2084` → `hdr10`,
  `arib-std-b67` → `hlg`, else `sdr`).
- **Preset selection** (first-fit against `storage_budget.used_bytes` / 9GiB cap):
  1. Project all three presets from source metadata (`projectBytes` — sums
     eligible rung bitrates + audio × duration × 1.05 overhead).
  2. Pick the first preset whose projection fits remaining budget.
  3. If none fits → `rejected_budget` (terminal).
  4. If the requested preset fits but is lower than requested → either
     auto-downgrade (if `ALLOW_AUTO_DOWNGRADE=1`; creators are always forced
     auto-downgraded) or `pending_manual_review`.
- On success advances to `queued_for_encode`, records `selected_preset`,
  `estimated_bytes`, writes `film_assets.encode_preset`, and emits admin
  notifications for review/auto-downgrade events.

### 4.2 Stages 1–3 — Concurrent encodes

- **Stage 1** (`stage1-standard.mjs`): H.264, `medium` preset, `high` profile
  / level 4.0, `yuv420p`; rungs `480p` (CRF 21) and `720p` (CRF 20), filtered
  by source height (**never upscale**); fallback to a single source-height rung
  if the source is below 480p.
- **Stage 2** (`stage2-hq.mjs`): HEVC `1080p_hevc` (CRF 18, slow), `4k_hevc`
  (CRF 18, premium only, only if source ≥2160), `1080p_vp9` (CRF 26, premium +
  standard). Bit depth: 8-bit sources → 8-bit (`main`/VP9 p0); ≥10-bit or HDR →
  10-bit (`main10`/VP9 p2). Sequential per codec, shared stage thread cap.
- **Stage 3** (`stage3-audio.mjs`): AAC stereo `primary_aac.mp4` (128k mono /
  256k stereo); 5.1 passthrough (`5.1_aac.mp4`, 384k) when source ≥6ch and
  preset allows; 7.1→5.1→stereo chained downmix; unrecognized layouts →
  auto-downmix to stereo. **Video-only sources skip Stage 3** and Stage 4
  packages without audio.
- Concurrency: `THREADS.hq` (default 12) / `THREADS.standard` (4) /
  `THREADS.audio` (2); `MAX_CONCURRENT_JOBS` (default 1) caps cross-job
  parallelism. Progress (`ffmpegProgress -progress pipe:1`) is throttled and
  written to `stageN_pct`.

### 4.3 Stage 4 — Package & upload (`stage4-package.mjs`)

- Shaka Packager packages each video/audio track into **CMAF** (`init.mp4` +
  `seg_$Number$.m4s`, 4s segments) with `master.m3u8` + `master.mpd`, directly
  into the *permanent* path `cmaf/<filmId>/<jobId>/`.
- Measures actual bytes; **budget overshoot** (actual > remaining) →
  `failed_budget_overshoot` (terminal). The Stage 4 catch never overwrites that
  status with a generic `failed_stage4`.
- On success calls `finalize_transcode_stage4(job_id, actual_bytes)`, which
  locks the job + budget row, charges only the delta versus
  `budget_charged_bytes`, and marks `stage4_status='complete'` in one
  transaction. A resumed package therefore cannot double-charge; a smaller
  re-package refunds the difference.
- Uploads the whole CMAF directory to R2 (`PutObjectCommand`, immutable cache
  for segments, `max-age=60` for manifests).

### 4.4 Stage 5 — Promote (pointer flip) (`stage5-promote.mjs`)

- **No copying** — the packaged CMAF already sits at its permanent path. Stage
  5 is a single DB `UPDATE`:
  ```sql
  films.video_url = <PUBLIC_BASE>/cmaf/<fid>/<jid>/master.m3u8
  films.dash_url  = <PUBLIC_BASE>/cmaf/<fid>/<jid>/master.mpd
  ```
- Records `metadata.previous_versions` (old `video_url` + job id +
  `superseded_at`) and `metadata.promoted_at` / `hls_url` / `dash_url` so a GC
  script can clean old ladders after the grace window (no-downtime re-encode).
- Writes `films.runtime` from the newest `film_assets` row (`kind = 'source'`,
  `runtime_seconds`) as whole minutes — runtime is derived data, so the wizard
  never asks for it and the public page can never disagree with the probe.
- Deletes the raw source from R2 (unless `DELETE_SOURCE=0`).
- Sets job `status = 'promoted'`, `finished_at`.
- Failures are NOT given a terminal status here — the worker's `runPromotion`
  wrapper owns retry/terminal state so the two never fight.

---

## 5. Status API & UI Contract

### 5.1 `GET /api/transcode/status?film_id=N`

Auth: creator-owns / admin. Returns the latest job in a UI-ready shape:

```jsonc
{
  "job_id": 33,
  "status": "encoding",
  "total_pct": 62,
  "stage_label": "Encoding — HQ tier in progress",
  "is_terminal": false,
  "stages": {
    "probe":  { "status": "complete" },
    "encode": { "status": "running",
                "standard": { "status": "complete", "pct": 100 },
                "hq":       { "status": "running",  "pct": 62 },
                "audio":    { "status": "complete", "pct": 100 } },
    "package": { "status": "pending" },
    "promote": { "status": "pending" }
  },
  "preset": { "requested": "premium", "selected": "premium",
              "downgraded": false, "suggested": null },
  "error": null,
  "film":   { /* id, title, video_url, movie_file_url, runtime, resolution, audio, status, metadata */ },
  "source": { /* film_assets kind=source row */ },
  "rungs":  [ /* film_assets kind=rung rows */ ]
}
```

- `is_terminal` is computed **server-side** from the `TERMINAL` set — the UI
  never keeps its own list of terminal states.
- `preset` exposes `suggested` + a human `error` on `pending_manual_review`.

### 5.2 Client polling (`useIngestStatus.ts`)

- Polls every **3s** while `filmId` is set; stops the moment `is_terminal`.
- `FilmWizard` flips `videoReady` **only** when `status === 'promoted'`
  (never earlier) — this gates `readyToFinish` and Preview unlock.

### 5.3 Progress UI

- **`ProgressStrip`** (sticky on steps 2–6 while ingesting; the Source step owns
  the detailed encode rail + client upload bar instead — progress never
  renders twice): upload phase maps client upload % → **0–15%**, then server
  `total_pct` maps to **15–100%**.
  Rendered verbatim from the API — the client never derives worker %.
- **`EncodeProcessList`**: one row per concurrent process (Standard/HQ/Audio)
  with live `NN%` (Riso while running, Newsprint "Completed", Smoke "Waiting",
  Riso "Failed").
- **`SourceStep`** step rail: Queued → Analyzing → Encoding → Packaging → Ready,
  plus failure/review cards:
  - Failure (`failed_*`): "Transcode failed" + error + **Retry transcode**.
  - `failed_stage4`: "Packaging failed" + **Resume packaging** — validates the
    existing artifacts and calls `POST /api/transcode/retry-stage`; only jobs
    with stages 0–3 complete are accepted, so completed encodes are reused.
  - `failed_promotion`: "Encoding succeeded, publishing failed" + **Retry
    publish** (`POST /api/transcode/retry-promotion` → resets `promotion_retries`,
    sets `queued_for_promotion`).
  - `rejected_budget` / `failed_budget_overshoot`: budget-exceeded card; the
    terminal budget state is never retried as a fresh transcode.
  - `pending_manual_review`: "Manual review required" + preset suggestion +
    **Approve Downgrade** (`POST /api/media/approve-downgrade`, admin-gated).
  - `queued_for_promotion`: "Retrying publish" (automatic backoff).
  - **Cancel Upload** lives in the wizard footer (not duplicated inline) — it is
    the pre-encode escape; once an encode exists the footer offers **Exit to
    draft** instead, which keeps the row and the finished encode.
  - **No source on file** (a draft that never had a master): the card reads
    "No source on file / Upload a master to enable playback." and the stage rail
    is hidden — there is no job, so the UI reports none.

---

## 6. Finalize / Review State Machine

`useFilmDraft.finalize()` runs on the last step's **Publish / Submit** button.

| Gate (new upload) | Value |
|---|---|
| `videoReady === true` | encode **promoted** (set only by `FilmWizard` watcher) |
| `details.title` non-empty | required |
| `details.genres` at least one | required |
| `posters.poster_url` non-empty | required (admin & creator) |
| cast or `no_formal_cast` | required |
| a crew credit with role `director` | required |

Edit mode requires the same fields minus the encode (it already exists).

The same definition lives in `draftReadiness()` (`useFilmDraft.ts`) and drives
both the step rail's complete ticks and the Preview checklist, so the two can't
disagree.

**Credits are flushed, not debounced, on publish.** `finalize()` calls
`flushAll()` (pending field patch + cast/crew roster) and aborts with an inline
error if the roster write fails, rather than publishing a film whose cast list
silently vanished. Cast/crew writes are serialized by `POST /api/films/cast-crew`
(case-insensitive People matching, optional `person_id`, blank rows dropped).

**Modes → resulting `films.status`:**

| Mode | Branch | Status written |
|---|---|---|
| Admin, new | release `now` / premiere / scheduled | `published` (+ `visibility: public`, `published_at`) |
| Admin, new | unreleased | `approved` |
| Admin, edit | same rules | `published` or `approved` (slug/status/visibility preserved) |
| Creator, new | always | `submitted` (+ `submissions` row `pending`) |
| Creator, edit of `draft`/`rejected` | resubmitting | `submitted` (+ `submissions` row) |
| Creator, edit of `approved`/`published` | | `published`/`approved` per release rules |

- Release scheduling: a scheduled film is stored `published` with a future
  `release_at`; RLS hides it until the time passes, then it appears (no worker).
- `unreleased` stays `approved` (reviewed, not live, not scheduled).
- Premiere films use their own `premiere_date → streaming_date` window as the
  release, never the generic `release_at`.
- Distribution model maps to `films.availability`:
  `subscription → subscription`, `premiere|rental → rental`, else `free`.
- **Territory** is `films.distribution_countries` (text[]) read through
  `films.distribution_countries_mode` (`'include' | 'exclude'`, migration
  `00048`): `include` = "only in these", `exclude` = "everywhere except these",
  and an empty array means worldwide in both modes. The wizard's **Worldwide**
  card stores an empty list and hides the country field entirely; the other two
  cards render `CountryPicker`, a searchable canonical ISO 3166-1 combobox that
  stores display names (`Kenya`, not `KE` or `kenya`) and refuses unknown input.
  It is recorded metadata only — nothing geo-gates playback yet.
- **Dates** (premiere, streaming, release, date of birth) all use
  `DateTimeField` / `DateField` (`src/components/ui/DateTimeField.tsx`), never a
  native `datetime-local`/`date` input. `mode="datetime"` emits
  `YYYY-MM-DDTHH:mm` (local wall clock, converted to UTC by `toUTCISO()` at
  write time) and `mode="date"` emits `YYYY-MM-DD`; the stored contract is
  unchanged, and picking a day preserves an existing time rather than forcing
  midnight.
- **Go-live messaging** is one shared helper, `goLiveSummary()` in
  `useFilmDraft.ts`, mirroring the `finalize()` status rules above. Both the
  Distribution step and the Preview step render it, so the stated outcome (live
  now / after review / scheduled / hidden / already live) and the action label
  can never disagree with what finalize actually does.

---

## 7. Playback Delivery

- **Source:** `films.video_url` (HLS master) or `films.dash_url` (DASH).
- **Client:** `VideoPlayer` (Shaka configured for HLS+DASH). If `video_url`
  points at `*.r2.dev`, the player rewrites it to
  `/api/media?u=<encoded absolute url>` (and the media proxy rewrites manifest
  URIs back through `/api/media/f.<ext>?u=…` to keep Shaka's HLS/DASH parsers
  happy with recognizable extensions).
- **Proxy (`/api/media/route.ts`):**
  - Allows only `https` + the configured R2 host.
  - Passes `Range` through; rewrites HLS playlist lines (non-`#` URIs and
    `URI=` attributes) to proxied paths.
  - Forwards binary segments/init with range + CORS headers.
  - **Non-2xx upstream → clean response** (e.g. `404 text/plain "media not
    found (the stream is missing or not public)"`) instead of forwarding R2's
    HTML error page.
- **Error surfacing (`VideoPlayer.describeError`):**
  - Logs the serialized error shape (no more bare `[object Object]`).
  - Maps Shaka codes to plain language, incl. HTTP status (Shaka 1003 →
    "Stream not found (404) — it may be missing or not public yet.").

---

## 8. Edit / Replace / Re-encode

- **Edit mode** loads the existing draft/published film into the wizard;
  slug/status/visibility are preserved unless intentionally changed.
- **Replace source** → new upload to `sources/<filmId>/source.<ext>`, then a
  **new** `transcode_jobs` row → builds to `cmaf/<filmId>/<newJobId>/`.
- **Stage 5 pointer flip** swaps `video_url`/`dash_url` to the new path and
  records the old version in `metadata.previous_versions` — the old ladder
  stays live until a GC pass runs, so re-encodes never leave a film
  streamless.
- Re-encode-from-source resolves `source_url` first, so the raw upload is
  never confused with the live ladder.

---

## 9. Known Issues & As-Built Notes (history)

- **Film 620 dead-pointer incident (2026-09-05).** Job 33 was marked
  `promoted` (327MB recorded) yet **zero** R2 objects existed for
  `cmaf/620/33/` (not in `cmaf/`, `ladder/`, `staging/`, `sources/`); sibling
  test films 627/628 were intact. The raw source had been deleted by Stage 5
  cleanup and no local copy existed → the film's media was unrecoverable
  without a fresh upload. The player showed `[object Object]` because the
  media proxy forwarded R2's HTML 404 page as `text/html` and Shaka choked
  parsing it. Fixes applied: (1) proxy returns a clean `404 text/plain`
  instead of forwarding the error page; (2) `describeError` now logs the
  serialized error + maps Shaka codes/HTTP status to plain language; (3) the
  dead `video_url`/`dash_url`/`movie_file_url` pointers were cleared so the
  watch page shows "Video not available yet".
- **Worker is single-instance.** `MAX_CONCURRENT_JOBS` defaults to 1 and the
  claim RPC uses `SKIP LOCKED`, but two workers on the same DB can still race
  for the same job row; run exactly one worker (jobs lock themselves, not the
  process). `AGENTS.md` requires `npm run worker` running before ingest/E2E.
- **Stage status resume.** `encoding`/`packaging`/`promoting` are claimable so
  a restart resumes mid-stage via the `stageN_status`/`stageN_pct` columns;
  `queued_for_promotion` re-promotes with real `next_retry_at` backoff.
- **Promotion retry vs. re-encode.** `failed_promotion` only re-runs the DB
  pointer flip (`/api/transcode/retry-promotion`) — packaging already
  succeeded, so re-encoding would burn a full HEVC pass.

---

## 10. Acceptance Criteria / Test Checklist

**Static**
- [ ] `npx tsc --noEmit` clean.
- [ ] `next build` clean; `/api/upload/{start,complete,abort}`,
      `/api/transcode/{enqueue,status,retry-promotion}`,
      `/api/media` (+ `[...rest]`) registered.

**Pipeline (`scripts/_e2e-pipeline.mjs --file <short.mp4|.mkv|.mov>`)**
- [ ] Film row created → source uploaded to `sources/<fid>/source.mp4` →
      job enqueued → `probing → queued_for_encode → encoding → packaging
      → promoting → promoted`.
- [ ] `films.video_url` points at
      `…/cmaf/<fid>/<jid>/master.m3u8`; `dash_url` at `master.mpd`.
- [ ] Ladder keys exist in R2 under `cmaf/<fid>/<jid>/`
      (`init.mp4` + `seg_*.m4s` + master manifests).
- [ ] `storage_budget.used_bytes` incremented by actual packaged bytes.

**Playback**
- [ ] `/watch/:id` renders; `/api/media?u=<master>` returns 200 + rewritten
      playlist; direct R2 `master.m3u8` HEAD 200.
- [ ] Shaka plays; quality menu lists rungs; audio/subtitle tracks correct.
- [ ] Missing object → clean non-HTML 404 ("media not found") surfaced in
      `VideoPlayer`, not `[object Object]`.

**Edge cases**
- [ ] >1GB file (multi-part upload, progress + abort).
- [ ] Video-only source (no audio — pipeline ships video-only).
- [ ] HDR (10-bit / `hdr10`/`hlg`) → 10-bit rungs.
- [ ] 4K premium only; 1080p source never triggers 4K rung (never upscale).
- [ ] Budget reject (`rejected_budget`) and manual-review
      (`pending_manual_review` → approve downgrade).
- [ ] `failed_promotion` → Retry publish (only the pointer flip re-runs).
- [ ] Cancel mid-upload (new upload deletes the draft row).
- [ ] Edit a published film → re-encode → new `cmaf/<fid>/<newId>/`,
      old version in `metadata.previous_versions`, live stream never drops.