# Arthouse Discover — Page Spec

> Source of truth: `src/app/(main)/browse/page.tsx` (+ `src/components/discover/`).
> If code and this file disagree, this file wins and the code is wrong.

## 1. What this page is for

Discover is the page a member opens when they do not already know what they want.
It exists because the alternative — a ranked feed — is the thing we are not.

The head line is the whole brief in one sentence:

> **Everything here was chosen by a person.**

Everything below it has to keep that sentence true. That is the actual
requirement; the layout is just how it is discharged.

**This is not a catalogue browser.** `/search` is the catalogue: filters, sort,
query, every film. Discover is five shapes, each one a *door* into the library,
and each one ends somewhere real.

## 2. The five shapes, in order

| # | Shape | What it is | Source |
|---|---|---|---|
| 1 | **Front door** | exactly one film, chosen by an admin | `editorial_sections` row `discover-featured` → `meta.featured_film_id` |
| 2 | **In the company of {title}** | the editorial engine seeded by the member's own last-watched film | `recommendFromTaste()` in `src/lib/taste.ts` |
| 3 | **Ways in** | decade · movement · country · debut — narrowing happens *in place* | code-owned, from the catalogue itself |
| 4 | **Editorial doors** | the admin's rows, in their order (collections · new arrivals · the continent · essays) | `editorial_sections` where `placement = 'discover'` |
| 5 | **One film** | a single un-watched film on request, with another | code-owned pool |

The page never renders the same set twice. When the Debut lens arrived it made
the old *Newcomers* door redundant (both rendered `films.filter(isDebut)`
exactly), so that row was removed rather than kept as padding — see § 8.

## 3. The front door

One film at the top, full hero treatment: title, `year · runtime · genre`,
synopsis, **Watch** and **Details**.

- **Chosen by an admin, never by the catalogue.** There is no "first row wins",
  no newest-film-wins, no popularity tiebreak. The pick is stored on its own
  `editorial_sections` row (`key = 'discover-featured'`, `sort_order = 0`,
  `meta.featured_film_id`) and is edited in **Admin → Discover → Front door**.
- **Clearing the pick deletes the row.** A null pick is the *absence* of a
  decision, not content, so `Save all` with nothing chosen removes the row
  instead of persisting `featured_film_id: null`.
- **Fallback when there is no pick** (fresh install, or an admin cleared it):
  the newest Arthouse Original, else the newest release by year. The door is
  never empty, and the fallback is a rule about our own catalogue, not a
  ranking signal.
- **Optional intro paragraph.** `meta.blurb` replaces the film's own copy under
  the title; when it is blank the page falls back to the film's tagline, then its
  synopsis.
- **Optional caption.** `meta.note` renders as a quiet mono apparatus line
  *between* the paragraph and the Watch/Details buttons (`0.08em`, uppercase,
  Smoke). It is deliberately **not** in the paragraph's fallback chain — an admin
  who fills both fields must not print the same sentence twice.
- If the featured film is not in the public catalogue (unpublished, or a
  `release_at` in the future), the row does not match and the fallback runs —
  a scheduled film can never leak through the front door. The admin console warns
  before that happens (see § 9).

## 4. In the company of {title}

Rendered **only when the member has watch history**, and only when the engine
returns at least one meaningful match. It is the same engine contract as Home's
*Based on Your Taste* and the film page's Suggested rail
(`docs/RECOMMENDATIONS.md`), so:

- seeds are the member's own history, weighted by recency × completion;
- matches are **relations** (director, writer, curated collection, cast, genre,
  movement…) — never play counts, completion, earnings, recency-as-popularity,
  or any per-film boost field;
- a candidate whose only relation is decade/country/language does not qualify;
- the label names the member's last-watched film — *In the company of Aftersun* —
  instead of claiming a psychology ("Because you watched…");
- **cards carry no reason captions**; posters, titles and years only.

## 5. Ways in (the lenses)

Four code-owned lenses, in this order: **Decade · Movement · Country · Debut**.
They are computed from the catalogue on every render, so they cannot drift from
the library and an admin never has to maintain them.

- The tab strip is a real `role="tablist"`: `ArrowLeft` / `ArrowRight` (wrapping),
  `Home` / `End`; selection, focus and `aria-labelledby` move together.
