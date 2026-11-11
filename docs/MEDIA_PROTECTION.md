# Media Protection

Film bytes leave Arthouse through exactly one path: a Cloudflare Worker that
verifies a signed playback token, resolves the object by key, and streams it out
of a **private** R2 bucket. Nothing else can read `cmaf/`.

This document is the contract: token format, Worker routes, the rollout order,
the free-tier ceiling, and what this does *not* protect against.

Status: **Phase 28** — the code is in place and verified; the Worker is not
deployed and the bucket is still public (see [Rollout](#rollout)).

---

## 1. The problem this closes

The R2 bucket was public at `pub-<hash>.r2.dev`, and packaged ladders live at a
predictable key:

```
cmaf/<filmId>/<jobId>/master.m3u8
```

So any posted film could be fetched anonymously, with no session, no
subscription, and no way to attribute the download. `/api/media` — the Next-side
proxy that existed to fix the fMP4 MIME quirk — had **no auth at all**, because
the middleware matcher excludes `api`, and it answered with
`access-control-allow-origin: *`.

Two consequences worth stating plainly:

- Guessing `filmId` was the only barrier. Film ids are small integers.
- A download manager needs one URL. A public `master.m3u8` is that URL.

## 2. Shape

```
browser ──GET /api/media/token?film=636──► Next (session + release gate)
        ◄──{ url: https://arthouse-media…/p/636/49/master.m3u8?k=…&t=<man> }

browser ──GET that url──────────────────► Worker ──► private R2
        ◄──master playlist, every URI rewritten to the Worker,
           each carrying a freshly minted child token

browser ──GET /s/636/49/1080p_hevc/seg_1.mp4?k=…&t=<seg>──► Worker ──► R2
```

**Next mints only the entry token.** It is the only side that can read the
session cookie and apply the film's public/release gate. The Worker verifies that
token with WebCrypto HMAC and mints its own child tokens while rewriting the
manifest — so the per-segment hot path never calls Supabase and never needs the
Supabase URL or keys.

### Why the Worker proxies every segment

The alternative — presigning object URLs — was measured and rejected:

- Presigning a whole variant playlist needs one SigV4 signature per segment
  (~1,800 for a feature). Workers Free allows **10 ms CPU per invocation**.
- A presigned URL ends in `.m4s`, which Shaka maps to `video/iso.segment`;
  MSE rejects that type. The whole reason the old proxy existed.

Streaming bytes through the Worker costs no CPU, which is why Option A is the one
that fits the free tier.

## 3. Tokens

```
<base64url(payloadJson)>.<base64url(HMAC-SHA256(payloadJson))>
```

| claim | meaning |
|---|---|
| `v` | format version (currently `1`) |
| `s` | `public` \| `owner` — the scope Next already decided |
| `k` | `man` \| `seg` \| `key` — what this token may fetch |
| `u` | member id (or `server` for server-side reads) |
| `f` | film id |
| `j` | transcode job id (immutable per packaged version) |
| `n` | playback session nonce — Phase 29/32 state is keyed by this |
| `e` | expiry, unix seconds |

A token is only valid if the signature verifies **and** the kind matches the
route **and** it has not expired **and** its `f`/`j` match the URL. Kind
confusion is rejected: a `seg` token cannot open a playlist, a `man` token cannot
fetch a segment.

### Lifetimes

| token | minted by | TTL | why |
|---|---|---|---|
| entry (`man`) | Next | 120 s | the leak-relevant one — a URL copied out of the network tab dies quickly and cannot be shared as a working film link |
| child `man` | Worker | segment TTL | an audio or subtitle rendition is fetched the moment the viewer picks it, which can be an hour into the film. A short TTL breaks track switching mid-film. |
| `seg` | Worker | 4 h | a VOD segment is requested continuously for the length of the film |
| `key` | Worker | 4 h | Phase 30 (AES-128) |

The child lifetimes are equal on purpose. Without DRM a segment URL **is** the
content, so a shorter playlist TTL would buy nothing — and it would break real
playback to no benefit.

### Authorization is decided in one place

`src/app/api/media/token/route.ts` is the only authorization decision point:

- `public` — `status IN (published, public)` **and** released
  (`release_at IS NULL OR release_at <= now()`)
- `owner` — the film's `creator_id`, or `super_admin`, or any admin holding
  `content.films`
- otherwise — **404, identical to a missing film**, so film ids cannot be probed

A session is required for *every* scope, including `public`. Playback is a member
action and `/watch/[id]` is already behind the auth proxy.

### Object keys

The object key travels in `?k=` and is authoritative; the URL path is cosmetic.
This matters because a key is not always a filename — `init.mp4` and
`seg_1.m4s` live in different places, and guessing an extension is how you get a
404.

Keys are constrained to `cmaf/<filmId>/<jobId>/` with `..` refused, so a token for
film 636 cannot be redirected at film 287 or at `sources/`. Verified: traversal,
sibling film, and sibling job are all refused.

The path keeps the ladder's own shape (`…/1080p_hevc/seg_1.mp4`): every rendition
contains a `seg_1`, so collapsing to a bare filename would make URLs ambiguous in
logs and unsafe for anything caching on path. `.m4s` is presented as `.mp4` for
the Shaka/MSE reason above; the real name stays in `?k=`.

## 4. Worker routes

| route | auth | serving |
|---|---|---|
| `GET /health` | none | `{ ok, worker }` |
| `GET /p/:film/:job/*` | `man` token | playlist, rewritten; `private, no-store` |
| `GET /s/:film/:job/*` | `seg` token | media object, `Range`-aware, 206 passthrough |
| `GET /k/:film/:job` | `key` token | AES-128 key (Phase 30; 501 today) |

CORS is an allowlist (`MEDIA_ALLOWED_ORIGINS`), not `*`. `OPTIONS` is answered for
the player's preflight. Only `GET`/`HEAD` are accepted.

Files live in `workers/media/src/`:

- `index.ts` — routes, CORS, range passthrough
- `token.ts` — HMAC sign/verify (WebCrypto)
- `rewrite.ts` — HLS + MPD URI rewriters
- `keys.ts` — key containment, `.m4s` → `.mp4`, content types

## 5. What stays public, and why

Trailers and extras are **marketing**. They are served from their own public URLs
and are deliberately not tokenised — half-securing them would add a request to
every page load while protecting exactly the assets we want spread around.

Posters, stills and hero art are catalogue imagery, also public.

## 6. Free-tier ceiling — read this before launch

Workers **Free** is 100,000 requests/day and 10 ms CPU per invocation. Every
segment is a request.

A feature at 4-second segments is roughly **1,800–2,000 requests**, so:

> **≈ 50 full-length viewings per day, account-wide, before the Worker starts
> returning 429.**

That is a real ceiling, not a footnote — it is a handful of viewers, not a
launch. It is accepted *while developing* and is the first thing to upgrade.
Workers Paid is a request-count product; the code needs no change to move.

R2 egress is free, so the constraint is Worker requests, never bandwidth.

## 7. Rollout

The order is load-bearing. Doing (4) before (2) takes the site down.

1. **Deploy the Worker with the bucket still public.**
   `cd workers/media && npx wrangler deploy`, then
   `npx wrangler secret put MEDIA_SIGNING_SECRET` and
   `npx wrangler secret put MEDIA_KEY_MASTER` (same values as `.env.local`).
   Check `GET /health`, then fetch a real ladder through `/p/…` and confirm the
   playlist comes back rewritten with no `r2.dev` in it.

2. **Cut the app over.** Set `MEDIA_ORIGIN=https://arthouse-media.<account>.workers.dev`
   in the app environment. Every player now resolves its URL from
   `/api/media/token`.

3. **Verify playback**, including: a published film, a draft in the wizard
   preview (owner scope), an audio track switch 30 minutes in, and a subtitle
   track. A 401 anywhere means a token kind is wrong, not that auth is broken.

4. **Make the bucket private.** Remove the public R2 access / `r2.dev` route.
   Only now is the hole actually closed.

5. **Backfill.** The 287 existing films stay plaintext and remain playable
   because they are delivered through the same Worker; only the *package* is
   unencrypted until re-encoded (Phase 30). Re-packaging a film produces a new
   `jobId`, so each film flips over independently with no downtime.

`MEDIA_ORIGIN` unset is the bridge: `fetchMediaEntry()` falls back to the stored
public URL so nothing breaks before step 1. Two answers are deliberately **not**
bridged — `401` and `404` — because handing either of those a legacy public URL
would reopen the hole the token endpoint exists to close.

`R2_PUBLIC_URL` and `/api/media` (plus `toProxyUrl` in `useShakaPlayer`) are the
pre-Worker path and become dead code after step 4. Delete them once every film is
re-packaged.

## 8. Secrets

| secret | where | format |
|---|---|---|
| `MEDIA_SIGNING_SECRET` | `.env.local` + Worker | base64url, 32 random bytes |
| `MEDIA_KEY_MASTER` | `.env.local` + Worker | JSON key ring: `{"v1":"<base64 16 bytes>"}` |
| `MEDIA_ORIGIN` | app env only | public Worker origin |

Generate, never paste:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

The master key is a **ring**, not a single value, so rotating a key never bricks
titles encrypted under the previous one — a package names the `v` it used.

`.dev.vars` (local `wrangler dev`) is gitignored.

## 9. What this does not do

Stated plainly so nobody assumes more than is true:

- **No DRM.** Widevine/FairPlay is Phase 31 and is skipped — no distributor has
  been identified or acquired. A determined viewer with devtools can still capture
  segments; they are re-fetchable, not cryptographically bound to a device.
- **Not a watermark.** Nothing identifies which session leaked a file.
- **Not geo-gating.** `distribution_countries` is metadata only; the Worker does
  not read `cf.country`.
- **Not a rate limit.** One session can pull the whole film once, as fast as the
  network allows. Phase 29's durable object is where per-session pacing belongs.
- **No concurrency limit.** Phase 29.

What it *does* do: no anonymous access, no guessable public URL, no working link
you can post, and every fetch attributable to a member id and a playback session
nonce.

## 10. Verification

`workers/media` is a separate bundle, so the token format is **duplicated** in
`src/lib/mediaToken.ts` and `workers/media/src/token.ts`. Any change must land in
both. The duplication is proven harmless rather than assumed: compiling the
Worker and cross-verifying against `node:crypto` produced **28/28** checks —
byte-identical tokens from both implementations, rejection of a wrong secret,
expiry, kind confusion, payload tampering (film 636 → 287) and garbage input, key
containment, and a full rewrite of the real `master.m3u8`, `stream_4.m3u8` and
`master.mpd` for film 636 with no `r2.dev` host surviving and DASH `$Number$`
templates intact.

Commands:

```powershell
npx tsc -p workers/media/tsconfig.json --noEmit   # Worker types
npx tsc --noEmit                                  # app types (workers excluded)
cd workers/media; npx wrangler deploy
```

`workers` is excluded from the root `tsconfig.json` on purpose: it targets
`@cloudflare/workers-types`, not DOM + Node.
