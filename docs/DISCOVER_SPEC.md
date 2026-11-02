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
- **Optional note.** `meta.note` on the same row renders under the synopsis.
- If the featured film is not in the public catalogue (unpublished, or a
  `release_at` in the future), the row does not match and the fallback runs —
  a scheduled film can never leak through the front door.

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
| anything else | films | the row's `film_ids`, else a code rule (`discover-continent` → African origin, `discover-newcomers` → debuts, otherwise newest 24) |

- The admin owns `eyebrow`, `meta.note` and visibility; a hidden row just is not
  returned.
- **Gold is not ours to sprinkle.** The gold left rule on a door's note renders
  only when that row sets `meta.accent === 'gold'` — one door today
  (*The Continent*), consistent with DESIGN.md's one-per-screen rule.
- Rows with nothing to show are dropped rather than rendered empty.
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

**Admin → Content → Discover** (`DiscoverEditor` → `RowsEditor` with
`featured`):

- A **Front door** block at the top: `FilmSearchInput` over the full catalogue
  (search + pick), with **Clear** once a film is chosen. The block explains the
  fallback in place.
- The rows below it, in order, with add / reorder / visibility / delete.
- `Save all` writes the featured row at `sort_order = 0` (or deletes it when
  cleared) in the same call as the rows, and invalidates the section cache so
  `/browse` reflects the change on the next load.
- Copy states which shapes are code-owned and therefore not editable here: the
  *In the company of…* rail and the ways-in lenses.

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