- The panel shows **the values** of the active lens as count chips
  (`2010s 65`, `2000s 59`, …) sorted by size, then one `Rail` of the selected
  value — so picking a lens narrows the page *here*, it does not navigate.
- A lens with no values does not render (a catalogue with no debuts has no
  Debut tab). Changing tabs resets the chip to that lens's first value.
- The panel is a `Rail`, not a 65-card grid: a lens value can hold half the
  library, and flooding the page defeats the point of a door.

## 6. Editorial doors

Every `editorial_sections` row with `placement = 'discover'` (excluding the front
door row) renders in `sort_order`. Three kinds, decided by `key`:

| key | kind | content |
|---|---|---|
| `discover-collections` | collections | the collection cards |
| `discover-first-draft` | essays | articles that lead to a film |
| `discover-new-arrivals` | films | `film_ids` if hand-picked, else the 24 most recently published |
| `discover-continent` | films | `film_ids` if hand-picked, else African origin |
| anything else | films | `film_ids` — **and nothing else** |

- **The rules live in one module** (`src/lib/discoverRules.ts`): `doorKind()`,
  `buildDoorPool()` and `resolveDoorFilms()`. The page and the admin console both
  call it, so an admin preview cannot disagree with what renders.
- **A hand-picked list always wins.** "Pick these myself" copies the resolved set
  into `film_ids`; "Reset to rule" clears it. `film_ids.length > 0` *is* the mode,
  so no column was added.
- **An empty door is dropped, never back-filled.** This used to fall through to
  the newest 24, so a newly added row silently became a second New Arrivals rail
  — the duplicate-set failure § 8 forbids, reachable in three clicks.
- **`discover-newcomers` is retired.** It resolved to `films.filter(isDebut)`,
  identical to the Debut lens, so it could only ever duplicate a set already on
  the page. A row with that key now resolves curated-only.
- The admin owns `eyebrow`, `meta.note` and visibility; a hidden row just is not
  returned. The page prints `eyebrow || title`, so the console's field is named
  "Label on the page" rather than "Title".
- **Gold is not ours to sprinkle.** The gold left rule on a door renders only
  when that row sets `meta.accent === 'gold'` — consistent with DESIGN.md's
  one-per-screen rule, which the console enforces structurally: the accent is a
  single page-level select, not a toggle per card.
- With **no** `discover` rows at all, `DEFAULT_DOORS` renders the four built-in
  doors (a fresh install must still be a page). Editorial rows are content the
  admin owns, so nothing re-seeds them — see `docs/PLAN.md` Phase 25.

## 7. One film, and the rails

**One film** is a single un-watched film from the catalogue with **Watch**,
**Details** and **Another**. The pool excludes everything in the member's
`watch_history` (falling back to the whole catalogue only when nothing is left),
the pick happens in the click handler — never during render, so SSR and hydration
cannot disagree — and the change is announced through `aria-live="polite"`.

**Every rail is finite and every rail ends in place** (`Rail.tsx`):

- `Rail` shows `limit` cards horizontally; `See all N` swaps the same cards into
  a wrapped grid **in the same slot** (no navigation, no modal), and
  `Show less` collapses it.
- The scroller is keyboard-scrollable and labelled: `tabIndex={0}`,
  `role="group"`, `aria-label="<row name> — use the arrow keys to scroll"`;
  `ArrowLeft` / `ArrowRight` step a card, `PageUp` / `PageDown` step three,
  `Home` / `End` jump to the ends.
- The toggle reports state truthfully: `aria-expanded` + `aria-controls` pointing
  at the same container id in both states.
- **No `View all →` into `/search`.** The old page had five of them and four
  promised filters that search cannot express. Discover ships **zero** `/search`
  links.

## 8. What this page never does

- **No engagement ranking of any kind.** Nothing on the page orders by plays,
  watch time, completion, earnings or "trending".
- **No infinite scroll and no auto-advancing carousels.** Every row is bounded
  and every row can be seen in full on demand.
- **No dead ends.** Every card links to a film; every collection to its drill
  view (`?collection=<slug>`); every essay to the film it leads to.
