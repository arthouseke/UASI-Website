# Surface Separation — Implementation Spec

## Context
Arthouse has three user-facing surfaces: Subscriber, Creator, Admin. Studio
access is a single boolean flag on the user profile: `is_creator`.
Subscriber access is implicit for every account. Admin access is no longer
a single flag — see `arthouse-admin-permissions-spec.md` for the full
per-item permission model that replaced the original `is_admin` boolean.
Each surface is its own isolated route/layout tree — none of the three
share header, nav, or chrome components with either of the others. This
spec covers that separation, with Admin held to a stricter rule: it is
never reachable through any in-app link, button, or menu, regardless of
the user's flags or permissions.

## 1. Route structure

- **Subscriber** — the main app. Default landing surface for every
  authenticated user, regardless of `is_creator` or `is_admin`.
- **Creator** — isolated route segment, e.g. `/studio` (placeholder name,
  swap if you have a better one). Own layout tree.
- **Admin** — isolated route segment, `/admin`. Own layout tree.
- No route tree renders another surface's header, nav, or shell components,
  even conditionally. Each is a distinct layout, not a shared shell with
  role-based branches inside it.
- Do not create separate subdomains or deployments for this pass. Route-
  level isolation in the same app is the correct scope right now.

## 2. Cross-linking rules — this is the part that matters most

- **From Subscriber:** if `is_creator` is true, show a "Switch to Studio"
  entry point in the profile menu. If the user has any admin access
  (`super_admin`, or at least one granted permission — see permissions
  spec), show **nothing** — no link, no menu item, no visual
  acknowledgment that admin exists. This holds regardless of what
  combination of Studio access and admin permissions a user has.
- **From Creator:** may link back to Subscriber (e.g. "Back to browsing").
  Must never link to Admin, regardless of admin permissions held.
- **Admin has zero inbound links from either other surface.** The only way
  in is direct navigation to `/admin` — typed, bookmarked, or shared
  out-of-band (Slack, email). It is not discoverable by clicking around the
  product.

## 3. Access guards

- Every request to `/studio/*` checks `is_creator === true`, server-side.
- Every request to `/admin/*` checks `super_admin === true` OR at least
  one row exists in `admin_permissions` for that user — see permissions
  spec §5 for the full model, including the additional per-page
  permission check each specific `/admin/<page>` route requires beyond
  this baseline "can they get in at all" check.
- Client-side hiding is not sufficient for either — these are server-side
  checks (middleware or server component/route handler).
- On failure, redirect to the Subscriber home. Do not render any partial
  content from the gated surface before the redirect fires.

## 4. Step-up re-authentication (Admin only)

- Because there is no in-app click to gate this on (per Section 2, entry
  is always direct URL navigation), the step-up check triggers purely from
  hitting `/admin` itself — first entry per session.
- Require re-entry of password or a PIN before rendering any admin screen.
- Gate real verification behind an environment flag:
  - **Development:** the step-up screen still renders, but verification
    auto-passes or accepts a fixed dummy code.
  - **Production:** verification is real and required every time.
- This is separate from the Section 3 access guard. Section 3 answers "is
  this account allowed here at all." This answers "did a human just
  confirm it's really them, right now."

## 5. Explicitly out of scope for this pass

- Shorter/separate session timeout for admin vs. subscriber sessions.
- Separate subdomain or infrastructure split.

Audit logging is **no longer out of scope** — see permissions spec §7. It
was fine to defer when there was one undifferentiated admin flag; it
became load-bearing the moment admin access became scoped per person.

## Acceptance check

- No trace of Admin — no link, no menu item, no route hint — appears
  anywhere in the Subscriber or Creator UI, for any combination of Studio
  access and admin permissions.
- Manually navigating to `/admin` with no `super_admin` flag and zero
  granted permissions redirects home before any admin content is visible.
- Manually navigating to `/admin` with at least one granted permission (or
  `super_admin`) shows the step-up screen before any admin content is
  visible — with no prior in-app click required to trigger it.
- Manually navigating to a specific `/admin/<page>` without that page's
  required `permission_key` (and without `super_admin`) redirects home,
  even if the account can reach `/admin` generally via a different
  permission.
- The admin nav shows only the categories and items a given account
  actually holds permissions for — never a grayed-out item for something
  ungranted.
- The Team & Access management screen (permissions spec §6) is reachable
  only by `super_admin` accounts — invisible to every other admin,
  regardless of how many individual permissions they hold.
- Manually navigating to `/studio` as a non-creator account redirects home
  before any creator content is visible.
