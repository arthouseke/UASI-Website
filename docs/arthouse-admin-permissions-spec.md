# Admin Permissions Spec

## Context
Admin was originally modeled as a single `is_admin` boolean — anyone with
it saw everything: Content, Trust & Standards, People, Money, all of it.
That's the same flaw the original Creator/Admin hierarchy had, one layer
deeper: a single flag that's all-or-nothing. This spec replaces it with
per-item granular permissions, mapped directly to Admin's five-category
IA.

## 1. Permission keys — one per nav destination, not one per category

```
overview.dashboard
overview.analytics
content.hero_landing
content.homepage_sections
content.collections
content.films
content.first_draft
trust.standards
trust.submissions
trust.trust_safety
people.creators
people.users
money.payouts
```

Thirteen keys. Categories (Content, Trust & Standards, People, Money,
Overview) are **pure navigation grouping**, not permission boundaries. A
person can hold any subset of these, in any combination — e.g. exactly
`content.first_draft` and nothing else for a writer, or exactly
`money.payouts` and nothing else for a CFO-type hire. `overview.analytics`
is deliberately separate from `overview.dashboard`: the action-first
dashboard can be granted without exposing the full platform analytics
surface, and vice versa.

## 2. `super_admin` — separate flag, automatic bypass

- Not "all thirteen keys checked." A distinct flag on the user record.
- **Automatic bypass:** a `super_admin` sees every page without needing
  individual `admin_permissions` rows. Simpler, and avoids the failure
  mode where a super_admin's own account gets edited into an accidentally
  partial view of their own platform.
- **Only `super_admin` can grant or revoke any permission for any user,
  including other super_admins.** This authority is not itself a
  grantable permission — see Section 6.
- Holding all thirteen individual keys is explicitly **not** equivalent to
  `super_admin` and does not confer the ability to manage anyone else's
  access.

## 3. Data model

- `admin_permissions(user_id, permission_key)` — many-to-many. Adding a
  new admin page later means adding a new `permission_key` value, not a
  schema migration.
- `super_admin` stays a single boolean/flag on the user record, separate
  from this table — never represented as "all keys present."
- The old standalone `is_admin` boolean is retired. "Can this account
  reach `/admin` at all" is now derived: `super_admin === true` OR at
  least one row exists in `admin_permissions` for that user. No second
  flag to keep in sync with the permissions table.

## 4. Navigation rendering

- A category header (Content, Trust & Standards, People, Money) renders
  only if the admin holds at least one `permission_key` inside it, or is
  `super_admin`.
- Only the specific granted items render underneath — never a grayed-out
  placeholder for something not granted. Same invisibility rule already
  established for Admin's existence relative to Subscriber/Creator: if
  it's not granted, it isn't there, not disabled-and-visible.
- Overview renders its two destinations independently: Dashboard requires
  `overview.dashboard`, Analytics requires `overview.analytics`. Neither is
  automatically granted alongside the other, or alongside other categories.
- Dashboard action links are filtered server-side by the destination's
  permission. The API returns capability flags, and the UI never renders a
  link to a page the admin cannot open.

## 5. Route guards — supersedes route separation spec §3 for Admin

- `/admin/*` reachable if `super_admin === true` OR the user holds at
  least one `admin_permissions` row. This is the "can they get in at
  all" check — the job `is_admin` used to do alone.
- Each specific `/admin/<page>` route additionally requires its own
  `permission_key` (or `super_admin`). Examples: `/admin/payouts`
  requires `money.payouts`; `/admin/editorial` requires
  `content.first_draft`.
- Both checks are server-side. A person with only `content.first_draft`
  who manually types `/admin/payouts` gets redirected — same "no partial
  content before the redirect" rule as the rest of the route separation
  spec.

## 6. Admin management UI — `super_admin`-exclusive, never a grantable permission

- A screen listing the admin team and letting a `super_admin` grant or
  revoke specific `permission_key`s per person.
- **This capability is never itself a `permission_key`.** If it were,
  holding it would let someone grant themselves anything — the exact
  escalation this whole model exists to prevent. It's inherent to the
  `super_admin` flag only.
- Needs a home in the nav, visible only to `super_admin` — invisible to
  everyone else regardless of what they hold, same as every other
  invisible-unless-granted rule in this system. Proposed placement: its
  own entry, not nested under People — People is creator/subscriber
  support, not platform staff management, and conflating the two risks
  someone with `people.users` mistaking proximity for authority.

## 7. Audit log — now load-bearing, not optional

- Previously listed as out-of-scope (route separation spec §5) when there
  was only one admin and "who did this" was rhetorical. With multiple
  people holding different scoped permissions, it's the only real answer
  to that question.
- Every permission grant/revoke, every payout adjustment, every
  submission approval/rejection: attributed, timestamped, immutable.
- Full field-level design not in this spec — re-prioritized into active
  scope, detailed design still needed.

## 8. Step-up re-authentication — unchanged

- Applies identically regardless of which permissions someone holds.
  Answers "is this really the authenticated human," not "what are they
  allowed to see" — those stay separate questions, per route separation
  spec §4.

## 9. Explicitly not solved by this spec

- Visual/UI design for the Team & Access management screen.
- Full field-level audit log schema (what counts as "audit-worthy" for
  each of the thirteen areas needs enumeration, not just the principle that
  it's in scope now).
