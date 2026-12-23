# 0355 — Bundles with upgrade credit: the rest of a package at a top-up price

Status: the credit rule decided 2026-12-23 (owner, in chat). The schema below is PROPOSED and is
confirmed by the owner before any SQL (PAY-011: "Schema change: stop and ask at the plan").
Revisits 0323 Decision 3 ("Upgrade with credit is skipped for now").

## Context

The "What's next?" page (0354) offers the rest of a package after one of its courses: "Three more
courses for €40 instead of €60" for "Start Talking" (€60, four A2 courses at €20). The €40 is the
package price less the course the learner already has: upgrade credit, which 0323 Decision 3
deferred until the first bundle. The spec's prices (owner, 2026-12-23): an A2 course €20, a B1 or
B1+ course €25; packages "Start Talking" €60, "Tenses in Action" €80, "Stress-Free Trip" €80,
"Sound More Natural" €60, "B1 Grammar for Speaking" €80, "English for Work" €80. Prices stay a free
parameter set in Studio (0323 Decision 2); these are what the owner will enter.

lava invoices are created against an offer id whose price lava fixes (`lib/payments/lava/client.ts`:
the invoice carries `offerId` and `currency`, no amount), so every price a learner can be shown is
its own lava product.

## Owner's calls (2026-12-23, asked in the session)

1. **Credit counts the package's courses the learner bought or was granted**: an active
   `course_entitlements` row (`source` purchase or grant, `revoked_at` null). A course they
   finished for free earns nothing; a free-access pass (0307) is not ownership.

## Decisions

1. **The price depends on how many of the package's courses the learner owns**, not on which: one
   offer per package, per owned count, per currency. Owned count 0 is the full package price. This
   rests on the courses of a package sharing one price, true for every package in the spec. The
   struck-through "instead of" figure is the sum of the current single-course offers of the courses
   NOT owned; the saving is that sum less the top-up. No offer for the learner's count, or a saving
   of zero or less, shows no band.
2. **A bundle opens only what the learner does not already own.** `course_entitlements` has one
   row per learner and course, so a bundle never overwrites an earlier purchase's row: refunding the
   bundle then leaves the course bought on its own open, and refunding that course leaves the
   bundle's rows open.
3. **What an order opens is fixed when the order is made** (a list of courses on the order), so a
   course bought separately between checkout and payment is not written twice, and a course added
   to the package later does not reach earlier buyers (PAY-011's recommended answer).
4. **Cohort courses cannot be in a bundle** (0317 Decision 3).

## Proposed schema (to confirm before SQL)

- `course_bundles (id, slug unique = the package key in lib/onboarding/routes.ts, title_en,
  title_ru, active)`; `course_bundle_items (bundle_id, course_id, position)`.
- `bundle_offers (bundle_id, owned_count >= 0, currency EUR|USD, amount_minor, lava_offer_id,
  active)`, one active row per (bundle, owned_count, currency).
- `payment_orders.course_id` nullable, a new `bundle_id`, a CHECK that exactly one is set;
  `payment_order_courses (order_id, course_id)`, the courses the order will open.
- `create_payment_order`, `record_lava_payment`, `_apply_lava_reversal` and the `admin_*` sales
  functions re-emitted from their latest bodies with a bundle path.

## Owner action outside the repo

A lava product for each package, owned count and currency (for "Start Talking" in EUR: €60, €40,
€20), its id entered in `/studio/sales`.

## Open, for OPS-057

Whether showing a struck-through sum of separate course prices beside a package price needs
particular wording under EU price-indication rules. It is a sum of current prices, not an earlier
price of the same product.

## Revisit if

- A package mixes course prices: the owned count no longer fixes the price.
- lava accepts an amount per invoice: one offer per package and currency would do.
