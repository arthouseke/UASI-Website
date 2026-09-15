# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two-sided primary audience — confirmed with the product owner:

- **Creators (filmmakers)**: upload films through a multi-step wizard, release
  them on their own terms (immediately, on a schedule, or as a premiere
  window), and monetize (free / rental / purchase / subscription). In-app role
  `creator` (e.g. test account Erik).
- **Audience (viewers)**: discover and watch a human-curated selection of
  cinema with premium playback. In-app role `subscriber` / public anon viewers.

Both are primary: the product serves the creator's publish-and-monetize job and
the viewer's curated-discovery-and-watch job in one system. A third role,
**admin (curator)**, approves and edits films and runs the editorial operation
(e.g. test account Erick).

## Product Purpose

Arthouse is a curated analogue cinema. Creators upload films; each film is
transcoded to a no-downtime HLS ladder and published on its watch page; the
admin curates the selection; viewers watch with cinema-grade presentation.
Success means: a creator can take a raw file to a published, monetized film
without the live stream ever going down, and a viewer finds something worth
staying in.

## Positioning

"Curated analogue cinema" — the curation is the product. The mechanism a
neighboring streaming product could not copy: one pipeline that takes a
creator's raw upload through professional transcoding (HEVC/H.264 HLS ladder +
MP4 masters), human curation, distribution controls (scheduled release,
premiere→streaming windows, monetization models), and a cinematic, gallery-like
watch experience — with re-encoding that never takes a live film offline.
Deliberately not an algorithmic feed and not a Netflix/Prime/Disney+ clone.

## Operating Context

- Web app (Next.js), local dev at `localhost:3000` via `npm run dev`.
- Supabase for Postgres, auth, RLS, and file storage backed by Cloudflare R2.
- Transcode worker: single local instance via `npm run worker`
  (`scripts/worker.mjs`); claims `transcode_jobs` one at a time (SKIP LOCKED);
  writes HLS ladder + masters; promotes via `swapStaged()` for zero-downtime
  re-encode. Must be running for any ingest/E2E task.
- Migrations applied through `scripts/run-migrations.mjs` (`DATABASE_URL` in
  `.env.local`; pooler only — the direct host is IPv6-only).
- Roles/accounts, films, and data in the deployed DB are test fixtures
  (portfolio/demo, confirmed with the owner).

## Capabilities and Constraints

- Multi-step upload wizard (`metadata`, `visuals`, `source`, `cast/crew`,
  `classify`, `distribution`, `extras`); admin and creator can re-edit any film
  through the same seeded wizard.
- Delivery: HLS (fMP4) + MP4 masters; 1080p/4K rungs HEVC 10-bit; 720p/480p
  rungs H.264 Main; optional VP9 (`SKIP_VP9`); AAC 160k stereo; CRF-based
  encodes. Source of truth `scripts/lib/ingest-core.mjs`.
- No-downtime re-encode: jobs build to `staging/<filmId>/<jobId>/`, promoted
  rung-by-rung, `master.m3u8` last.
- Distribution: `distribution_model` (free/rental/purchase/subscription +
  premiere); `release_at` (scheduled release, TIMESTAMPTZ, NULL = already
  released); premiere windows via `premiere_date`/`streaming_date`
  (TIMESTAMPTZ); Release card (Publish now / Schedule / Not yet) in the wizard
  for both roles.
- Scheduled = `published` + future `release_at` (invisible to non-owners until
  the time passes, via RLS); not-yet = `approved` + NULL; premiere forces
  `release_at` NULL and hides the generic Release card.
- RLS: films public-read gated on `status` + `release_at`; owner read/update;
  admin-all; `submissions` own-insert/select + admin-all.
- Source retention: R2 `sources/<filmId>/` deleted after a successful job
  unless `DELETE_SOURCE=0`.
- Monetization wiring (Stripe) is present but is demo plumbing in this
  portfolio build.
- Terminology: film, wizard, HLS ladder, rungs, masters, `transcode_jobs`,
  staging swap, `release_at`, premiere window, `distribution_model`,
  `swapStaged()`, `useFilmDraft`, `finalize`.

## Brand Commitments

- **Name: Arthouse** (confirmed; "Mindswap" in PLAN.md's objective is a legacy
  codename).
- Design system `docs/DESIGN.md` is binding. Six colors with roles — Void
  `#050505` (surface), Newsprint `#EDE6D6` (reading), Riso Red `#E8362F` (the
  artist: wordmark, primary actions, featured content; never a background tint,
  never paired with Gold), Protest Blue `#2D5FE8` (the apparatus: focus,
  selection, status indicators, active nav; never headings/labels), Matatu
  Gold `#F2A93B` (ceremonial, one use per screen, full saturation), Smoke
  `#9BA0AC` (borders + secondary text on Void, ~8:1). Four voices — Syne
  display-only 700–800, Hanken Grotesk body 400–500, IBM Plex Mono utility
  (numbers/status/timestamps, never decorative), Big Shoulders 600 for
  tags/credits max 14px. Swiss 12-column grid; Brutalist imagery/texture (never
  reference other platforms or brands as a style target); default static, no
  looping animation, interaction bursts 300–500ms; **no rack-focus** — reveals
  and advances use cross-fade, cinematic pushes use scale (Ken Burns / dolly);
  **no blue "AF" corner brackets on cards, no dim/blur-to-sharp card reveal**
  (cards are flat, full-contrast at rest);
  **hybrid motion, auto-motion favored** — cinematic/ambient surfaces carry one
  authored auto-moment, utility chrome stays at rest with a 300–500ms burst;
  canonical auto-moments: the **public landing aurora** (which may carry the
  aurora's spectral ambient stops — the landing's sole palette exception), the
  home hero, the auth rail, and the dashboard's speed-matched two-frame push;
  every auto-moment is gated by `prefers-reduced-motion` and pauses on
  hover/focus; accessibility is a hard requirement (4.5:1 contrast, every hover
  state has an identical `:focus-visible` and touch equivalent). Wordmark is
  "ARTHOUSE" in Syne uppercase tight tracking; seal is an irregular oval with
  dashed inner ring, rotated, Newsprint/Void only, marking approved content.
- Voice: editorial, quiet confidence, curatorial.

## Evidence on Hand

- `docs/PLAN.md` — living plan, decision log, change log (release/premiere
  feature decisions 00023/00024, codec ladder, no-downtime re-encode).
- `docs/DESIGN.md` — the incumbent visual system (binding).
- Test accounts and fixtures in the deployed Supabase DB: admin Erick, creator
  Erik, subscriber `cdp.test@arthouse.test`; seeded films (e.g. Schindler's
  List, id 287).
- Verification scripts: `scripts/_smoke-release.mjs` (RLS/timestamp checks),
  `scripts/_watch-release.mjs` (film release state).
- Smoke-tested behaviors (browser + DB): scheduled release, publish-now,
  premiere windows, creator publish-now — all verified 2026-08-19.
- Absences: no real creators, no real audience data, no testimonials, press, or
  benchmarks. Portfolio/demo — future work must not fabricate these.

## Product Principles

1. Curation before consumption — human selection and editorial voice over
   algorithmic feeds; discovery feels like a gallery, not a supermarket.
2. The live film never goes dark — re-encodes, edits, and release changes must
   never take a published film offline.
3. Creator autonomy inside curated gates — creators control release and
   monetization; the admin holds approval and editorial control.
4. Distribution is a first-class product surface — scheduled release and
   premiere windows are product decisions, not implementation details.
5. Evidence over invention — in a portfolio build, every claim traces to real
   code, docs, or verified runs; fixtures are labeled as fixtures.