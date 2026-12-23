# 0355 — Bundles with upgrade credit: the rest of a package at a top-up price

Status: the credit rule decided 2026-12-23 (owner, in chat). The schema was confirmed by the owner
on 2026-12-23 ("yes, write the migration and verify script") and is migration 145; "Schema as
built" below records what the migration adds beyond the proposal. Revisits 0323 Decision 3
("Upgrade with credit is skipped for now").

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

## Proposed schema (confirmed 2026-12-23)

- `course_bundles (id, slug unique = the package key in lib/onboarding/routes.ts, title_en,
  title_ru, active)`; `course_bundle_items (bundle_id, course_id, position)`.
- `bundle_offers (bundle_id, owned_count >= 0, currency EUR|USD, amount_minor, lava_offer_id,
  active)`, one active row per (bundle, owned_count, currency).
- `payment_orders.course_id` nullable, a new `bundle_id`, a CHECK that exactly one is set;
  `payment_order_courses (order_id, course_id)`, the courses the order will open.
- `create_payment_order`, `record_lava_payment`, `_apply_lava_reversal` and the `admin_*` sales
  functions re-emitted from their latest bodies with a bundle path.

## Schema as built (migration 145, decided while writing it)

5. **`payment_orders.offer_id` is nullable too, beside `course_id`, and a bundle order carries
   `bundle_offer_id`.** The CHECK `payment_orders_one_product` requires exactly one product:
   (course_id, offer_id) or (bundle_id, bundle_offer_id). Every existing row has the first pair.
6. **The credit rule lives in one SQL function, `_bundle_state`**, called by both
   `bundle_quote(slug)` (what the page shows; anon and authenticated) and
   `create_bundle_payment_order` (what is charged), so the price shown is the price charged, as
   entitlement is decided in one place.
7. **A bundle is unavailable** (no quote, no order) when it is inactive, empty, or holds a course
   that is not published or not self-paced. A price set for four courses is never charged for
   three.
8. **One open checkout per course, across both paths.** Both create functions take the same
   per-course advisory locks. A bundle order is refused (`other_order_pending`) while another
   pending order would open one of its courses, and a course order is refused while a pending
   bundle order lists the course.
9. **A course in a bundle cannot be deleted** (`course_bundle_items.course_id` is ON DELETE
   RESTRICT): `course_delete_blockers` names it (`bundles`), as 132 did for `orders`; a course
   listed on a bundle order is an `orders` blocker.
10. **The Orders tab keeps 134's columns**: a bundle order's title is "Package: <title_en>" and
   its slug is NULL, so `admin_sales_list` keeps its return type.

Known edge, recorded: a teacher's grant counts as owned (the owner's rule) and the teacher can
still close it (087); the bundle does not take it over. A course order paid after it was closed
(lava may still take money on a failed or cancelled invoice, 131) can meet an active bundle row,
and record_lava_payment's course path takes the row over, as it does today for two course
orders. Refunded by hand.

## Checkout as built (PAY-011, decided unattended 2026-12-23)

11. **One checkout route for both products.** The buy form sends `course` or `bundle` (exactly
    one); `lib/payments/checkoutFlow.ts` calls `create_payment_order` or
    `create_bundle_payment_order`. Webhook and reconcile needed no change: both work on the order
    by its invoice id, whatever it sells (`handleDelivery.test.ts` has a bundle-shaped answer).
12. **A bundle's pages are `/packages/<key>/buy` and `/packages/<key>/purchase?order=`**, beside
    the course's. Nothing links to them until the What's next page (PROG-028). `has_access` on a
    bundle goes to its buy page (which says every course is open); a paid bundle's return page
    leads to `/my`, since it opens several courses.
13. **`other_order_pending` goes back to the buy page with its own message** on both paths, not
    to the other order's return page: the route does not know which product that order sells,
    and the buyer only needs to know a payment for the same course is in progress.
14. **No struck-through price on the bundle buy page.** The quote gives the price for the
    buyer's owned count; the "instead of" figure belongs to the What's next band (0354).
15. **The bundle pages follow the saved EN/RU choice, at +10 B on every English route.**
    `npm run budget:local` (local stack, `http://127.0.0.1:54321`) at ce74099 and at 784ebff:
    every English route +10 B gzip (e.g. `/courses/play-006-smoke/buy` 170556 -> 170566 B,
    `/courses` 178815 -> 178825 B), `/login` unchanged, every route within its budget. The only
    shared chunk that grew holds `pageLangForPath`'s `CHECKOUT_PAGE` regex, widened to
    `(courses|packages)` (diff of `.next/static` gzip sizes between the two builds; the grown
    chunk's text). The client `HtmlLangSync` re-applies `<html lang>` on navigation, so without
    it a bundle page would say `lang="ru"` under the EN choice. PAY-011's acceptance asks for the
    same bytes; that line is left for the owner: keep the 10 B, or drop the regex change until
    PROG-028 links the pages.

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
