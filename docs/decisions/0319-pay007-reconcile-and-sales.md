# 0319 — The lava reconcile cron and Studio's Sales page (PAY-007)

2026-12-15, decided unattended under `work on PAY-007 --no-approval`. Issue #375. Plan: "lava.top
integration plan — technical (internal)", https://claude.ai/artifact/SitXA7of8fnreBNzuYfsH8,
sections "Webhook handling" and "Checkout UX". Schema: 0315 (migration 131, unchanged here).
Webhook: 0316. Checkout: 0317.

## What was built

- `GET /api/cron/lava-reconcile`, daily at 03:59 UTC (`vercel.json`), behind `CRON_SECRET` like
  `voice-analysis-sweep`. Rules in `lib/payments/reconcile.ts` over injected deps;
  `lib/payments/reconcileDeps.ts` wires `payment_orders`, 131's functions and lava's read-back.
- `/studio/sales` (admin only): the price editor per self-paced course and the latest 200 orders
  with status, course, amount, buyer and dates. Saves through `POST /api/studio/course-offers`.
  Pure parts in `lib/payments/sales.ts`, reads and the write in `lib/payments/salesServer.ts`.
- Course access on a linked learner's Studio page shows "Purchased" for a course bought in the app.
- Sidebar entry "Sales" (Admin section) and the Studio Guide article `sales`.
- `scripts/lavaStub.ts`: `POST /test/complete-silently/{id}[?amountMinor=N]`, the lost webhook.
  `e2e/reconcile.spec.ts` drives the cron against it.

## Decisions

1. **What the reconcile does with each read-back.** Pending order (an hour old or more):
   COMPLETED → `record_lava_payment` with lava's amount and currency (SQL refuses a different
   amount: logged as `mismatch:amount`, nothing opens); FAILED → `close_payment_order(failed)`;
   NEW, or an invoice lava does not know, after 24 hours → `close_payment_order(cancelled)`;
   IN_PROGRESS → left alone, however old. Paid order (paid in the last 7 days): nothing is ever
   written; anything but COMPLETED at the order's amount and currency is logged as `mismatch:*`.
   The plan says "applies what lava reports". For a paid order the read-back can only say
   COMPLETED or not; it has no refund state (0316 Decision 9), so a disagreement there means
   something we do not understand, and revoking access on it would turn a lava API quirk into
   a learner losing a course they paid for. Reversals stay the webhook's.
2. **24 hours before an unpaid checkout is cancelled.** 0317 Decision 2 leaves closing an
   abandoned checkout to this card, and while it is pending the buyer cannot start another.
   lava's invoice lifetime is not in its published spec (assumption: invoices do not expire
   within a day). Cancelling is safe either way: 131 lets money that arrives later turn a
   cancelled order into paid. An hour (the read-back threshold) was rejected: a buyer who is
   slow with 3-D Secure would see "didn't go through" while their bank is still asking.
3. **No SQL admin functions; the service role behind one admin check.** Every other admin
   page reads through a SECURITY DEFINER function that raises for a non-admin (`access_passes_list`,
   `author_seats_list`, `admin_expenses_list`). Doing the same here is a migration, which
   `--no-approval` does not allow without asking. So `serviceClientForAdmin()`
   (`lib/payments/salesServer.ts`) reads the caller's own `profiles.role` through their session
   (the read `getCourseAccess()` gates every admin page on) and returns the service-role client
   only for `admin`. The page and the route both go through it. The difference from the other
   admin pages: one check instead of two. Proposed as its own card: `admin_sales_list()` and
   `admin_set_course_offers()`, after which the service role leaves this path.
4. **A price change retires the offer and adds a new one; it never edits a row.** Orders point
   at their offer (`offer_id`, `ON DELETE RESTRICT`) and copy its amount, so an old price stays
   readable next to the orders made at it. The partial unique index (one active offer per course
   and currency) means retire first, then add; if the add fails, the retired rows are made active
   again. The two writes are not one transaction (the service role over PostgREST has none); the
   window is a moment in which the course shows no buy button, never a wrong price.
5. **One lava offer id per course, a price per currency.** The seed and lava's cabinet model one
   offer with a price per currency (`local-offer-play006` in EUR and USD). An empty currency is
   not sold in it; "Stop selling" retires both. A price above €10,000 or $10,000 is refused as a
   typo. Cohort courses are not listed (0317 Decision 3).
6. **"Purchased" comes from one service-role read, scoped by 087's function.**
   `teacher_grantable_courses` (087) returns `other` for both a purchase and an admin's grant.
   Telling them apart without a migration (Decision 3) is a read of `course_entitlements.source`
   with the service role, run only on the course ids that function has just returned as `other`
   for this student (so already a linked student and a course the caller edits), returning a
   yes/no per course and no row: the 0189 Decision 1 pattern. A failed read shows no pill. The
   note for a non-purchase `other` now says "given by an admin".
7. **The reconcile is not behind `PAYMENTS_MODE`**, like the return page (0317 Decision 7):
   switching payments off must not strand a paid order. It reads only orders that exist, and
   those exist only if the switch was on. Without `LAVA_API_KEY` every read-back is
   `unavailable:no_api_key` and the run answers 500.
8. **Logs carry an outcome code and our order id only**; mismatches, unreachable lava and errors
   go to `console.error` so they stand out in Vercel's log. 500 when any order could not be
   checked. At most 100 orders per run (pending first, oldest first), 4 read-backs at a time,
   each with the client's 5 s timeout.
9. **The Sales page shows the receipt email to an admin.** The platform is the controller (0170);
   the admin is the person who answers a buyer's payment question in lava's cabinet, where the
   same email is. Nothing else about the buyer is shown, and the page links nowhere with it.

## Verified

See the PAY-007 evidence comment on #375 for the printed figures: `npm test`, `npm run check`,
`npm run e2e -- e2e/reconcile.spec.ts`, `npm run viewport360` on `/studio/sales` and the learner
page.

## Revisit if

- lava documents an invoice lifetime, or buyers report a checkout cancelled while they were
  still paying (Decision 2).
- The SQL admin functions land (Decision 3): `serviceClientForAdmin()` goes.
- lava adds a refund state to the read-back: the reconcile can apply reversals too (Decision 1).
- Orders pass 100 a day: raise the cap or page through them.
