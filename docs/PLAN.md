# Arthouse Project Plan

> Living plan for the Arthouse platform — the single source of truth for what we
> are building, what was decided, and what's next. Open the file in the
> relevant session to continue a paused feature without re-explaining context.

## Objective

Mindswap is a curated analogue cinema. Creators upload films through a
multi-step wizard; each film is transcoded to a no-downtime HLS ladder and
published on the watch page. Admin and creator can re-edit any film through the
same seeded wizard without the live stream ever going down.

Design system: codified in `docs/DESIGN.md` (always-loaded reference) — see
item 3 under Project Memory in `AGENTS.md`.

## Phases & Status

| Phase | Status | Scope | Next step |
| ----- | ------ | ----- | --------- |
| Phase 1 — Admin film editing | ✅ done | Seeded upload wizard in `/admin`; grouped edit steps (metadata, visuals, source, cast/crew, classify, distribution, extras); owner/admin-or-owner checks on all film APIs; `films.source_url` (00021) | — |
| Phase 2 — Creator library + edit tab | ✅ done | `/creator` lists own films; draft/rejected open straight into Edit; **Save Changes** vs **Submit for Review**; `submissions` RLS fixed (00022); visibility persisted; `useFilmDraft` resubmit logic | — |
| Phase 3 — Upload system | ✅ done | `upload/start` presigns R2 path, `upload/complete` enqueues `transcode_jobs`; queue claims one job at a time (`claim_transcode_job`, SKIP LOCKED); staging namespace + `swapStaged` = zero-downtime re-encode | — |
| Phase 4 — Upload UI polish | 🔄 in progress | Ingest progress panel (`useIngestStatus`), upload options within the wizard | Finish, then run Phase 5 |
| Phase 5 — End-to-end media test | ⏭️ next | **Short clip** (fast path) + **16min / ~5GB real film** → full ladder, watch-page playback (HLS/Shaka), masters, artwork, job reaches `done` | Run after upload UI is done |
| Phase 6 — Launch prep | ⏳ pending | TBD | TBD |

## Current Focus & Next Step

Actively polishing the upload UI (Phase 4). The transcode worker is running in
a terminal (see Worker note below); once the upload UI is done the two-clip E2E
(short clip + 16min/5GB film) is the gate to call the pipeline production-ready.
The `/creator` edit-tab smoke test (Save Changes vs Submit for Review) has been
run and passed — see Change Log.

## Decisions Log

| Date | Decision | Rationale |
| ---- | -------- | --------- |
| 2026-08 | **Codecs / ladder** — delivery is HLS (fMP4) + MP4 masters. 1080p/4K rungs are HEVC 10-bit; 720p/480p standard rungs are H.264 Main; optional VP9 (gated by `SKIP_VP9`); audio AAC 160k stereo. CRF-based (masters 19/18, rungs 20/21/22/26), medium/x265 presets. Source of truth: `scripts/lib/ingest-core.mjs` | Broad device compat at sane sizes; HEVC carries the HQ tier. |
| 2026-08 | **No-downtime re-encode** — every job builds to a versioned `staging/<filmId>/<jobId>/` prefix; `swapStaged()` promotes rung-by-rung with the top-level `master.m3u8` copied last. Old ladder/masters stay live until promotion | Re-encoding a published film never leaves it streamless. |
| 2026-08 | **Source retention** — R2 `sources/<filmId>/` object is deleted after a successful job unless `DELETE_SOURCE=0` | Free-plan storage; originals are disposable. |
| 2026-08 | **Queue / worker** — `transcode_jobs` claimed one-at-a-time via `claim_transcode_job` (SKIP LOCKED); exactly one worker instance; progress writes (`stage`/`stage_label`/`stage_pct`/`total_pct`) throttled (~1.5s) so hot encodes don't hammer Postgres | No double-processing; single dev machine worker. |
| 2026-08 | **Creator submission flow** — resubmitting = editing a `draft`/`rejected` film → `finalize` sets `status='submitted'` and inserts a `submissions` row (`{ film_id, submitter_id, status:'pending' }`); editing `published`/`approved` saves in place | Distinct creator contract: draft/rejected needs review, live films don't. |
| 2026-08 | **RLS for creator writes** — `submissions` was created with RLS enabled and zero policies → `00022_submissions_rls.sql` added select/insert own + admin-all; films keep own-read/own-update (00001) + admin-all (00013). Creator writes go through the anon client | Creator uploads were silently denied before 00022. |
| 2026-08 | **Runner credentials** — `DATABASE_URL` (pooler) lives in `.env.local`; `run-migrations.mjs` reads `process.env.DATABASE_URL || getSecret('DATABASE_URL')` with 3 retries/2s backoff. Direct host `db.gddphwfrknwgekdxdvkn.supabase.co` is IPv6-only → always use the pooler | Earlier hardcoded-password failures were transient pooler blips; IPv6 host doesn't resolve here. |
| 2026-08 | **Scheduled release** — new `films.release_at` (TIMESTAMPTZ, NULL = "already released"). Public read RLS (00023) requires `status='published' AND (release_at IS NULL OR release_at <= now())` OR owner, so a scheduled film is invisible to non-owners until its time passes — no scheduler/worker. **Scheduled = `published` + future `release_at`** (auto-becomes visible past the date; appears in listings because status is already published). **Not-yet / unreleased = `approved` + NULL** (reviewed, hidden). Server-role reads (`getFilmMetaById`, `getPublishedFilmMeta`) re-apply the time gate since they bypass RLS. Wizard Distribution step's **Release** card (Publish now / Schedule / Not yet, shown to both roles) drives this: `now`/`schedule`/premiere → `published` (+`published_at`), `unreleased` → `approved`; creators editing approved/published films get the same powers; fresh submissions stay `submitted` with the choice stored | Clean time-gating in RLS beats a cron worker; approved-but-not-yet-live films stay reachable to owners/admins while waiting. |
| 2026-08 | **Premiere window = its own release** — `premiere_date`/`streaming_date` widened to `TIMESTAMPTZ` (00024) so the wizard's premiere window inputs (`datetime-local`) carry a time. When `distribution_model = 'premiere'`, the generic Release card is hidden and `release_at` is forced NULL — the premiere→streaming window is the release | A premiere's availability IS its release; no second, confusing schedule control. |

