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
