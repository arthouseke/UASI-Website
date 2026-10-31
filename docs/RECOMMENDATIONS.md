# Arthouse Recommendations — Engine Contract

> Source of truth: `src/lib/taste.ts`. This document states the rules the engine
> is allowed to follow. If code and this file disagree, the file wins and the
> code is wrong.

## 1. What this is

Arthouse recommends films **from its own record of them**. Two surfaces consume
one engine:

| Surface | Entry point | Seed | Where it renders |
| --- | --- | --- | --- |
| Film page → *Suggested* | `recommendForFilm()` | the film being read | `SuggestedRail` under the Suggested tab |
| Home → *Based on Your Taste* | `recommendFromTaste()` | the member's watch history | the dashboard row directly after Continue Watching |

Both return `ScoredFilm[]`: the film, a score, a 0–1 confidence, and **one
plain-language reason** (`Same director · Kelly Reichardt`, `Shares 3 genres`).
The reason is the engine's audit trail: it is what the tests assert and what a
human reads when checking why a film scored, and it is available to any future
surface. It is **not rendered as a caption** — the rails show posters, titles and
years only, because a one-line explanation under every card turned an editorial
row into a debug readout. On the film page the auditable claim is still made
once, by the Suggested rail's own explainer; it is not repeated per card. The
dashboard's taste row goes further and carries no standing hint either — the
former "Shared directors, writers, collections and genres — never watch counts"
line was removed as over-explanation. What the engine excludes is a guarantee
(§ 2), not caption copy.

## 2. What this is not

This engine deliberately has none of the machinery of a feed:

- **No engagement inputs.** Views, play counts, watch minutes, completion,
  earnings, click-through, likes, saves and search volume are never read.
  A film cannot climb by being watched.
- **No boost field.** There is no per-film weight, pin, priority, order, "editor's
  pick" flag or paid placement anywhere in the schema or the engine. An admin can
  curate a *collection* (a relation many films share) but cannot push one film.
  Creators have no recommendation surface at all.
- **No behavioural inference.** Nothing is inferred about the member as a person.
  The output is never "because you watched X" as a psychological claim; it is
  "shares a director with X", which is a fact.
- **No recency or freshness scoring.** A 1957 film competes on the same terms as
  a 2026 one.
- **No randomness.** Same inputs, same row, every time (see § 5).

## 3. Signals and weights

Two films are related by the following signals. `a` is the seed, `b` the candidate.

| Signal | Weight | Reason label | Notes |
| --- | --- | --- | --- |
| `series` | 6.0 | `Same series · Dune` | shared title stem **plus** a second tie (§ 4) |
| `director` | 4.0 | `Same director · Kelly Reichardt` | normalised exact match |
| `writer` | 3.0 | `Same writer · Jon Spaihts` | `screenwriters` + crew credits in a writing role |
| `collection` | 3.0 | `Curated together · Neon Noir` | shared curated collection; **one match = full weight** |
| `cast` | 0.6 each, capped 1.8 | `With Timothée Chalamet` | order-insensitive intersection |
| `genres` | 4.0 × Jaccard | `Shares 3 genres` / `Same genre · Drama` | content signal |
| `themes` | 2.5 × Jaccard | `Same theme · Power` | content signal |
| `moods` | 1.5 × Jaccard | `Same mood · Tense` | content signal |
| `movement` | 1.5 | `Same movement · French New Wave` | content signal |
| `decade` | 0.5 | `1990s cinema` | context — tie-breaker only |
| `country` | 0.4 | `Also from Kenya` | context — tie-breaker only |
| `language` | 0.3 | `In French` | context — tie-breaker only |

Caps:

- **`CONTENT_CAP = 5`** — genres + themes + moods + movement together can never
  exceed one director match plus change. Relations outrank tags.
- **`CONTEXT_CAP = 1`** — decade + country + language together can never reach a
  single credit match.
- **`CAST_CAP = 1.8`** — an ensemble cast cannot carry a film on volume.
- **`SCORE_CEILING = 14`** — normalises confidence to 0–1 for the taste row's
  threshold.

