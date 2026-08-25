# Graph Report - arthouse-next  (2026-08-20)

## Corpus Check
- 130 files · ~171,473 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 686 nodes · 1269 edges · 52 communities (38 shown, 14 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Public Pages & Seed Data
- Wizard Edit Steps
- Clip Ingest Tooling
- Admin Console
- API Routes
- Visual Media Fields
- Release & RLS Smoke Tests
- Creator Dashboard
- Core Schema & RLS
- Watch Player
- Design System
- Media Data E2E
- Cast/Crew Migration Fixups
- Direct Upload Client
- Phase0 Seed Insert
- Phase0 Media Upload
- Embedded Player Modal
- Film Enrichment Tooling
- Batman Record Fixup
- Legacy Migration Apply
- Seed Data Module
- Media Proxy Route
- Release State Inspector
- OG Image Generator
- Submissions RLS
- People Enrichment
- Img Proxy Config
- Film JSON Cache
- Lock Check Script
- People Check Script
- Quality Check Script
- State Check Script
- FK Fixup Script
- Film Test Script
- Hang Test Script
- Editorial Sections Migration

## God Nodes (most connected - your core abstractions)
1. `createClient()` - 36 edges
2. `getAllFilms()` - 26 edges
3. `useWindowWidth()` - 24 edges
4. `createServiceClient()` - 18 edges
5. `Film` - 16 edges
6. `films` - 16 edges
7. `Arthouse Design System` - 14 edges
8. `useFilmDraft()` - 12 edges
9. `getCollections()` - 12 edges
10. `transcode()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `No-Downtime Re-encode` --references--> `swapStaged()`  [EXTRACTED]
  docs/PLAN.md → scripts/lib/ingest-core.mjs
- `Transcode Pipeline (HLS Ladder)` --references--> `swapStaged()`  [EXTRACTED]
  docs/PLAN.md → scripts/lib/ingest-core.mjs
- `Scheduled Release` --references--> `getFilmMetaById()`  [EXTRACTED]
  docs/PLAN.md → src/lib/films-server.ts
- `Scheduled Release` --references--> `getPublishedFilmMeta()`  [EXTRACTED]
  docs/PLAN.md → src/lib/films-server.ts
- `Transcode Pipeline (HLS Ladder)` --references--> `claim_transcode_job()`  [EXTRACTED]
  docs/PLAN.md → supabase/migrations/00018_transcode_jobs.sql

## Import Cycles
- 3-file cycle: `src/lib/media.ts -> src/lib/supabase/client.ts -> src/lib/supabase/types.ts -> src/lib/media.ts`

## Hyperedges (group relationships)
- **Design Principles** — docs_design_cinema_before_software, docs_design_curation_before_consumption, docs_design_typography_leads, docs_design_negative_space, docs_design_motion [EXTRACTED 1.00]
- **Color System Tokens** — docs_design_color_system, docs_design_screen, docs_design_warm_ivory, docs_design_revolution_crimson [EXTRACTED 1.00]
- **No-Downtime Transcode Pipeline** — docs_plan_transcode_pipeline, docs_plan_transcode_worker, docs_plan_no_downtime_reencode, docs_plan_codec_ladder, docs_plan_source_retention, scripts_lib_ingest_core_swapstaged, supabase_migrations_00018_transcode_jobs_claim_transcode_job [EXTRACTED 1.00]

## Communities (52 total, 14 thin omitted)

### Community 0 - "Public Pages & Seed Data"
Cohesion: 0.06
Nodes (60): sql, BecomeACreatorPage(), STEPS, CreatorPage(), FilmDetailClient(), load(), formatRuntime(), Tab (+52 more)

### Community 1 - "Wizard Edit Steps"
Cohesion: 0.06
Nodes (60): CastEditor(), CrewEditor(), ClassifyStep(), splitList(), DetailsStep(), splitList(), COMMON_COUNTRIES, DistributionStep() (+52 more)

### Community 2 - "Clip Ingest Tooling"
Cohesion: 0.06
Nodes (53): Runner Credentials, args, extraMeta, filePath, r2, subsArgs, subtitleList, supabase (+45 more)

### Community 3 - "Admin Console"
Cohesion: 0.06
Nodes (45): ApplicationsPage(), AdminPage(), AdminTab, blocksToHtml(), CollectionCoverUpload(), CollectionItem, CollectionsTab(), CreatorsTab() (+37 more)

### Community 4 - "API Routes"
Cohesion: 0.09
Nodes (35): POST(), GET(), GET(), POST(), POST(), POST(), GET(), POST() (+27 more)

### Community 5 - "Visual Media Fields"
Cohesion: 0.09
Nodes (40): ExtrasManager(), Props, segBtn(), FrameManager(), ghost, Props, FIELDS, PosterFieldDef (+32 more)

### Community 6 - "Release & RLS Smoke Tests"
Cohesion: 0.07
Nodes (29): Premiere Window Release, Scheduled Release, anon, check(), env, line(), service, stamp (+21 more)

### Community 7 - "Creator Dashboard"
Cohesion: 0.05
Nodes (25): AGGREGATE_MONTHLY_EARNINGS, AGGREGATE_MONTHLY_VIEWS, CLIP, COMPLETION_RATES, CREATOR_POOL_DATA, CreatorFilm, DEMO_DATA, DEVICE_DATA (+17 more)

### Community 8 - "Core Schema & RLS"
Cohesion: 0.09
Nodes (27): analytics_events, collections, creator_applications, film_collections, films, handle_new_user(), is_admin(), on_auth_user_created (+19 more)

### Community 9 - "Watch Player"
Cohesion: 0.10
Nodes (21): fmtRuntime(), WatchPage(), PausePanel(), PlayerFilmInfo, C, clamp(), CTA_STYLE, fmt() (+13 more)

### Community 10 - "Design System"
Cohesion: 0.09
Nodes (28): Arthouse Design System, Cinema before Software, Color System, Component Style, Curation before Consumption, Design Inspiration, Imagery, Inter (Product Font) (+20 more)

### Community 11 - "Media Data E2E"
Cohesion: 0.27
Nodes (10): ENV_PATH, filmsColumns(), loadEnv(), NEW_COLUMNS, pgClient(), PGPASSWORD, REQUIRED_COLUMNS, roundtrip() (+2 more)

### Community 12 - "Cast/Crew Migration Fixups"
Cohesion: 0.20
Nodes (8): credits, existingCastSet, existingCrewSet, JOB_MAP, knownDepts, peopleMap, searchRes, sql

### Community 13 - "Direct Upload Client"
Cohesion: 0.28
Nodes (6): DIRECT_UPLOAD_MIN_BYTES, StartUploadResponse, uploadSource(), uploadSourceDirect(), UploadSourceResult, uploadSourceSupabase()

### Community 14 - "Phase0 Seed Insert"
Cohesion: 0.29
Nodes (5): clips, env, serviceKey, supabase, url

### Community 15 - "Phase0 Media Upload"
Cohesion: 0.29
Nodes (5): env, files, serviceKey, supabase, url

### Community 16 - "Embedded Player Modal"
Cohesion: 0.43
Nodes (6): detectPlaybackKind(), MediaPlayerModal(), PlaybackKind, Props, vimeoEmbedUrl(), youtubeEmbedUrl()

### Community 17 - "Film Enrichment Tooling"
Cohesion: 0.33
Nodes (3): JOB_MAP, knownDepartments, peopleByName

### Community 18 - "Batman Record Fixup"
Cohesion: 0.33
Nodes (5): credits, existingCast, peopleMap, searchRes, sql

### Community 19 - "Legacy Migration Apply"
Cohesion: 0.40
Nodes (4): __dirname, migration, sql, sqlPath

### Community 20 - "Seed Data Module"
Cohesion: 0.40
Nodes (3): ALL_FILMS, COLLECTIONS, sql

### Community 21 - "Media Proxy Route"
Cohesion: 0.60
Nodes (4): ALLOWED_HOST, GET(), proxifyUrl(), rewritePlaylist()

## Knowledge Gaps
- **203 isolated node(s):** `Tab`, `SourceItem`, `NAV_ITEMS`, `WatchHistoryEntry`, `inputStyle` (+198 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Multi-step Upload Wizard` connect `Design System` to `Wizard Edit Steps`, `Release & RLS Smoke Tests`?**
  _High betweenness centrality (0.260) - this node is a cross-community bridge._
- **Why does `Transcode Pipeline (HLS Ladder)` connect `Design System` to `Clip Ingest Tooling`?**
  _High betweenness centrality (0.209) - this node is a cross-community bridge._
- **Why does `swapStaged()` connect `Clip Ingest Tooling` to `Design System`?**
  _High betweenness centrality (0.111) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `getAllFilms()` (e.g. with `enrichFallback()` and `mapRowToFilm()`) actually correct?**
  _`getAllFilms()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Tab`, `SourceItem`, `NAV_ITEMS` to the rest of the system?**
  _203 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Public Pages & Seed Data` be split into smaller, more focused modules?**
  _Cohesion score 0.060240963855421686 - nodes in this community are weakly interconnected._
- **Should `Wizard Edit Steps` be split into smaller, more focused modules?**
  _Cohesion score 0.05660945498343872 - nodes in this community are weakly interconnected._