- **No per-card explanation.** The engine's reason stays computed (it is the
  audit trail) but is not rendered as a caption.
- **No duplicate sets.** Rows are content, and content that renders the same six
  films twice is padding.
- **No blue as decoration.** Card corners stay flat; the only interaction
  signature is the global Blue `:focus-visible` ring plus a hairline border.

## 9. Admin surface

**Admin → Content → Discover** (`src/components/admin/discover/`).

The console is shaped like the page, top to bottom, because the previous surface
was the Homepage editor with a `featured` flag: it exposed controls `/browse`
never reads (Title, Curated/Algorithm, `section_type`) and hid the ones it does
(which films a door renders, the gold rule, the front-door caption).

**What the admin owns looks like a container; what code owns looks like a
statement:**

1. **Front door** — poster (2:3), title, `year · runtime · genres`, a film
   picker, **Intro paragraph** (`meta.blurb`), **Caption** (`meta.note`) and
   **Clear**. Under the fields a readout states which copy the page will print
   (`your intro paragraph` / `the film's tagline` / `the film's synopsis`), and a
   warning appears when the pick is a draft or a scheduled film, naming the film
   the page falls back to.
2. **In the company of {title}** — code-owned statement.
3. **Ways in** — code-owned statement with live catalogue counts (top decades,
   movements, countries, debuts).
4. **Your doors** — one card per door: label, note, `LIVE`/`HIDDEN`, up/down,
   delete, and its real content (a poster strip for films, name+count chips for
   collections, title chips for essays). Rule-driven doors state the rule in
   words and offer **Pick these myself**; hand-picked ones offer **Reset to
   rule**. Picked films that are not publicly visible are flagged inline — they
   will not appear.
5. **If you only watch one** — code-owned statement.

- **Gold** is one page-level control (`Gold accent: [None ▾]`). Choosing a door
  moves the rule; the chosen door shows the gold left rule and a `GOLD` tag.
- **Save model:** the panel holds a draft against a loaded baseline. The sticky
  bar appears only when something differs (`N unsaved changes` · Discard · Save)
  and `beforeunload` guards the tab while dirty. `Discard` reloads; nothing is
  written until `Save`.
- **One save** upserts every door (existing ids kept, `sort_order` rewritten),
  deletes removed rows and deletes the front-door row when cleared, then calls
  `clearCache()` so `/browse` reflects it. Deletes use `.select('id')` so a
  0-row delete cannot masquerade as success.
- **Blocking validation:** a door with no label, or a films door that would
  resolve to nothing, cannot be saved — the error renders on that card. An empty
  door is never persisted as a duplicate rail.
- **Empty state is honest:** with zero `discover` rows the panel offers the four
  `DEFAULT_DOORS` as **Create these four doors**, and says that deleting every
  door restores the built-ins rather than emptying the page.
- Counts and previews are taken from `status in ('published','public')` **and**
  a released `release_at`, i.e. the set the public read returns, not the wider
  admin list.

## 10. Accessibility — measured, not assumed

Measured in the Review pane at 364×873 on `/browse` (signed-in viewer):

| Check | Result |
|---|---|
| Contrast (computed, alpha-blended over Void) | 123 text nodes — **0 failures** |
| Pointer/touch targets | 55 controls — **0 under 24×24** |
| Page horizontal scroll | none (rails scroll, the page does not) |
| Lens tablist | arrows/Home/End move focus **and** selection **and** `aria-labelledby` |
| `See all N` | `aria-expanded` false → true, 10-card grid in place, `Show less` restores |
| Rail keyboard | ArrowRight/Left, PageDown/Up, Home/End all verified against `scrollBy`/`scrollTo` |
| One film | `Another` cycles un-watched films, live region announces, links follow |
| `/search` links in main | **0** |

**Not measured:** 390×844 and 1440×900 (the Review pane is locked at 364×873 and
screenshots fail), so the desktop wall grid is code-reviewed only.

## 11. Related

- `docs/RECOMMENDATIONS.md` — the engine contract behind § 4.
- `docs/arthouse-homepage-spec.md` — Home, the page for members who *do* know.
- `docs/DESIGN.md` — the visual system this page is held to.