## 4. Two guards that stop the obvious failures

**Context alone never qualifies.** A film whose only relation is a shared decade,
country or language is not a recommendation. Both surfaces drop such a candidate
before scoring (`isMeaningful()`). "Also made in the 1990s" is not a reason.

**A shared title stem is not a sequel.** `seriesStem()` strips subtitles, part
markers, roman numerals and trailing digits, so *Dune: Part Two* → `dune` and
*The Godfather Part II* → `the godfather`; then a stem match only counts when the
two films **also** share a director, a writer, or a curated collection. Without
that second tie, *Dune* (1984, David Lynch) would be offered as a sequel to
*Dune* (2021, Denis Villeneuve).

## 5. Determinism and diversity

Sort order is fixed and total: **score desc → curated position asc → year desc →
id asc**. There is no session jitter, no random tie-break, no A/B variant. Two
members with the same history see the same row; the same member reloads into the
same row.

Diversity caps keep a rail from becoming a filmography:

- `maxPerDirector` — 2 (film page and taste row)
- `maxPerSeries` — 2 (film page) / 1 (taste row)

## 6. Tag stuffing is punished

Genre, theme and mood affinity is **Jaccard similarity** — `|A∩B| / |A∪B|`.
Adding tags a film does not earn *lowers* its similarity to every seed. A drama
that lists seven genres scores worse against a drama seed than one that lists
two. Combined with `CONTENT_CAP`, no amount of tagging can beat a single shared
director.

## 7. The taste row

`recommendFromTaste()` turns watch history into weighted seeds:

1. A film below **5%** progress is not evidence of taste and is dropped.
2. Weight = `recency × completion`, where recency decays `1 → 0.35` across the
   history and completion is `0.3 + 0.7 × progress`.
3. The 12 most recent qualifying films are seeds.
4. A candidate's score is the weighted sum across seeds; its **reason** comes
   from the single best-scoring seed, so the audit trail always names one real
   relation instead of averaging into vagueness (not rendered — see § 1).
5. The row only appears when a candidate clears `threshold = 1.5` against its
   best seed. No qualifying candidate ⇒ **no row at all**, rather than a
   filler row of unrelated films.
6. Watched films are never recommended back.

The dashboard fetches `GET /api/watch-history?limit=30` (clamped 1–50) so the
taste row can read deeper than the 10 cards Continue Watching needs.

History is written by playback, never by the browser: `/watch/[id]` reports
watched seconds to `POST /api/studio/playback`, which resolves the member from the
session cookie and calls the service-role `record_watch_progress` RPC (migration
`00050`). `progress` takes `GREATEST(existing, new)`, so rewinding or restarting a
finished film can never lower the bar, and `position_seconds` carries the resume
point — monotonic within one viewing session (the player reports its furthest
second), overwritten by the next session so a deliberate restart is honoured.
`GET /api/watch-history` is read-only on purpose — a client must not be able to
declare its own completion. Until this path existed, nothing in the app wrote the
table and every member's rails were permanently empty.

## 8. Collections are the editorial lever

Curated collections (`collections` + membership) are the one place a human
decides adjacency, and they carry real weight (3.0, plus the deterministic
`curated position` tie-break). Adding a film to *Neon Noir* is an editorial
statement — "these belong together" — not a promotion for that film: every
member of the collection gains the same relation.

## 9. Testing

The engine was verified with a throwaway Node harness (type stripping, no build
step — `taste.ts` is deliberately dependency-free, type-only imports) that ran
23 assertions and passed all of them: series stem derivation, determinism across
repeated calls, a reason on every card, the sequel guard (same title, different
director is *not* labelled "Same series"), anti-stuffing (a padded film loses to
a clean overlap), the context-only guard, engagement independence (inflating
`views`/`earnings` must not change the output), curated-collection behaviour,
the taste-row filters (barely-started films dropped, watched films never
returned, empty history ⇒ no row), and one real `master.m3u8` parse from a
published film. The harness is not committed; any future change to a weight, a
cap or a guard should restore an equivalent check before merging.
