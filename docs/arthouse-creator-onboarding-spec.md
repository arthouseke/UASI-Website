# Creator Onboarding Spec

The bridge between "clicked Join as a Creator" and landing in Studio for
the first time. Doesn't exist today — every Studio page designed so far
assumes an already-onboarded creator with payout details and an accepted
agreement already on file.

## Steps — kept to as few as the real requirements allow

**1. Account.** If already a Subscriber (the common case, since it's one
login per the locked role model), this is just setting `is_creator =
true` on the existing account — never a fresh signup form re-asking for
information already on file.

**2. The deal, briefly.** One page, not a multi-screen wizard — condensed
from the Creator Earnings brief, not a re-explanation: the published
rate (KSh 45/qualifying view), no payout minimum, Standards not
gatekeepers. Three or four facts, not a document.

**3. Required setup — genuinely blocking, not optional.** Can't be
skipped past, because upload literally can't function without it:
- Payout method + details (same fields as Settings — fill them here
  directly rather than sending someone to hunt for Settings separately).
- Creator Agreement acceptance. **Real dependency, not a formality:** the
  Agreement is still a draft pending legal review (decisions log). This
  step cannot go live until that document is finalized — onboarding is
  now the second thing (after Settings) blocked on it existing for real.

**4. Land in Studio** — Overview, or straight into the Upload wizard if
they came here specifically to upload.

## Open question

Whether step 2 and step 3 should be one page or two — leaning one
(matches the whole platform's "straight to the point" instinct), but
flagging rather than deciding unilaterally, since step 3 has real legal
weight (agreement acceptance) that step 2 doesn't.
