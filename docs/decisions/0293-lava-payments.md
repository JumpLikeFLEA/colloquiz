# 0293 — lava.top is the payment rail (PAY-003, D1)

Owner, 2026-12-07. Issue #369. Plan: "lava.top integration plan — technical
(internal)", https://claude.ai/artifact/SitXA7of8fnreBNzuYfsH8, decision D1.

## Context

`docs/handoff.md` "Payments" (as of 2026-10-07) had two parts:

- a merchant of record (Polar or Paddle) for self-serve sales, parked;
- the first paid course sold outside the app through Patreon or a similar
  service, with access opened by hand (invite links writing `run_enrolments`,
  teacher grants writing `course_entitlements`, `source = 'grant'`).

It also left the Russia-resident gap deliberately unsolved: every merchant of
record blocks sanctioned countries, and Russian-issued cards don't work on
Patreon.

The lava.top plan proposes lava.top instead: buyers pay on lava, the app opens
the course from a confirmed payment, and proceeds are withdrawn in USDT. lava
can take RUB (Russian cards, SBP) as well as EUR and USD (foreign cards,
PayPal, wallets).

## Options laid out (PAY-003, 2026-12-07)

Figures from the plan doc unless marked. "(memory)" figures came from the
model's training data, not a source, and were not checked.

| | lava.top | Merchant of record (Polar / Paddle) | Outside the app (Patreon + manual grants) |
|---|---|---|---|
| Who can pay | RUB buyers in Russia and EUR/USD buyers elsewhere; blocked countries unknown (OPS-056 Q2) | Not Russia-resident buyers (handoff) | Not Russian-issued cards (handoff) |
| VAT and consumer law | The seller: lava is a payment agent, not a merchant of record (assumption until OPS-056) | The merchant of record (handoff) | Patreon collects EU VAT (memory) |
| Fees | 8% per sale, kept on refunds; chargeback fee 0–40 $/€, kept even when won | Paddle ~5% + $0.50, Polar ~4% + $0.40 (memory) | ~8–12% in total (memory) |
| Payout to a Serbian seller | USDT (100 minimum, 15,000/day) or SEPA fallback; eligibility of a Serbian resident unconfirmed (Q1) | Stripe Connect Express (handoff) | Patreon's own payouts (memory, Serbia not checked) |

## Decision

1. **lava.top is the payment rail.** Paddle, Polar and Patreon are removed
   from scope, not parked. The handoff's merchant-of-record route is
   withdrawn.
2. **No rouble payments for now.** Courses are offered in EUR and USD only.
   lava's RUB route (Russian cards, SBP) is kept as a future option, turned on
   only by a later owner decision. Until then a buyer who can pay only with a
   Russian-issued card cannot buy; a Russia-resident buyer with a foreign card
   or PayPal can, unless lava blocks their country (Q2).
3. **The seller carries tax and consumer-law duties.** lava is treated as a
   payment agent, not a merchant of record, until OPS-056 confirms or refutes
   it. EU VAT, the withdrawal right and the checkout consent wording are the
   adviser's (OPS-057, plan D6), before the first real sale.
4. **Manual sales move from Patreon to lava.** Until in-app checkout ships
   (plan Phase 2), a course's "How to join (link)" points at its lava product
   page and the partner opens access with the existing flows (invite links,
   teacher grants), as Patreon sales were (plan Phase 1).
5. **Buyer-side crypto is out of scope.** No lava.top page read so far offers
   it (UNCONFIRMED until OPS-056 Q9). Proceeds are withdrawn in USDT; that is
   the seller's payout, not a buyer's payment method.

Unchanged: Stripe does not support businesses in Serbia; entitlement is still
decided by `_lesson_access_at` and `course_entitlements` (migration 058), and
the app never opens a course on the browser's word.

## Consequences not done in this card

These reference Patreon or RUB and are left for their own cards, not edited
here:

- Board cards created from the plan still mention RUB: OPS-056 (offers in
  RUB, EUR and USD), OPS-057 (sanctions checks on RUB sales), PAY-006 (a
  "Russian card or SBP" checkout choice) and OPS-058 (a live pilot in RUB).
  Their scope should drop RUB; OPS-057's sanctions question can wait for the
  RUB decision.
- `docs/release/legal/terms-of-service.md` (Paid courses: "through Patreon or
  a similar platform") and `docs/release/teacher-terms-draft.md`: OPS-058's
  legal revision.
- Studio's "How to join (link)" hint says "e.g. your Patreon page"
  (`app/(studio)/studio/courses/[id]/CourseFormatSection.tsx:122-123`).
- Earlier decisions 0093, 0095, 0141 and 0170 mention Patreon, Polar or Paddle;
  they record what was true then and are not rewritten.

## Revisit if

- lava answers no to OPS-056 Q1 (a Serbian resident cannot register, pass KYC
  or withdraw): the rail is not usable and this decision is reopened.
- lava turns out to be the merchant of record, which would move the VAT duty
  off the seller (decision 3).
- The owner wants Russia-resident buyers with Russian cards: turn on RUB offers
  (decision 2), after the adviser's answer on sanctions and source-of-funds
  checks (OPS-057).
- lava's fee, payout limits or payout timing (Q3) change enough to matter.
