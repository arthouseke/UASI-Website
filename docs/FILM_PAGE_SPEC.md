# Arthouse Film Page — Spec

> Surface: `/film/[slug]` (public), `/people/[id]` (public), the dashboard
> *Based on Your Taste* row. Engine rules live in `docs/RECOMMENDATIONS.md` —
> this document covers the page itself. `docs/DESIGN.md` still wins on any
> visual question.

## 1. Problem this replaces

The film page was wearing three layers of navigation at once:

1. the global `SiteHeader` (Home · Discover · Search · The First Draft),
2. a floating "Back" pill over the hero,
3. the sticky tab bar belonging to the film.

The global header made no sense here — a member reading one film is not
navigating the site, they are inside a film. And the page delivered the least
detail of any surface in the product: no certification, no quality, no audio,
no delivery facts, a three-line cast list, and a Details tab that repeated the
hero's synopsis.

The rebuild gives the page **one bar, one tablist, and a record**.

## 2. FilmPageBar — the page's own chrome

`src/components/film/FilmPageBar.tsx`, height constant `FILM_BAR_HEIGHT = 60`.

| Slot | Content |
| --- | --- |
| Left | `BACK` — a real `<button>` that calls `router.back()`; falls back to `/browse` when there is no history |
| Centre | `ARTHOUSE` wordmark → `/` (labelled "Arthouse home") |
| Right | Profile link (`/profile`, labelled "Your profile") |

- The bar **replaces** `SiteHeader` on this route. It is not hidden, not
  duplicated, and the floating hero Back pill is deleted.
- Behaviour matches the Home header: transparent over the hero at scroll 0;
  solid Void + Smoke hairline past 48px. Same 60px height as `SiteHeader`, so
  the hero padding and the tab bar's `top: FILM_BAR_HEIGHT` stay aligned.
- No other route links, no search, no account menu. The film page is not a
  navigation hub.

## 3. Hero

- Poster wall: `film.hero || film.portrait` at `object-position: center 22%`,
  `brightness(0.46) saturate(0.72)` — full contrast, no blur, no reveal.
- Two scrims: a 100deg Void gradient for the text side and a bottom-up Void
  gradient so the tab bar reads against the image.
- Stack: optional `Arthouse Original` pill → `h1` title (Syne 800) → tagline
  (italic, Newsprint 72%) → **meta strip** → synopsis → `Watch now` (Riso
  primary) + `My List` (secondary).
- Height: 92vh desktop / 86vh mobile, `minHeight: 520`.

### 3a. The meta strip is real per-film data

```
2026 · 2m · PG-13 · 4K · 5.1 · 3 tracks
```

