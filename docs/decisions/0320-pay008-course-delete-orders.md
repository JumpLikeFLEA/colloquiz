# 0320 — Course deletion names payment orders (PAY-008)

2026-12-15, decided unattended under `work on PAY-008 --no-approval`. Issue #394. Schema: 0315
(migration 131).

## Context

131 made `payment_orders.course_id` `ON DELETE RESTRICT` (0315 "Unchanged, noted").
`course_delete_blockers` (latest in 109) blocked a course with any entitlement, but a course with
only unpaid orders has none, so the function returned no blocker and `delete_course` would reach
`DELETE FROM courses` and fail on the foreign key. Measured on the local stack before 132:
`supabase/verify/132_course_delete_orders.sql` failed with `blockers with a cancelled order =
{"ok": true, "blockers": []}`.

## Decisions

1. **`orders` is any `payment_orders` row, whatever its status.** The RESTRICT refuses the delete
   for every status, and orders are bookkeeping that `delete_my_account` keeps (131 section 6), so
   no status is safe to cascade. Options considered: only unpaid statuses (paid ones are already
   covered by `entitlements`) — rejected, because a refunded order's entitlement is revoked but
   still a row, and relying on that coupling would break the day an entitlement row is removed.
2. **Position: right after `entitlements`.** The Studio line names the first blocker. A course
   with a paid order also has an entitlement, so it keeps showing the entitlements line; an
   unpaid-only course shows the orders line.
3. **Copy: "a learner has started a purchase of it"**, in the existing "This course can't be
   deleted because <reason>." pattern. "Started" covers created, pending, failed and cancelled
   without naming statuses an author does not see.
4. **`delete_course` is not re-emitted.** Its latest body (083) returns `not_deletable` with
   `course_delete_blockers`' list, so the new code reaches it unchanged (verify 132 asserts
   `{"ok": false, "error": "not_deletable", "blockers": ["orders"]}`).
5. **`course_offers` needs no blocker**: it cascades from `courses`; only an order's
   `offer_id` RESTRICT holds it, and an order already blocks.

## Revisit when

- An admin needs to delete a course that has orders (e.g. test orders on a test course): that
  needs a deliberate purge path, not a cascade.
- `payment_orders.course_id` stops being RESTRICT.

## Migration 132 on hosted

2026-12-15, through every item of the hosted-apply gate.

1. Local: 132 applied and re-applied (exit 0); verify 132 FAIL before 132 (`blockers = []` with a
   cancelled order), PASS after; 068, 083, 109 PASS again; `npm run check` exit 0, `npm test`
   309 files / 3598 tests passed (HEAD 09402c6, which adds 133; 133 touches none of 132's objects).
2. Print rule: latest migration file 133 (unapplied, after 132 in number order); latest
   `delete_my_account` body 131, not touched.
3. Hosted before: `payment_orders`, `course_delete_blockers(uuid)`, `delete_course(uuid,text)`
   present; `delete_course` calls `course_delete_blockers`; `'orders'` absent from the function;
   latest applied 131; 0 orders, 34 courses.
4. Not destructive: one `CREATE OR REPLACE FUNCTION` and its grants.
5. `db query --linked -f` exit 0; `migration repair --status applied 132` "[132] => applied".
6. After: `'orders'` in the function; anon EXECUTE false, authenticated true; latest 132.
   `db query --linked` drops NOTICEs, so there is no PASS line on hosted (the 0315 precedent): a
   `RAISE EXCEPTION 'PAY-008 FAIL: probe'` DO block exits 1, and the hosted verify exits 0.
   After: 34 courses, 0 `verify-%` courses, 0 `@verify.test` users, 0 orders, 0 offers.
7. No surprise.
