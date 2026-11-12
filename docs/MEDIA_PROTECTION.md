# Media Protection

Film bytes leave Arthouse through exactly one path: a Cloudflare Worker that
verifies a signed playback token, resolves the object by key, and streams it out
of a **private** R2 bucket. Nothing else can read `cmaf/`.

This document is the contract: token format, Worker routes, the rollout order,
the free-tier ceiling, and what this does *not* protect against.

Status: **Phase 28 done — deployed and cut over.** The Worker is live at
`https://arthouse-media.arthouseke.workers.dev`, `MEDIA_ORIGIN` points at it, and
the R2 bucket's public (`r2.dev`) access is **disabled** — that host returns 401
for every key, including packaged ladders and original sources. See
[Rollout](#7-rollout) for what was done and in what order.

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

### CORS is a delivery precondition

CORS is an allowlist (`MEDIA_ALLOWED_ORIGINS`), not `*`. `OPTIONS` is answered for
the player's preflight. Only `GET`/`HEAD` are accepted.

An origin missing from that list is **not** a 401 and does not look like one. The
Worker simply omits `access-control-allow-origin`, the browser discards a response
that was otherwise a 200, and Shaka reports:

```
Error 1002  severity 2  category 1 (NETWORK)  data[2] === 0
```

`data[2] === 0` ("no HTTP status") is the signature to recognise. Every error the
Worker *does* answer — 400, 401, 403, 404, 405 — carries the CORS headers, so a
real status number means a token or key problem, and `0` means the origin was
refused. The manifest itself is fine in that case; a direct navigation to the URL
(a navigation, not a fetch) renders the playlist, which is a quick way to prove it.

`MEDIA_DEV_ORIGIN_PATTERN` exists because the dev machine is reached by LAN
address as well as localhost, and that address changes with DHCP — an explicit
list alone breaks playback every time it does. Any origin matching the pattern
(private-network host on `:3000`) is echoed in addition to the list.

**Remove it before launch** (set it to `""`), and add the real domain to
`MEDIA_ALLOWED_ORIGINS`. It is a development convenience, not the auth boundary:
the HMAC token is, and `/api/media/token` is same-origin only, so a third-party
page cannot mint a token to hand to this Worker.

### The Origin gate

Content routes (`/p/`, `/s/`, `/k/`) require a request that presents an allowed
`Origin`. `/health` does not — it answers probes that have none.

The reason is not CORS. A browser playing the film makes a CORS fetch, so it
**always** sends `Origin`. A download manager pointed at the same URL fetches it
itself and sends none. Refusing the second costs real playback nothing (every hop
was verified to carry the header) and turns "paste the URL into IDM" into "write
a client that sets a header".

- Origin present and allowed → served.
- Origin present but not allowed → `403`, and deliberately **not** echoed, so a
  hostile page learns nothing.
- Origin absent → `403`, **unless** the token's signed `u` claim is `server`.

That exception is the film page's meta strip. `getDeliverySpecs` parses the
film's own master playlist on the server — no browser, therefore no `Origin` — and
Next already marks exactly those tokens `u: 'server'`. The claim is inside the
HMAC, so it cannot be forged without the signing secret, and those tokens live
120 s.

**What it does and does not buy.** It stops the default non-browser client: `curl`,
a download manager, a scraped manifest. It does **not** stop a client that sets an
`Origin` header — that is a five-line script, and only DRM (Phase 31, out of scope)
would actually close it. The token remains the auth boundary; the gate only
narrows who bothers to present one. It also does nothing about a download manager
*offering* to download: that popup is the client's own browser integration firing
on sight of the URL, before any request is refused. Silence it at the source (add
the site to IDM's "sites that should not be intercepted"), not here.

One side effect, so nobody re-learns it the hard way: the diagnostic from the CORS
section above — *open the URL in a browser tab and see if it renders* — now returns
`403`. A top-level navigation is a no-`Origin` GET, so the gate refuses it. That is
the gate working, not a regression; to fetch a manifest by hand, send an allowed
`Origin`.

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

The order is load-bearing. Doing (4) before (2) takes the site down. **All five
steps below are done** — the sequence is kept as the record of how the cutover
happened and as the order to follow if it ever has to be repeated.

1. **Deploy the Worker with the bucket still public.** ✅
   `cd workers/media && npx wrangler deploy` → version
   `9f3fd147-7114-4432-bd0e-2d65b97138b8`, bindings `MEDIA` → `arthouse-media`,
   `MEDIA_ALLOWED_ORIGINS` = localhost + `127.0.0.1` (+ the LAN address) and
   `MEDIA_DEV_ORIGIN_PATTERN` covering private-network `:3000` origins (see
   [CORS](#cors-is-a-delivery-precondition)), observability on. Secrets set with
   `wrangler secret bulk` from `.env.local`
   (`MEDIA_SIGNING_SECRET`, `MEDIA_KEY_MASTER`) — the values were never printed.
   `GET /health` OK; a real ladder fetched through `/p/…` came back rewritten with
   no `r2.dev` in it.

2. **Cut the app over.** ✅ `MEDIA_ORIGIN` is set in `.env.local` to the deployed
   origin. Every player now resolves its URL from `/api/media/token`.

3. **Verify playback.** ✅ Published film, restart-with-private-bucket, audio track
   switch mid-film, subtitles — see [Verification](#10-verification).

4. **Make the bucket private.** ✅ `npx wrangler r2 bucket dev-url disable
   arthouse-media`. Only now is the hole actually closed. Cache-busted probes
   return **401** for `master.m3u8`, `seg_1.m4s` **and `sources/<film>/source.mkv`**
   — that last one matters, because the original upload was publicly readable
   under the old bucket and was the worst part of the leak.

5. **Backfill.** N/A — see the correction below.

### Two corrections to what this document used to claim

- **There is nothing to backfill.** The old text said "the 287 existing films stay
  plaintext". In fact **one film of 287 has any media at all** — at cutover that
  was film 636 (*Canary Clip*, job 49); it was deleted on 2026-11-12 and the one
  playable row is now film 645 (*Canry Clip*, job 55). The rest of the catalogue
  is metadata-only. "New uploads only" for Phase 30 is therefore the whole
  library, not a 1-in-287 wait.
- **`R2_PUBLIC_URL` must not be deleted.** It is no longer a delivery path, but
  the transcoder uses it as a **key prefix** — `scripts/worker.mjs` strips
  `${R2_PUBLIC_URL}/` and reads the object over the S3 API — and
  `uploadServer.ts` builds stored source pointers from it. Removing it breaks
  ingestion.

### The bridge, and what it no longer bridges to

`MEDIA_ORIGIN` unset is still the bridge in code: `fetchMediaEntry()` falls back to
the stored public URL. With the bucket private that URL now 401s, so the bridge is
**no longer a working path** — `MEDIA_ORIGIN` is required in every environment
that serves video, including previews. Two answers are deliberately not bridged —
`401` and `404` — because handing either one a legacy public URL would reopen the
hole the token endpoint exists to close.

### Edge cache

URLs fetched from `r2.dev` *before* the switch can still be served from
Cloudflare's edge cache for a short window. A plain request may look like it still
works; a **cache-busted** request is the honest test and is what was used above.

### Legacy path removed

`/api/media/route.ts`, `/api/media/[...rest]/route.ts` and `toProxyUrl` in
`useShakaPlayer.ts` are deleted — with the bucket private and every film delivered
through the Worker they had nothing left to do. `/api/media/token` and
`/api/media/approve-downgrade` remain.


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
- **Not a wall against a header.** The Origin gate (§ 4) refuses non-browser
  clients that send no `Origin`, which is every off-the-shelf download manager.
  A script that sets `Origin: http://localhost:3000` walks straight through it.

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

### Against the deployed Worker

| suite | result | what it covered |
|---|---|---|
| live fetch | **17/17** | `/health`; no-token 401; wrong-secret 401; a film-636 token refused on another film (403); master playlist 200 with `application/vnd.apple.mpegurl` + `private, no-store`; no `r2.dev` host in the rewritten body; every URI attribute points at the Worker; a child playlist served on a freshly minted token; 36 segments; `Range` → 206 with exactly the requested 1024 bytes; `video/mp4`; `accept-ranges: bytes`; a `seg` token refused on a playlist route (401) |
| CORS | **12/12** | preflight 204; origin echoed rather than `*`; `range` allowed; `content-range` exposed; 206 carries `access-control-allow-origin`; a foreign origin gets `null`; `POST` 405 |
| CORS by origin | **10/10 + 6/6 chain** | localhost, `127.0.0.1`, the LAN address, an earlier LAN address and `10.0.0.7` all echo; a `:4000` origin and a foreign `https://` origin get none; a no-token **401** still carries the header so the browser can read the rejection; then master → variant playlist → rendition playlist → `Range` segment (`206`, `content-range` exposed) with the header present at every hop |
| Origin gate | **27/27** | no `Origin` → `403` on `/p/`, `/s/` and `/k/`; `https://evil.example`, a `:4000` origin and `null` → `403`; the LAN origin → `200` + echo; the whole chain (master → variant → rendition → `Range` segment `206`, `content-range` exposed) unaffected; `HEAD` unaffected; a no-token `401` and a film-mismatch `403` still reachable, so the gate did not swallow the route's own refusals; `/health` open with no origin; `POST` `405`; a signed `u:'server'` token allowed with **no** `Origin` (the film page's specs), a member token refused, and a forged `server` claim refused |
| app side | **8/8** | a stored `r2.dev` ladder mints a Worker URL with no `r2.dev` host; path shape `/p/636/49/master.m3u8` preserved; non-ladder URLs are not minted; `legacyPublicUrl` round-trips; the minted URL is accepted by the live Worker; anonymous token request 401; a missing film 401s **identically** to a film that isn't yours |
| browser playback | pass | throwaway member played film 636 to 141.5 s of 141.48 s — **100 requests, 8 playlists + 64 segments, all on `workers.dev`, 0 to `r2.dev`, 0 failures**; audio switched Stereo → 5.1 at 1:40 into the film (`ah_audio = zxx|5`) with no error; 13 subtitle cues displaying |
| after the bucket went private | pass | same film reloaded: duration 141.48, `readyState` 4, no player error, 14 Worker requests, 0 `r2.dev`, 0 failures |

Commands:

```powershell
npx tsc -p workers/media/tsconfig.json --noEmit   # Worker types
npx tsc --noEmit                                  # app types (workers excluded)
cd workers/media; npx wrangler deploy
npx wrangler tail arthouse-media                  # live Worker logs
```

`workers` is excluded from the root `tsconfig.json` on purpose: it targets
`@cloudflare/workers-types`, not DOM + Node.
