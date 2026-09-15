# Creator Onboarding Spec

The bridge between "clicked Join as a Creator" and landing in Studio for
the first time. One screen: a creator flicks on the account and lands in
Studio ready for their first film. Payout set-up is deferred — it is a
checkpoint before the first payout, never a gate in front of the product.

> **Change from the earlier draft (2026-09-12):** the draft previously made
> required setup "genuinely blocking" (payout + agreement before Studio). The
> product owner chose the playbook-aligned path: get creators to the aha — their
> first film — immediately; payout + agreement become a checkpoint before the
> first payout. This supersedes the blocking Step 3. Decision logged in
> `docs/PLAN.md`.

## The screen — as few steps as the job allows

**1. Account.** If already a Subscriber (the common case, since it is one
login per the locked role model), this is just setting `is_creator = true`
on the existing account — never a fresh signup form re-asking for
information already on file. This is the one real action.

**2. The aha.** On success, "You're in — go start your first film":
Enter Studio → their first upload. The deal band and payout set-up below
are optional, presented as collapsible sections.

**3. The deal, briefly (optional).** One money-moment: the published rate
(KSh 45/qualifying view), no payout minimum, Standards not gatekeepers.
Three or four facts, not a document.

**4. Payout set-up (optional, deferred).** Same fields as Settings — fill
them in here directly now, or in Studio → Settings later. **Not a gate.**
The Creator Agreement acceptance is still under legal review; it is needed
before the first payout, not before the first upload.

**5. Land in Studio** — the aha: their first film / the empty tray.

## Design notes

- Onboarding is a calm Void setup surface (utility stays at rest); it does
  not carry the landing page's aurora.
- Returning creators never see this screen — `/create` redirects anyone
  who is already a creator straight to `/studio`.
- Do not show the intro twice: a creator who has already activated goes
  straight into the product.