| Slot | Source | Fallback |
| --- | --- | --- |
| Year | `film.year` | — |
| Runtime | `film.runtimeSeconds` (from the probe) → `film.runtime` (minutes) | omitted |
| Ratings | `film.rating` — the distributor's certification | omitted |
| Quality | `delivery.qualityLabel` (parsed from the film's own `master.m3u8`) | `film.resolution` |
| Audio | `audioSummary(delivery)` (e.g. `5.1 · 3 tracks`) | `film.audio` |

Rules:

- **Nothing is invented.** An empty value is dropped from the strip, never
  rendered as `—`.
- **"Ratings" is the certification**, not a member score. There is no
  audience/star rating anywhere in this product; see § 7.
- The manifest is the only truthful quality source for a film that was
  transcoded here (`films.resolution`/`audio` are often NULL for those), and
  the catalogue fields are the only source for a film that was never ingested.
  `delivery.ts` parses `master.m3u8` server-side and caches for 6h, so the page
  pays that cost once.
- Separators are hairline rules in Newsprint 24%; first item is full Newsprint,
  the rest 72%.

## 4. The tablist

```
SUGGESTED · [EXTRAS] · [CAST & CREW] · DETAILS
```

- A real `role="tablist"` (`aria-label="Film sections"`) with `role="tab"`
  buttons, `aria-selected`, `aria-controls`, and roving `tabIndex`
  (selected tab = 0, the rest = −1).
- Keyboard contract: `ArrowRight` / `ArrowLeft` wrap; `Home` / `End` jump to
  the ends. Focus and selection move together (this is a panel switcher, not a
  lazy-loading tab set).
- Sticky at `top: FILM_BAR_HEIGHT`, Void 94% + 12px backdrop blur, Smoke-8%
  hairline. Active state = Newsprint label + a 2px Protest Blue underline inset
  22% from each side (the same active language as the site nav).
- **Tabs are conditional.** `Extras` renders only when there is a trailer or
  extras; `Cast & Crew` only when there are cast or crew rows. No empty tab is
  ever shown as disabled ghost text.
- Each panel is `role="tabpanel"` with `id="film-panel-<key>"` and
  `aria-labelledby="film-tab-<key>"`.
- Panels are capped at 1560px and centred, `26px / 72px` vertical padding, with
  the parent's gutters (20px mobile, 48px desktop).

## 5. Panel: Suggested

`src/components/film/SuggestedRail.tsx`, powered by
`recommendForFilm(film, allFilms, collections, { limit: 10 })`.

- Heading: **If this stayed with you** (mono, 12px, tracked, Riso rule beside
  it).
- Explainer (13px Smoke, max 620px): "Chosen from the library's own record — a
  shared director, writer, curated collection, genre or theme. Watch counts,
  popularity and release dates are not inputs, so nothing can be promoted into
  this row."
- Each card shows **poster, title, year only**. The engine still computes one
  plain-language relation per card (`Same director · Kelly Reichardt`,
  `Shares 3 genres`, `Curated together · Neon Noir`) and it remains the audit
  trail the tests assert, but the rail does not print it — a caption under every
  poster read as a debug readout, not editorial. The claim is made once, by the
  explainer above.
- A card that cannot explain itself does not belong on the rail
  (`isMeaningful()` drops context-only matches — a shared decade/country/language
  is never enough).
- Confidence is shown as a thin rule length, never as a star rating or a
  percentage score.

## 6. Panel: Cast & Crew

`src/components/film/CastCrew.tsx`. Hierarchy first, then the full record.

1. **THE FILM** — Director(s) and Writer(s) (or Studio when there are none),
   as the headline credits.
2. **CAST — n** — the top-billed eight, with character names. The rest sit
   behind a disclosure button that reads `All 18 cast members` →
   `Hide the rest of the cast`, driving `aria-expanded`. Character names keep
   their `(uncredited)` suffix.
3. **CREW — n** — every remaining credit grouped by department in alphabetical
   order (ART, CAMERA, COSTUME & MAKE-UP, DIRECTING, EDITING, MUSIC,
   PRODUCTION, SOUND, WRITING …). Each row leads with the same portrait
   treatment as cast, compressed to list scale: a 30px `radius.md` tile
   (`people.photo_url`), initials in the display face when the People library
   has no photo — which is the common case for older films — then `Name` /
   `Role`. Crew reads at the same rhythm as the cast row above it.
4. **Every name links to `/people/[id]`.** Links keep Newsprint text in all
   states — Protest Blue as 12.5px text on Void is 3.8:1 and fails § 8 — and
   the apparatus voice moves to the underline instead. Every link is
   `inline-flex` with `minHeight: 24`.
5. The crew count is the number of **rows listed**, not the raw roster size
   (director/writer are already promoted into THE FILM).

## 7. Panel: Details — the record

`src/components/film/FilmRecord.tsx`. This is the same grammar as the upload
wizard's Details step: a sticky facts pane beside hairline `label → value`
rows. A member should be able to read this page and the creator's wizard and
recognise one document.

**Facts pane (sticky, 300px):** poster (2:3 or a dashed empty state),
*At a glance* (Year, Runtime, Certification, Quality, Audio, Country, Language,
Type), the go-live line, and the film's collections as chips.

**Record sections** — empty sections are not rendered at all:

| Section | Rows |
| --- | --- |
| Story | Overview, Tagline, Curator's note, Filmmaker's note |
| Credits | Director, Writing, Studio, Movement |
| Release | Original title, Year, Runtime, Certification, Country, Language, Premiered, Streaming from, Added to Arthouse |
| Recognition | Festivals, Awards |
| Classification | Genres, Moods, Themes, Marks (Arthouse Original / Debut feature) |
| Delivery | Best quality, Renditions, Video, Frame rate, Aspect ratio, Colour, Audio, Subtitles, Chapters |

Notes:

- **Certification carries its own explanation in place** — "set by the
  distributor, not scored by members". This is the sentence that keeps
  "Ratings" from becoming an engagement loop.
- **Delivery has two truthful states.** With a parsed manifest the hint reads
  *Measured from this film's own stream* and the rows include renditions
  (`2160p · 1080p · 720p · 480p`), codecs (`HEVC · VP9 · H.264`), frame rate,
  aspect ratio and colour space. Without one the hint reads *From the film's
  catalogue record* and only the catalogue fields render.
- Audio prints the layout count when there is more than one:
  `5.1 · 3 tracks (Stereo · 5.1)`.
- Colour prints `SDR` or `${hdr} HDR` off the manifest's own flags.

## 8. Person pages

`/people/[id]` under the `(main)` shell, public (`/people` is in `proxy.ts`'s
public list).

- Identity: 2:3 portrait or initials, `h1` name, facts (Department, Born, Died,
  From, Also known as), bio, IMDb link.
- `n films on Arthouse · x acting · y crew`.
- **Known for** — up to six films as poster cards (the shared `PosterCard`, no
  caption).
- **Acting** and **Crew** credit lists, each film linking back to
  `/film/[id]` (24px minimum target).
- `people-server.ts` reads with the service role, so it **re-applies the
  public gate**: a credit only counts when its film is public *and* its
  `release_at` has opened. A person page must never leak a draft, a scheduled
  film, or a rejected upload.

## 9. Dashboard: Based on Your Taste

Sits directly after Continue Watching, powered by `recommendFromTaste()` over
`GET /api/watch-history?limit=30`.

- Heading **BASED ON YOUR TASTE**, with the standing hint: *Shared directors,
  writers, collections and genres — never watch counts.*
- Cards reuse `PosterCard` (the same card as Continue Watching and Known for).
  No reason caption — the standing hint above the row is the only explanation,
  and the engine's per-card reason stays an internal audit trail.
- The row renders **only** when a candidate clears the threshold. No filler row
  of unrelated films to fill a grid; no "trending instead" fallback.
- Films below 5% progress are not evidence of taste and never become seeds;
  watched films are never recommended back.

## 10. Non-goals (explicitly rejected)

- No star ratings, member scores, likes, or "X% match" percentages.
- No "because you watched" psychological framing — reasons are facts about the
  record.
- No ranking by views, earnings, recency, or popularity anywhere on the page.
- No per-film promotion field for creators or admins. Collections are the only
  editorial lever, and they lift every member equally (`RECOMMENDATIONS.md` § 8).
- No second global nav on this route, and no new nav item for it.

## 11. Accessibility contract

Verified in-browser, not assumed:

- Contrast: every text node in every panel measured against its blended
  ancestor background — 0 failures at 320×873 (`/film/636`, `/film/288`,
  `/people/10238`, dashboard). Blue is never text below 24px; it stays graphic
  (underline, rule, dot, border).
- Targets: 0 sub-24px interactive elements across the same pass. Person links,
  film-title links and cast disclosures all carry an explicit 24px minimum.
- The tablist is fully operable from the keyboard with visible focus; the tab
  underline is decorative (`aria-hidden`) so the state is announced once, by
  `aria-selected`.
- No horizontal overflow at 320px on any panel.

## 12. Files

| File | Role |
| --- | --- |
| `src/app/film/[slug]/client-page.tsx` | Hero, meta strip, tablist, panels |
| `src/app/film/[slug]/page.tsx` | Server shell; parses delivery specs |
| `src/components/film/FilmPageBar.tsx` | Route-local chrome (`FILM_BAR_HEIGHT = 60`) |
| `src/components/film/SuggestedRail.tsx` | Reason-carrying recommendation rail |
| `src/components/film/PosterCard.tsx` | Shared rail card (Continue Watching / Taste / Known for) |
| `src/components/film/CastCrew.tsx` | Hierarchy + department-grouped credits |
| `src/components/film/FilmRecord.tsx` | The Details record |
| `src/lib/delivery.ts` | `master.m3u8` parser + 6h cache |
| `src/lib/taste.ts` | The engine (`RECOMMENDATIONS.md`) |
| `src/lib/peopleCredits.ts` / `people-server.ts` | Public credit reading + gate |
| `src/app/(main)/people/[id]/page.tsx` | Public person page |
| `src/app/(main)/dashboard/page.tsx` | Continue Watching + taste row |