## Worker note

- Running now in a **terminal**: `npm run worker` (runs `node scripts/worker.mjs`).
- Logs print live to that terminal; **Ctrl+C stops it**; it dies if the terminal closes.
- Restart later = re-run `npm run worker` from the project root (env loads from `.env.local`).
- Keep exactly **one** instance — jobs are locked via `claim_transcode_job` (SKIP LOCKED).
- (Optional, later: detach with `Start-Process node scripts/worker.mjs -RedirectStandardOutput worker.log`.)

## Blockers

None. The worker must be running for any ingestion/transcode task (it is). The
two-clip E2E (Phase 5) is queued behind upload-UI polish.

## Verification Commands

- Typecheck / build: `npx tsc --noEmit` · `npm run build`
- Migrations: `node scripts/run-migrations.mjs` (needs `DATABASE_URL` in `.env.local`)
- Worker: `npm run worker` (single instance; locks via `claim_transcode_job`)
- Creator smoke: login as Erick → `/creator` → edit publishable film → "Save Changes" (status unchanged); edit draft → "Submit for Review" (`submitted` + `submissions` row)
- E2E media: short clip + 16min/5GB film → `transcode_jobs` row reaches `done`; ladder + masters present; watch page plays

## Change Log

- 2026-08-19 — Git checkpoint: `5c369b1` (memory + design docs + hygiene), `e54c14c` (migrations 00018–00022 + runner), `8bf7842` (wizard + media pipeline, 68 files). Worker started in terminal. `/creator` smoke test passed (Save Changes kept `published`; Submit for Review flipped to `submitted` + inserted `submissions` row); seeded test films cleaned up afterwards.
- 2026-08-19 — **Scheduled release + time-precise premiere (00023–00024)** applied and verified: `films.release_at`, `premiere_date`, `streaming_date` all `TIMESTAMPTZ`; time-gated "Films public read" RLS. Wizard: `DistributionState` gained `releaseMode`/`releaseAt`; `useFilmDraft` seeds them on edit, converts premiere/streaming/release times to UTC on persist+finalize, treats premiere as its own release (forces `release_at` NULL, hides the generic Release card), and applies release→status for creators editing approved/published films too. `DistributionStep` renders the Release card for both roles (`datetime-local` premiere window inputs); selecting Premiere resets the generic release. Smoke test caught + fixed a semantic bug: **scheduled films are now stored `published` with a future `release_at`** (not `approved`) so they auto-appear past the date and appear in status-filtered listings; server-role reads (`films-server.ts`) re-apply the time gate; approved+NULL stays hidden ("Not yet"). DB smoke script (`scripts/_smoke-release.mjs`) passes all RLS/timestamp checks. `npx tsc --noEmit` clean.
