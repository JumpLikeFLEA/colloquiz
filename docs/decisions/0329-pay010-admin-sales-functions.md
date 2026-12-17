# 0329 — The Sales page and Course access behind SQL admin functions (PAY-010)

2026-12-17, decided unattended under `work on PAY-010 --no-approval`. Issue #400. Follows 0319
Decisions 3, 4 and 6 and 0325 Decision 5. Migration 134.

## What was built

Migration `134_admin_sales_functions.sql`, four SECURITY DEFINER functions that raise
`insufficient_privilege` for anyone but an admin (`_require_admin()`, 105), and one re-emitted
function:

- `admin_sales_list(from, to, statuses, q, limit)`: the Orders tab's rows.
- `admin_sales_summary(stuck_before, chargeback_since)`: the earliest order, all-time totals and
  the attention counts, as one JSONB.
- `admin_course_offers_list()`: the Prices tab.
- `admin_set_course_offers(course, lava offer id, EUR, USD)`: the price save.
- `teacher_grantable_courses` re-emitted from 087 with a `purchased` state.

`lib/payments/salesServer.ts` calls them with the caller's session client;
`serviceClientForAdmin()` and the service-role read in `lib/courseGrantsServer.ts` are gone.

## Decisions

1. **Four functions, not the one `admin_sales_list()` the card names.** The card was written
   before 0325 grew the page: orders by month, a search across months, all-time totals, the
   earliest month for the arrows, and the attention line. One list function can't carry that
   without returning every order. The order list stays `admin_sales_list` with parameters.
   Everything that is a count or a sum goes into `admin_sales_summary`, one round trip that
   replaces four PostgREST reads and the 1000-row paging of the all-time total. The price list
   gets its own function because unpublished courses and the admin-wide read belong behind the
   same boundary.
2. **The search is literal and has no cap on matching names.** `%`, `_` and `\` are escaped, so
   "anna_k" finds "anna_k" and not "annask". This reverses 0325 Decision 5's "`%` and `_` stay".
   That rule only made sense while the term went into a PostgREST `or()` string. In SQL it is a
   parameter, so `safeSearchTerm()` and its test are deleted. The name match is a join, so 0325's
   "at most 50 matching accounts" cap is gone (one of 0325's revisit triggers).
3. **The cut-offs are passed in, not computed in SQL.** `STUCK_AFTER_MS` and
   `CHARGEBACK_WINDOW_MS` stay in `salesQuery.ts`, where they are tested and explained. The SQL
   function takes the two instants.
4. **The price save is one transaction, serialised per course.** The retire-then-add rule (0319
   Decision 4) is unchanged. Retiring and adding now happen in one transaction, so 0319's window
   ("a moment in which the course shows no buy button") is gone, along with the restore-on-failure
   code. A transaction-scoped advisory lock on the course id means two admins saving the same
   course at once run one after the other instead of the second hitting the partial unique index.
   `planOfferChanges()` moved into SQL and its TypeScript copy and test are deleted. Keeping both
   would let them drift.
5. **Validation is repeated in SQL.** `parseOfferRequest()` still reads the form, with its
   sentences. The function refuses a blank lava id, one with whitespace or longer than 200
   characters, and a price outside 1..1,000,000 minor units, so a caller that skips the route
   gets the same rules.
6. **A non-admin is refused by an exception, like every other admin function.** The route maps
   SQLSTATE 42501 to 403. A signed-out caller is refused before the body is read, as before.
7. **`purchased` is its own state; `other` now means only an admin's grant.** 087's verify script
   expected `other` for its purchaser row (`sc`). That expectation now reads `purchased`, with a
   comment pointing here. A refunded purchase stays `unavailable` (087's rule, unchanged).
8. **131's verify script counted every `payment_events` row in its seed check**, so it failed on
   any database that has had a webhook delivery. Locally there were 24 rows, received
   2026-12-17 18:44–19:37 UTC by an earlier e2e run, none with a `v131-` key. The check now counts
   that script's own keys. Its other 78 cells are unchanged.

## Verified

See the PAY-010 evidence comment on #400 for the printed figures: PASS-134 (31 cells) locally and
on hosted, 087 and 083 PASS again, PASS-131 (79 cells), `npm run check`, `npm test`, the route
driven as signed out, learner and admin, and `npm run viewport360` on `/studio/sales` (Orders,
Prices, a status filter) and two learner pages.

## Migration 134 on hosted (the gate, owner 2026-10-16)

1. Local: applied twice (`CREATE FUNCTION` ×5, `COMMIT`, both times); PASS-134 31 cells; 087 PASS
   (76 cells), 083 PASS (126 cells), PASS-131 79 cells; `npm run check` and `npm test` exit 0.
2. Print rule before applying: latest migration `134_admin_sales_functions.sql`, latest
   `delete_my_account` 131 (not re-emitted).
3. Hosted before: latest applied 133; `_require_admin`, `_teacher_linked`, `can_edit_course`,
   `is_admin`, `teacher_grantable_courses` and the five tables present; none of the four new
   functions; `teacher_grantable_courses` without `purchased`.
4. Not destructive: functions only.
5. `db query --linked -f` exit 0; `migration repair --status applied 134` "[134] => applied".
6. Hosted after: latest 134; the four functions present, all SECURITY DEFINER, none executable by
   anon; `teacher_grantable_courses` has `purchased`. The verify run exits 0. `db query` drops
   NOTICEs, so there is no PASS line. Instead a `RAISE EXCEPTION 'PASS-134 FAIL: probe'` block
   exits 1 (the 0314 / #372 precedent). Afterwards, 0 `@verify.test` users, 0 `v134-` courses,
   0 `v134-` offers and 0 orders from 2001.

## Revisit if

- Monthly volume nears 1000 orders (`SALES_MONTH_LIMIT`, and `admin_sales_list` caps at 1000):
  page the month, and add an index on `payment_orders (created_at)`, which 131 does not have.
- Bundles (PAY-011) give offers a second owner: `admin_set_course_offers` and
  `admin_course_offers_list` name a course.
