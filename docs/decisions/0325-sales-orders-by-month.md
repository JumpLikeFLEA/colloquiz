# 0325 — Sales page: Orders | Prices tabs, orders by month, search across months

2026-12-15, owner, ad hoc (a request in chat, interviewed with the grill-me skill; no board card).
Amends the Orders half of 0319's Sales page. Prices are unchanged apart from moving to a tab.

## Context

0319 stacked Prices above Orders and listed the latest 200 orders as one full card each, with no
filter or paging. Its "Kept so far" total was `salesTotals()` over those 200 rows, so once there
are more than 200 orders the figure stops counting the older ones without saying so. The owner
expects the order list to make the page very long. The jobs they named for Orders: find one buyer
(support: "I paid but nothing opened"), scan what's new, watch stuck orders. Revenue was not
picked as a job; they still asked for a month total and an all-time total.

## Decisions (owner, from the interview, unless marked)

1. **Two tabs, Orders first.** `?tab=prices`; Orders is the default. It uses ReviewsTabs' link
   pills rather than an ARIA tablist, because each tab is a real navigation. Prices is checked
   far less often than orders.
2. **Compact rows.** One divided card. Each row is a `<details>`: the summary shows the course,
   the status, the amount, the buyer and the day; the detail adds the receipt email, the exact
   times, lava's invoice id and a held reversal. About three times as many orders fit on a
   screen as with 0319's cards.
3. **Paged by month, opening on the current one.** The month is a UTC month, as on Costs
   (`lib/costs/period.ts`), from the same month-arrow pattern. Rejected: "load more", and numbered
   pages. A month is a unit the owner already thinks in, and it gives the month total for free.
   Rejected: opening on the latest month that has orders. The view would then change on its own.
4. **Search and status filter cover every month.** A buyer's order can be from any month, so a
   search limited to one month would mean stepping back month by month. When either is set, the
   month nav and totals hide; at most 100 matches, newest first.
5. **Search without a migration (mine).** A name is on `profiles`, and an `or()` over
   `payment_orders` cannot reach an embedded table. So the search reads up to 50 matching profile
   ids first, then runs `receipt_email ilike` OR `user_id in (…)` over `payment_orders`.
   `safeSearchTerm()` strips the characters that would break the `or()` syntax
   (`salesQuery.test.ts`). The ids pass through no SQL function: 0319 Decision 3's service-role
   boundary, `serviceClientForAdmin()`, is unchanged.
6. **Status filter grouped by tone.** The groups are Paid, Open, Refunded or chargeback, and
   Failed or cancelled: `statusTone()`'s groups, the pill colours. That gives 5 choices instead
   of 9.
7. **Totals: month and all time.** The all-time figure is its own read over paid and partly
   refunded orders, paged in 1000-row ranges (PostgREST's row cap), so it no longer stops at the
   rows on screen. Verified: on the local stack the page printed "€57 from 3 orders · US$14 from 1
   order", against psql's `sum(amount_minor - reversed_minor)` of EUR 5700 over 3 and USD 1400
   over 1.
8. **Attention line**, over every month, shown only when something counts:
   - **Orders started or awaiting payment for over 2 days** (threshold mine). The reconcile
     cancels an unpaid checkout after 24 hours but runs once a day (0319 Decisions 1 and 2), so a
     normal one can be nearly 48 hours old. A 1-day threshold would flag healthy orders.
     `IN_PROGRESS` orders, which the reconcile leaves alone, are exactly what this catches.
   - **Chargebacks reversed in the last 30 days** (window mine). Refunds are left out: the owner
     starts those in lava.
   - **Held reversals** (131's `held_reversal_*`, cleared once applied: `131_lava_payments.sql`
     lines 402–405). This part is not a link, since no filter selects held orders; the row carries
     a "Refund held" pill instead.

## Revisit when

- Monthly volume nears 1000 orders (`SALES_MONTH_LIMIT`; the page then says it shows only the
  latest 1000), or a name search often matches more than 50 accounts. Either is the point for an
  admin SQL function with a real search, and an index on `payment_orders (created_at)`, which 131
  does not have.
- The reconcile's schedule or its 24-hour cancel changes: the 2-day threshold derives from it.
